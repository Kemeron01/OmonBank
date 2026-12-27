package loans

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const (
	graceDays = 5      // days after the due date without a late fee
	minAmount = 10_000 // 100.00 in any currency
	maxTerm   = 360
)

type Currencies interface {
	Known(ctx context.Context, code string) (bool, error)
}

type Service struct {
	repo       Repository
	ledger     *corebank.Service
	currencies Currencies
	tx         store.Transactor
	now        clock.Clock
}

func NewService(repo Repository, ledger *corebank.Service, currencies Currencies, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, ledger: ledger, currencies: currencies, tx: tx, now: now}
}

func (s *Service) today() date.Date { return date.Of(s.now()) }

// Prepare fills an empty storage with two tariffs.
func (s *Service) Prepare(ctx context.Context) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		list, err := s.repo.Tariffs(ctx)
		if err != nil || len(list) > 0 {
			return err
		}
		for _, t := range []Tariff{
			{InterestRate: 24 * decimal.Scale, MaxAmount: 10_000_000_000, Currency: "UZS", Term: 12, LateFee: 5_000_000},
			{InterestRate: 12 * decimal.Scale, MaxAmount: 1_000_000, Currency: "USD", Term: 12, LateFee: 500},
		} {
			if _, err := s.repo.CreateTariff(ctx, t); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Service) AddTariff(ctx context.Context, t Tariff) (Tariff, error) {
	known, err := s.currencies.Known(ctx, t.Currency)
	if err != nil {
		return t, err
	}
	f := httpx.Fields{}
	f.Check(known, "currency_code", "The bank does not have this currency.")
	f.Check(t.InterestRate <= 100*decimal.Scale, "interest_rate", "Must be from 0 to 100 percent.")
	f.Check(t.MaxAmount >= minAmount && t.MaxAmount <= corebank.MaxAmount/1000, "max_amount", "Is too small or too large.")
	f.Check(t.Term >= 1 && t.Term <= maxTerm, "term", "Must be from 1 to 360 months.")
	f.Check(t.LateFee >= 0 && t.LateFee <= t.MaxAmount, "late_fee", "Must be from 0 to the maximum amount.")
	if err = f.Err(); err == nil {
		t.ID, err = s.repo.CreateTariff(ctx, t)
	}
	return t, err
}

// Apply saves an application of a customer.
func (s *Service) Apply(ctx context.Context, customerID, tariffID, amount int64, accountNo string) (a Application, err error) {
	t, err := s.repo.Tariff(ctx, tariffID)
	if errors.Is(err, store.ErrNotFound) {
		return a, httpx.Fields{"tariff_id": "There is no such tariff."}.Err()
	} else if err != nil {
		return a, err
	}
	account, err := s.ledger.Own(ctx, customerID, accountNo)
	if err != nil {
		return a, err
	}
	f := httpx.Fields{}
	f.Check(amount >= minAmount, "amount", "Must be 100.00 or more.")
	f.Check(amount <= t.MaxAmount, "amount", "Is larger than the tariff allows.")
	f.Check(account.Currency == t.Currency, "account_no", "Must have the currency of the tariff.")
	f.Check(account.Status == corebank.Active, "account_no", "Must be an active account.")
	if err := f.Err(); err != nil {
		return a, err
	}
	a = Application{CustomerID: customerID, TariffID: tariffID, Amount: amount, AccountNo: accountNo, Status: Pending, SubmittedAt: s.now()}
	a.ID, err = s.repo.CreateApplication(ctx, a)
	return a, err
}

// Decide rejects an application, or approves it: creates the loan with its
// schedule and sends the money to the account.
func (s *Service) Decide(ctx context.Context, employeeID, id int64, approve bool) (a Application, err error) {
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if a, err = s.repo.Application(ctx, id); err != nil {
			return err
		}
		if a.Status != Pending {
			return httpx.Conflict("already_decided", "This application already has a decision.")
		}
		a.Status = Rejected
		if approve {
			loanID, err := s.lend(ctx, a)
			if err != nil {
				return err
			}
			a.Status, a.LoanID = Approved, &loanID
		}
		at := s.now()
		a.DecisionDate, a.EmployeeID = &at, &employeeID
		return s.repo.UpdateApplication(ctx, a)
	})
	return a, err
}

func (s *Service) lend(ctx context.Context, a Application) (int64, error) {
	_, overdue, err := s.repo.Loans(ctx, LoanFilter{CustomerID: a.CustomerID, Status: Overdue}, store.Page{Limit: 1})
	if err != nil {
		return 0, err
	}
	if overdue > 0 {
		return 0, httpx.Conflict("customer_has_overdue_loan", "The customer has an overdue loan.")
	}
	t, err := s.repo.Tariff(ctx, a.TariffID)
	if err != nil {
		return 0, err
	}
	l := Loan{ApplicationID: a.ID, AccountNo: a.AccountNo, Currency: t.Currency, Principal: a.Amount, StartDate: s.today(), Status: Active, CustomerID: a.CustomerID, LateFee: t.LateFee}
	if l.ID, err = s.repo.CreateLoan(ctx, l, Schedule(a.Amount, t.InterestRate, t.Term, l.StartDate)); err != nil {
		return 0, err
	}
	given, err := s.ledger.Internal(ctx, corebank.LoansGiven, t.Currency)
	if err != nil {
		return 0, err
	}
	_, err = s.ledger.Record(ctx, corebank.Transaction{Type: corebank.LoanDisbursement, Amount: a.Amount, Currency: t.Currency, Description: fmt.Sprintf("Loan %d", l.ID), AccountNo: a.AccountNo},
		corebank.Move{From: given, To: a.AccountNo, Amount: a.Amount})
	return l.ID, err
}

