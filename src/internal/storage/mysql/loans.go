package mysql

import (
	"context"
	"strings"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/loans"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type loanRepo struct{ *DB }

const selectTariff = `SELECT tariff_id, interest_rate, max_amount, currency_code, term_months, late_fee FROM loan_tariff `

// read tariff
func scanTariff(s scanner) (t loans.Tariff, err error) {
	return t, s.Scan(&t.ID, &t.InterestRate, &t.MaxAmount, &t.Currency, &t.Term, &t.LateFee)
}

// list tariffs
func (r loanRepo) Tariffs(ctx context.Context) ([]loans.Tariff, error) {
	return many(ctx, r.DB, scanTariff, selectTariff+`ORDER BY tariff_id`)
}

// find tariff
func (r loanRepo) Tariff(ctx context.Context, id int64) (loans.Tariff, error) {
	return one(ctx, r.DB, scanTariff, selectTariff+`WHERE tariff_id = ?`, id)
}

// create tariff
func (r loanRepo) CreateTariff(ctx context.Context, t loans.Tariff) (int64, error) {
	return r.insert(ctx, `INSERT INTO loan_tariff (currency_code, interest_rate, max_amount, term_months, late_fee) VALUES (?, ?, ?, ?, ?)`,
		t.Currency, t.InterestRate, t.MaxAmount, t.Term, t.LateFee)
}

const (
	loanApplicationColumns = `SELECT p.loan_application_id, p.customer_id, p.tariff_id, p.amount, p.account_no, p.application_status, p.submitted_at, p.decision_date, l.loan_id, p.employee_id `
	loanApplicationFrom    = `FROM loan_application p LEFT JOIN loan l ON l.loan_application_id = p.loan_application_id `
)

// read application
func scanLoanApplication(s scanner) (a loans.Application, err error) {
	return a, s.Scan(&a.ID, &a.CustomerID, &a.TariffID, &a.Amount, &a.AccountNo, &a.Status, &a.SubmittedAt, &a.DecisionDate, &a.LoanID, &a.EmployeeID)
}

// create application
func (r loanRepo) CreateApplication(ctx context.Context, a loans.Application) (int64, error) {
	return r.insert(ctx, `INSERT INTO loan_application (customer_id, tariff_id, account_no, amount, application_status, submitted_at) VALUES (?, ?, ?, ?, ?, ?)`,
		a.CustomerID, a.TariffID, a.AccountNo, a.Amount, a.Status, a.SubmittedAt)
}

// find application
func (r loanRepo) Application(ctx context.Context, id int64) (loans.Application, error) {
	return one(ctx, r.DB, scanLoanApplication, loanApplicationColumns+loanApplicationFrom+`WHERE p.loan_application_id = ?`+lock(ctx, "p"), id)
}

// update application
func (r loanRepo) UpdateApplication(ctx context.Context, a loans.Application) error {
	return r.update(ctx, `UPDATE loan_application SET application_status = ?, decision_date = ?, employee_id = ? WHERE loan_application_id = ?`,
		a.Status, a.DecisionDate, a.EmployeeID, a.ID)
}

// list applications
func (r loanRepo) Applications(ctx context.Context, f loans.ApplicationFilter, p store.Page) ([]loans.Application, int, error) {
	return paged(ctx, r.DB, scanLoanApplication, loanApplicationColumns, loanApplicationFrom+`
		WHERE (? = 0 OR p.customer_id = ?) AND (? = '' OR p.application_status = ?)`, `p.loan_application_id DESC`, p,
		f.CustomerID, f.CustomerID, f.Status, f.Status)
}

const (
	loanColumns = `SELECT l.loan_id, l.loan_application_id, l.account_no, t.currency_code, l.principal, l.start_date, l.loan_status, p.customer_id, t.late_fee `
	loanFrom    = `FROM loan l
		JOIN loan_application p ON p.loan_application_id = l.loan_application_id
		JOIN loan_tariff t ON t.tariff_id = p.tariff_id `
)

// read loan
func scanLoan(s scanner) (l loans.Loan, err error) {
	var start time.Time
	err = s.Scan(&l.ID, &l.ApplicationID, &l.AccountNo, &l.Currency, &l.Principal, &start, &l.Status, &l.CustomerID, &l.LateFee)
	l.StartDate = date.Of(start)
	return l, err
}

// create loan
func (r loanRepo) CreateLoan(ctx context.Context, l loans.Loan, schedule []loans.Installment) (int64, error) {
	err := r.InTx(ctx, func(ctx context.Context) (err error) {
		l.ID, err = r.insert(ctx, `INSERT INTO loan (loan_application_id, account_no, principal, start_date, loan_status) VALUES (?, ?, ?, ?, ?)`,
			l.ApplicationID, l.AccountNo, l.Principal, l.StartDate.String(), l.Status)
		if err != nil {
			return err
		}
		args := make([]any, 0, 5*len(schedule))
		for _, i := range schedule {
			args = append(args, l.ID, i.No, i.DueDate.String(), i.Due.Interest, i.Due.Principal)
		}
		return r.exec(ctx, `INSERT INTO installment (loan_id, installment_no, due_date, due_interest, due_principal)
			VALUES (?, ?, ?, ?, ?)`+strings.Repeat(", (?, ?, ?, ?, ?)", len(schedule)-1), args...)
	})
	return l.ID, err
}

// find loan
func (r loanRepo) Loan(ctx context.Context, id int64) (loans.Loan, error) {
	return one(ctx, r.DB, scanLoan, loanColumns+loanFrom+`WHERE l.loan_id = ?`+lock(ctx, "l"), id)
}

// set status
func (r loanRepo) SetLoanStatus(ctx context.Context, id int64, s loans.Status) error {
	return r.update(ctx, `UPDATE loan SET loan_status = ? WHERE loan_id = ?`, s, id)
}

// list loans
func (r loanRepo) Loans(ctx context.Context, f loans.LoanFilter, p store.Page) ([]loans.Loan, int, error) {
	return paged(ctx, r.DB, scanLoan, loanColumns, loanFrom+`WHERE (? = 0 OR p.customer_id = ?) AND (? = '' OR l.loan_status = ?)`, `l.loan_id DESC`, p,
		f.CustomerID, f.CustomerID, f.Status, f.Status)
}

// list installments
func (r loanRepo) Installments(ctx context.Context, loanID int64) ([]loans.Installment, error) {
	return many(ctx, r.DB, func(s scanner) (i loans.Installment, err error) {
		var due time.Time
		err = s.Scan(&i.LoanID, &i.No, &due, &i.Due.LateFee, &i.Due.Interest, &i.Due.Principal, &i.Paid.LateFee, &i.Paid.Interest, &i.Paid.Principal)
		i.DueDate = date.Of(due)
		return i, err
	}, `SELECT loan_id, installment_no, due_date, due_late_fee, due_interest, due_principal, paid_late_fee, paid_interest, paid_principal
		FROM installment WHERE loan_id = ? ORDER BY installment_no`, loanID)
}

// update installment
func (r loanRepo) UpdateInstallment(ctx context.Context, i loans.Installment) error {
	return r.update(ctx, `UPDATE installment SET due_late_fee = ?, paid_late_fee = ?, paid_interest = ?, paid_principal = ? WHERE loan_id = ? AND installment_no = ?`,
		i.Due.LateFee, i.Paid.LateFee, i.Paid.Interest, i.Paid.Principal, i.LoanID, i.No)
}

// add covers
func (r loanRepo) AddCovers(ctx context.Context, list []loans.Cover) error {
	for _, c := range list {
		if err := r.exec(ctx, `INSERT INTO covers (transaction_id, loan_id, installment_no, amount_applied) VALUES (?, ?, ?, ?)`,
			c.TransactionID, c.LoanID, c.InstallmentNo, c.Amount); err != nil {
			return err
		}
	}
	return nil
}

const (
	delinquencyColumns = `SELECT d.delinquency_id, d.loan_id, p.customer_id, d.opened_at, d.case_stage, d.closed_at `
	delinquencyFrom    = `FROM delinquency_case d
		JOIN loan l ON l.loan_id = d.loan_id
		JOIN loan_application p ON p.loan_application_id = l.loan_application_id `
)

// read delinquency
func scanDelinquency(s scanner) (d loans.Delinquency, err error) {
	return d, s.Scan(&d.ID, &d.LoanID, &d.CustomerID, &d.OpenedAt, &d.Stage, &d.ClosedAt)
}

// create delinquency
func (r loanRepo) CreateDelinquency(ctx context.Context, d loans.Delinquency) (int64, error) {
	return r.insert(ctx, `INSERT INTO delinquency_case (loan_id, opened_at, case_stage) VALUES (?, ?, ?)`, d.LoanID, d.OpenedAt, d.Stage)
}

// find delinquency
func (r loanRepo) Delinquency(ctx context.Context, id int64) (loans.Delinquency, error) {
	return one(ctx, r.DB, scanDelinquency, delinquencyColumns+delinquencyFrom+`WHERE d.delinquency_id = ?`+lock(ctx, "d"), id)
}

// update delinquency
func (r loanRepo) UpdateDelinquency(ctx context.Context, d loans.Delinquency) error {
	return r.update(ctx, `UPDATE delinquency_case SET case_stage = ?, closed_at = ? WHERE delinquency_id = ?`, d.Stage, d.ClosedAt, d.ID)
}

// find delinquency
func (r loanRepo) OpenDelinquency(ctx context.Context, loanID int64) (loans.Delinquency, error) {
	return one(ctx, r.DB, scanDelinquency, delinquencyColumns+delinquencyFrom+`WHERE d.loan_id = ? AND d.closed_at IS NULL LIMIT 1`+lock(ctx, "d"), loanID)
}

// list delinquencies
func (r loanRepo) Delinquencies(ctx context.Context, stage loans.Stage, p store.Page) ([]loans.Delinquency, int, error) {
	return paged(ctx, r.DB, scanDelinquency, delinquencyColumns, delinquencyFrom+`WHERE d.closed_at IS NULL AND (? = '' OR d.case_stage = ?)`, `d.delinquency_id`, p, stage, stage)
}
