// Package corebank is the Core Banking / Accounts & Ledger department. It is the
// only place that changes balances. Every movement of money is written with
// double-entry bookkeeping: the same amount is a debit of one account and
// a credit of another, so money never appears or disappears.
package corebank

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// MaxAmount keeps sums far away from the limits of int64.
const MaxAmount = 1_000_000_000_000_000

type AccountType string

const (
	Checking AccountType = "checking"
	Savings  AccountType = "savings"
	// Internal is an account of the bank itself. Customers and staff lists never show it.
	Internal AccountType = "internal"
)

type AccountStatus string

const (
	Active AccountStatus = "active"
	Frozen AccountStatus = "frozen"
	Closed AccountStatus = "closed"
)

// Account keeps money in one currency. Amounts are in the smallest unit.
type Account struct {
	No         string
	CustomerID int64 // 0 for an internal account
	Currency   string
	Type       AccountType
	Status     AccountStatus
	Current    int64 // credits minus debits
	Hold       int64 // the part of Current that waits for a decision
	OpenedAt   time.Time
}

// Available is what the customer can spend now.
func (a Account) Available() int64 { return a.Current - a.Hold }

type TransactionType string

const (
	Inner            TransactionType = "inner"
	Outer            TransactionType = "outer"
	LoanPayback      TransactionType = "loan_payback"
	CardPayment      TransactionType = "card_payment"
	LoanDisbursement TransactionType = "loan_disbursement"
	Deposit          TransactionType = "deposit"
)

var TransactionTypes = []TransactionType{Inner, Outer, LoanPayback, CardPayment, LoanDisbursement, Deposit}

type TransactionStatus string

const (
	Pending   TransactionStatus = "pending"
	Held      TransactionStatus = "held" // stopped by Transaction Monitoring
	Completed TransactionStatus = "completed"
	Failed    TransactionStatus = "failed"
	Cancelled TransactionStatus = "cancelled"
)

var TransactionStatuses = []TransactionStatus{Pending, Held, Completed, Failed, Cancelled}

type Transaction struct {
	ID          int64             `json:"transaction_id,string"`
	Type        TransactionType   `json:"type"`
	Amount      int64             `json:"amount"`
	Currency    string            `json:"currency_code"`
	Status      TransactionStatus `json:"status"`
	Description string            `json:"description"`
	CreatedAt   time.Time         `json:"created_at"`
	CardID      *int64            `json:"card_id,string"`
	PaymentID   *int64            `json:"payment_id,string"`

	// AccountNo is the customer's account that starts the operation. Amount and
	// Currency belong to it, and the hold is on it.
	AccountNo string `json:"-"`
}

type Side string

const (
	Debit  Side = "debit"
	Credit Side = "credit"
)

// Entry is one line of the ledger. It is never changed or deleted. It is
// identified by the transaction and the number together (a weak entity).
type Entry struct {
	TransactionID int64  `json:"-"`
	No            int    `json:"entry_no"`
	AccountNo     string `json:"account_no"`
	Side          Side   `json:"side"`
	Amount        int64  `json:"amount"`
}

// TransactionFilter selects transactions. Empty fields are ignored.
type TransactionFilter struct {
	AccountNo string // AccountNo of the transaction or of any of its entries
	Type      TransactionType
	Status    TransactionStatus
	From, To  time.Time // From <= created_at < To
}

type AccountFilter struct {
	CustomerID int64
	Status     AccountStatus
}

var (
	ErrInsufficientFunds = httpx.Conflict("insufficient_funds", "Not enough money on the account.")
	ErrAccountNotActive  = httpx.Conflict("account_not_active", "The account is frozen or closed.")
)

// Repository keeps accounts, transactions and ledger entries.
//
// DB: tables account, transaction and ledger_entry. Use BIGINT for amounts.
// Extra columns that are not in the ERD: transaction.account_no.
type Repository interface {
	CreateAccount(ctx context.Context, a Account) error
	// Account returns one account.
	//
	// DB: inside a transaction use SELECT ... FOR UPDATE. This lock is what stops
	// two parallel payments from spending the same money.
	Account(ctx context.Context, no string) (Account, error)
	// UpdateAccount saves the balances and the status.
	UpdateAccount(ctx context.Context, a Account) error
	// CustomerAccounts returns the oldest first.
	CustomerAccounts(ctx context.Context, customerID int64) ([]Account, error)
	// Accounts returns customer accounts only, without type internal.
	Accounts(ctx context.Context, f AccountFilter, p store.Page) ([]Account, int, error)

	CreateTransaction(ctx context.Context, t Transaction) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Transaction(ctx context.Context, id int64) (Transaction, error)
	SetTransactionStatus(ctx context.Context, id int64, s TransactionStatus) error
	// Transactions returns the newest first.
	//
	// DB: for AccountNo use account_no = ? OR EXISTS (SELECT 1 FROM ledger_entry ...).
	Transactions(ctx context.Context, f TransactionFilter, p store.Page) ([]Transaction, int, error)

	// CountStarted counts the operations that the owner of an account started
	// since the given time: types inner, outer and card_payment, not cancelled.
	CountStarted(ctx context.Context, accountNo string, since time.Time) (int, error)

	// SpentByCard sums the completed and held payments of a card since the given time.
	//
	// DB: SELECT COALESCE(SUM(amount), 0) ... WHERE card_id = ? AND status IN (...).
	SpentByCard(ctx context.Context, cardID int64, since time.Time) (int64, error)

	AddEntries(ctx context.Context, entries []Entry) error
	// Entries returns the entries of the given transactions ordered by number.
	//
	// DB: one query with IN (...), not one query for each transaction.
	Entries(ctx context.Context, transactionIDs ...int64) ([]Entry, error)
}