// Details is a loan with its schedule.
type Details struct {
	Loan
	Installments []InstallmentView `json:"installments"`
}

type InstallmentView struct {
	No      int       `json:"installment_no"`
	DueDate date.Date `json:"due_date"`
	Due     int64     `json:"amount_due"`
	Paid    int64     `json:"amount_paid"`
	Status  string    `json:"status"`
}

func debt(list []Installment) (sum int64) {
	for _, i := range list {
		sum += i.Left()
	}
	return sum
}

func (s *Service) Details(ctx context.Context, l Loan) (d Details, err error) {
	list, err := s.repo.Installments(ctx, l.ID)
	if err != nil {
		return d, err
	}
	l.RemainingDebt = debt(list)
	d = Details{Loan: l, Installments: make([]InstallmentView, len(list))}
	for n, i := range list {
		status := "upcoming"
		switch {
		case i.Left() == 0:
			status = "paid"
		case i.DueDate.Before(s.today()):
			status = "overdue"
		case i.Paid.Total() > 0:
			status = "partly_paid"
		}
		d.Installments[n] = InstallmentView{i.No, i.DueDate, i.Due.Total(), i.Paid.Total(), status}
	}
	return d, nil
}

// List returns loans with their remaining debt.
func (s *Service) List(ctx context.Context, f LoanFilter, p store.Page) ([]Loan, int, error) {
	loans, total, err := s.repo.Loans(ctx, f, p)
	for n := range loans {
		if err != nil {
			break
		}
		var list []Installment
		list, err = s.repo.Installments(ctx, loans[n].ID)
		loans[n].RemainingDebt = debt(list)
	}
	return loans, total, err
}

// Own returns a loan only if it belongs to the customer.
func (s *Service) Own(ctx context.Context, customerID, id int64) (Loan, error) {
	l, err := s.repo.Loan(ctx, id)
	if err == nil && l.CustomerID != customerID {
		err = store.ErrNotFound
	}
	return l, err
}

// Receipt says what a repayment was used for.
type Receipt struct {
	TransactionID int64 `json:"transaction_id,string"`
	LateFee       int64 `json:"late_fee_paid"`
	Interest      int64 `json:"interest_paid"`
	Principal     int64 `json:"principal_paid"`
	RemainingDebt int64 `json:"remaining_debt"`
}

// Repay pays the installments one after another, starting with the oldest.
func (s *Service) Repay(ctx context.Context, customerID, loanID int64, fromNo string, amount int64) (rc Receipt, err error) {
	f := httpx.Fields{}
	corebank.CheckAmount(f, amount, "amount")
	if err := f.Err(); err != nil {
		return rc, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		l, err := s.Own(ctx, customerID, loanID)
		if err != nil {
			return err
		}
		if l.Status == Closed {
			return httpx.Conflict("loan_closed", "This loan is already repaid.")
		}
		from, err := s.ledger.Own(ctx, customerID, fromNo)
		if err != nil {
			return err
		}
		list, err := s.checkOverdue(ctx, &l)
		if err != nil {
			return err
		}
		f.Check(from.Currency == l.Currency, "from_account_no", "Must have the currency of the loan.")
		f.Check(amount <= debt(list), "amount", "Is larger than the remaining debt.")
		if err := f.Err(); err != nil {
			return err
		}

		var sum Parts
		var covers []Cover
		rest := amount
		for n := 0; rest > 0; n++ {
			i := &list[n]
			if i.Left() == 0 {
				continue
			}
			var used Parts
			used, rest = i.Pay(rest)
			sum.LateFee += used.LateFee
			sum.Interest += used.Interest
			sum.Principal += used.Principal
			covers = append(covers, Cover{LoanID: l.ID, InstallmentNo: i.No, Amount: used.Total()})
			if err := s.repo.UpdateInstallment(ctx, *i); err != nil {
				return err
			}
		}
		var moves []corebank.Move
		for _, part := range []struct {
			to     corebank.Purpose
			amount int64
		}{{corebank.LateFeeIncome, sum.LateFee}, {corebank.InterestIncome, sum.Interest}, {corebank.LoansGiven, sum.Principal}} {
			if part.amount == 0 {
				continue
			}
			to, err := s.ledger.Internal(ctx, part.to, l.Currency)
			if err != nil {
				return err
			}
			moves = append(moves, corebank.Move{From: fromNo, To: to, Amount: part.amount})
		}
		t, err := s.ledger.Record(ctx, corebank.Transaction{Type: corebank.LoanPayback, Amount: amount, Currency: l.Currency, Description: fmt.Sprintf("Loan %d repayment", l.ID), AccountNo: fromNo}, moves...)
		if err != nil {
			return err
		}
		for n := range covers {
			covers[n].TransactionID = t.ID
		}
		if err := s.repo.AddCovers(ctx, covers); err != nil {
			return err
		}
		if err := s.afterPayment(ctx, l, list); err != nil {
			return err
		}
		rc = Receipt{TransactionID: t.ID, LateFee: sum.LateFee, Interest: sum.Interest, Principal: sum.Principal, RemainingDebt: debt(list)}
		return nil
	})
	return rc, err
}

