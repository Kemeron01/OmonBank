package corebank

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Currencies tells which currencies the bank has.
type Currencies interface {
	Known(ctx context.Context, code string) (bool, error)
}

type Service struct {
	repo       Repository
	customers  onboarding.CustomerRepository
	currencies Currencies
	tx         store.Transactor
	now        clock.Clock
	watcher    Watcher
}

func NewService(repo Repository, customers onboarding.CustomerRepository, currencies Currencies, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, customers: customers, currencies: currencies, tx: tx, now: now}
}

// ErrCustomerNotActive is for operations that need an approved customer.
var ErrCustomerNotActive = httpx.Forbidden("customer_not_active", "The bank has not approved your registration yet.")

// Open opens an account for an active customer.
func (s *Service) Open(ctx context.Context, customerID int64, currency string, typ AccountType) (a Account, err error) {
	known, err := s.currencies.Known(ctx, currency)
	if err != nil {
		return a, err
	}
	f := httpx.Fields{}
	f.Check(known, "currency_code", "The bank does not have this currency.")
	f.Check(httpx.In(typ, Checking, Savings), "type", "Must be checking or savings.")
	if err := f.Err(); err != nil {
		return a, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		c, err := s.customers.Customer(ctx, customerID)
		if err != nil {
			return err
		}
		if c.Status != onboarding.CustomerActive {
			return ErrCustomerNotActive
		}
		mine, err := s.repo.CustomerAccounts(ctx, customerID)
		if err != nil {
			return err
		}
		a = Account{No: fmt.Sprintf("202080001%07d%04d", customerID, len(mine)+1), CustomerID: customerID, Currency: currency, Type: typ, Status: Active, OpenedAt: s.now()}
		return s.repo.CreateAccount(ctx, a)
	})
	return a, err
}

// Own returns an account only if it belongs to the customer.
func (s *Service) Own(ctx context.Context, customerID int64, no string) (Account, error) {
	a, err := s.repo.Account(ctx, no)
	if err == nil && (a.CustomerID != customerID || a.CustomerID == 0) {
		err = store.ErrNotFound
	}
	return a, err
}

// Find returns a customer account, whoever owns it.
func (s *Service) Find(ctx context.Context, no string) (Account, error) {
	a, err := s.repo.Account(ctx, no)
	if err == nil && a.CustomerID == 0 {
		err = store.ErrNotFound
	}
	return a, err
}

// Purpose says why the bank has an internal account.
type Purpose string

const (
	Cash           Purpose = "10101" // money in the cash desks
	Clearing       Purpose = "10301" // money on the way to other banks
	CardClearing   Purpose = "10302" // money on the way to shops
	Exchange       Purpose = "17101" // the currency position of the bank
	LoansGiven     Purpose = "12401" // principal that customers owe
	InterestIncome Purpose = "42001"
	LateFeeIncome  Purpose = "45201"
)

var numericCode = map[string]string{"USD": "840", "EUR": "978", "UZS": "860", "RUB": "643"}

// Internal returns the number of the bank's own account and opens it if needed.
// Call it inside a transaction.
//
// DB: two transactions may open the same account at once. INSERT IGNORE in
// CreateAccount is enough for accounts of type internal.
func (s *Service) Internal(ctx context.Context, p Purpose, currency string) (string, error) {
	code, ok := numericCode[currency]
	if !ok {
		return "", fmt.Errorf("no numeric code for currency %q", currency)
	}
	no := string(p) + code + "000000000001"
	_, err := s.repo.Account(ctx, no)
	if errors.Is(err, store.ErrNotFound) {
		err = s.repo.CreateAccount(ctx, Account{No: no, Currency: currency, Type: Internal, Status: Active, OpenedAt: s.now()})
	}
	return no, err
}

// Move is one balanced movement: a debit of From and a credit of To. Both
// accounts must have the same currency. An exchange is two moves through the
// Exchange accounts of the bank.
type Move struct {
	From, To string
	Amount   int64
}