// late reports whether an installment is unpaid after the grace period.
func (s *Service) late(i Installment) bool {
	return i.Left() > 0 && i.DueDate.AddDays(graceDays).Before(s.today())
}

// afterPayment closes a repaid loan, and the case when nothing is overdue.
func (s *Service) afterPayment(ctx context.Context, l Loan, list []Installment) error {
	next := Active
	if debt(list) == 0 {
		next = Closed
	}
	for _, i := range list {
		if s.late(i) {
			next = Overdue
		}
	}
	if next == l.Status {
		return nil
	}
	if err := s.repo.SetLoanStatus(ctx, l.ID, next); err != nil {
		return err
	}
	if next == Overdue {
		return nil
	}
	d, err := s.repo.OpenDelinquency(ctx, l.ID)
	if errors.Is(err, store.ErrNotFound) {
		return nil
	} else if err != nil {
		return err
	}
	at := s.now()
	d.ClosedAt = &at
	return s.repo.UpdateDelinquency(ctx, d)
}

// checkOverdue charges the late fee once for each late installment, marks the
// loan and opens a case. Call it inside a transaction.
func (s *Service) checkOverdue(ctx context.Context, l *Loan) ([]Installment, error) {
	list, err := s.repo.Installments(ctx, l.ID)
	if err != nil {
		return nil, err
	}
	late := false
	for n := range list {
		i := &list[n]
		if !s.late(*i) {
			continue
		}
		late = true
		if i.Due.LateFee == l.LateFee {
			continue // already charged
		}
		i.Due.LateFee = l.LateFee
		if err := s.repo.UpdateInstallment(ctx, *i); err != nil {
			return nil, err
		}
	}
	if !late || l.Status == Overdue {
		return list, nil
	}
	l.Status = Overdue
	if err := s.repo.SetLoanStatus(ctx, l.ID, Overdue); err != nil {
		return nil, err
	}
	_, err = s.repo.CreateDelinquency(ctx, Delinquency{LoanID: l.ID, CustomerID: l.CustomerID, OpenedAt: s.now(), Stage: Reminder})
	return list, err
}

// CheckAll is the daily overdue check: the outer loop visits the loans, and
// checkOverdue visits the installments of one loan. A problem with one loan does
// not stop the others.
func (s *Service) CheckAll(ctx context.Context) error {
	var problems []error
	for _, status := range []Status{Active, Overdue} {
		loans, _, err := s.repo.Loans(ctx, LoanFilter{Status: status}, store.Page{})
		if err != nil {
			return err
		}
		for _, l := range loans {
			err := s.tx.InTx(ctx, func(ctx context.Context) error {
				fresh, err := s.repo.Loan(ctx, l.ID)
				if err != nil || fresh.Status == Closed {
					return err
				}
				_, err = s.checkOverdue(ctx, &fresh)
				return err
			})
			if err != nil {
				slog.ErrorContext(ctx, "overdue check", "loan", l.ID, "error", err)
				problems = append(problems, err)
			}
		}
	}
	return errors.Join(problems...)
}

// withDays adds the age of the oldest unpaid installment.
func (s *Service) withDays(ctx context.Context, d Delinquency) (Delinquency, error) {
	list, err := s.repo.Installments(ctx, d.LoanID)
	for _, i := range list {
		if i.Left() > 0 && i.DueDate.Before(s.today()) {
			d.DaysOverdue = s.today().DaysSince(i.DueDate)
			break
		}
	}
	return d, err
}

func (s *Service) Delinquencies(ctx context.Context, stage Stage, p store.Page) ([]Delinquency, int, error) {
	list, total, err := s.repo.Delinquencies(ctx, stage, p)
	for n := range list {
		if err == nil {
			list[n], err = s.withDays(ctx, list[n])
		}
	}
	return list, total, err
}

// MoveCase changes the stage of an open case.
func (s *Service) MoveCase(ctx context.Context, id int64, stage Stage) (d Delinquency, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(stage, Reminder, Call, Collections), "stage", "Must be reminder, call or collections.")
	if err := f.Err(); err != nil {
		return d, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if d, err = s.repo.Delinquency(ctx, id); err != nil {
			return err
		}
		if d.ClosedAt != nil {
			return store.ErrNotFound
		}
		d.Stage = stage
		if err := s.repo.UpdateDelinquency(ctx, d); err != nil {
			return err
		}
		d, err = s.withDays(ctx, d)
		return err
	})
	return d, err
}