// Record writes a completed transaction and moves the money.
func (s *Service) Record(ctx context.Context, t Transaction, moves ...Move) (Transaction, error) {
	err := s.tx.InTx(ctx, func(ctx context.Context) (err error) {
		t.Status, t.CreatedAt = Completed, s.now()
		if t.ID, err = s.repo.CreateTransaction(ctx, t); err != nil {
			return err
		}
		return s.post(ctx, t.ID, moves)
	})
	return t, err
}

// PutOnHold saves a transaction that waits for a decision. The money stays on
// the account, but the customer cannot spend it.
func (s *Service) PutOnHold(ctx context.Context, t Transaction) (Transaction, error) {
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		a, err := s.repo.Account(ctx, t.AccountNo)
		if err != nil {
			return err
		}
		if a.Status != Active {
			return ErrAccountNotActive
		}
		if a.Available() < t.Amount {
			return ErrInsufficientFunds
		}
		a.Hold += t.Amount
		if err := s.repo.UpdateAccount(ctx, a); err != nil {
			return err
		}
		t.Status, t.CreatedAt = Held, s.now()
		t.ID, err = s.repo.CreateTransaction(ctx, t)
		return err
	})
	return t, err
}

// Complete finishes a held transaction with the given moves.
func (s *Service) Complete(ctx context.Context, id int64, moves ...Move) error {
	return s.settle(ctx, id, Completed, moves)
}

// Cancel returns the held money to the customer.
func (s *Service) Cancel(ctx context.Context, id int64) error {
	return s.settle(ctx, id, Cancelled, nil)
}

// ErrNotHeld means that somebody has already finished the transaction.
var ErrNotHeld = httpx.Conflict("already_finished", "This operation is already finished.")

func (s *Service) settle(ctx context.Context, id int64, status TransactionStatus, moves []Move) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		t, err := s.repo.Transaction(ctx, id)
		if err != nil {
			return err
		}
		if t.Status != Held {
			return ErrNotHeld
		}
		a, err := s.repo.Account(ctx, t.AccountNo)
		if err != nil {
			return err
		}
		a.Hold -= t.Amount
		if a.Hold < 0 {
			return fmt.Errorf("hold of account %s is negative", a.No)
		}
		if err := s.repo.UpdateAccount(ctx, a); err != nil {
			return err
		}
		if err := s.repo.SetTransactionStatus(ctx, id, status); err != nil {
			return err
		}
		if status != Completed {
			return nil
		}
		return s.post(ctx, id, moves)
	})
}

// post checks the accounts, changes the balances and writes the ledger.
func (s *Service) post(ctx context.Context, transactionID int64, moves []Move) error {
	if len(moves) == 0 {
		return errors.New("a completed transaction needs at least one move")
	}
	// Accounts are read in one order everywhere, so that two transactions never
	// wait for each other.
	var nos []string
	for _, m := range moves {
		if m.Amount <= 0 || m.Amount > MaxAmount || m.From == m.To {
			return fmt.Errorf("wrong move %+v", m)
		}
		nos = append(nos, m.From, m.To)
	}
	slices.Sort(nos)
	accounts := map[string]*Account{}
	for _, no := range slices.Compact(nos) {
		a, err := s.repo.Account(ctx, no)
		if err != nil {
			return err
		}
		if a.Status != Active {
			return ErrAccountNotActive
		}
		accounts[no] = &a
	}
	var entries []Entry
	for _, m := range moves {
		from, to := accounts[m.From], accounts[m.To]
		if from.Currency != to.Currency {
			return fmt.Errorf("move between %s and %s mixes currencies", m.From, m.To)
		}
		if from.CustomerID != 0 && from.Available() < m.Amount {
			return ErrInsufficientFunds
		}
		from.Current -= m.Amount
		to.Current += m.Amount
		entries = append(entries,
			Entry{TransactionID: transactionID, No: len(entries) + 1, AccountNo: m.From, Side: Debit, Amount: m.Amount},
			Entry{TransactionID: transactionID, No: len(entries) + 2, AccountNo: m.To, Side: Credit, Amount: m.Amount})
	}
	for _, no := range slices.Compact(nos) {
		if err := s.repo.UpdateAccount(ctx, *accounts[no]); err != nil {
			return err
		}
	}
	return s.repo.AddEntries(ctx, entries)
}

// CheckAmount validates a sum from a request.
func CheckAmount(f httpx.Fields, amount int64, field string) {
	f.Check(amount > 0, field, "Must be greater than 0.")
	f.Check(amount <= MaxAmount, field, "Is too large.")
}

// PutCash adds money that a customer brings to a branch.
func (s *Service) PutCash(ctx context.Context, no string, amount int64, description string) (t Transaction, err error) {
	f := httpx.Fields{}
	CheckAmount(f, amount, "amount")
	if description == "" {
		description = "Cash deposit"
	}
	f.Text(&description, "description", 200)
	if err := f.Err(); err != nil {
		return t, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		a, err := s.Find(ctx, no)
		if err != nil {
			return err
		}
		cash, err := s.Internal(ctx, Cash, a.Currency)
		if err != nil {
			return err
		}
		t, err = s.Record(ctx, Transaction{Type: Deposit, Amount: amount, Currency: a.Currency, Description: description, AccountNo: no}, Move{From: cash, To: no, Amount: amount})
		return err
	})
	return t, err
}

// SetStatus freezes, activates or closes an account. A closed account stays closed.
func (s *Service) SetStatus(ctx context.Context, no string, status AccountStatus) (a Account, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(status, Active, Frozen, Closed), "status", "Must be active, frozen or closed.")
	if err := f.Err(); err != nil {
		return a, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if a, err = s.Find(ctx, no); err != nil {
			return err
		}
		if a.Status == status {
			return nil
		}
		if a.Status == Closed {
			return httpx.Conflict("account_closed", "A closed account cannot be opened again.")
		}
		if status == Closed && (a.Current != 0 || a.Hold != 0) {
			return httpx.Conflict("balance_not_zero", "An account with money cannot be closed.")
		}
		a.Status = status
		return s.repo.UpdateAccount(ctx, a)
	})
	return a, err
}

// Statement is a transaction from the point of view of one account.
type Statement struct {
	Transaction
	Direction string `json:"direction"`
}

// History returns the transactions of an account. After an exchange the two
// customers see different amounts, each in the currency of their own account.
func (s *Service) History(ctx context.Context, a Account, f TransactionFilter, p store.Page) ([]Statement, int, error) {
	f.AccountNo = a.No
	list, total, err := s.repo.Transactions(ctx, f, p)
	if err != nil {
		return nil, 0, err
	}
	entries, err := s.entries(ctx, list)
	if err != nil {
		return nil, 0, err
	}
	out := make([]Statement, len(list))
	for i, t := range list {
		var change int64
		for _, e := range entries[t.ID] {
			if e.AccountNo == a.No && e.Side == Credit {
				change += e.Amount
			} else if e.AccountNo == a.No {
				change -= e.Amount
			}
		}
		out[i] = Statement{Transaction: t, Direction: "out"}
		if change != 0 {
			out[i].Amount, out[i].Currency = max(change, -change), a.Currency
		}
		if change > 0 {
			out[i].Direction = "in"
		}
	}
	return out, total, nil
}

// Detailed is a transaction with its ledger entries, for the staff.
type Detailed struct {
	Transaction
	Entries []Entry `json:"ledger_entries"`
}

func (s *Service) entries(ctx context.Context, list []Transaction) (map[int64][]Entry, error) {
	out := map[int64][]Entry{}
	if len(list) == 0 {
		return out, nil
	}
	ids := make([]int64, len(list))
	for i, t := range list {
		ids[i] = t.ID
	}
	entries, err := s.repo.Entries(ctx, ids...)
	for _, e := range entries {
		out[e.TransactionID] = append(out[e.TransactionID], e)
	}
	return out, err
}

// Detail adds the ledger entries to transactions.
func (s *Service) Detail(ctx context.Context, list ...Transaction) ([]Detailed, error) {
	entries, err := s.entries(ctx, list)
	if err != nil {
		return nil, err
	}
	out := make([]Detailed, len(list))
	for i, t := range list {
		out[i] = Detailed{Transaction: t, Entries: httpx.NonNil(entries[t.ID])}
	}
	return out, nil
}

// Transaction returns one transaction.
func (s *Service) Transaction(ctx context.Context, id int64) (Transaction, error) {
	return s.repo.Transaction(ctx, id)
}
