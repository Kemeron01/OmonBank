package corebank

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const MaxAmount = 1_000_000_000_000_000

type AccountType string

const (
	Checking AccountType = "checking"
	Savings  AccountType = "savings"
	Internal AccountType = "internal"
)

type AccountStatus string

const (
	Active AccountStatus = "active"
	Frozen AccountStatus = "frozen"
	Closed AccountStatus = "closed"
)

type Account struct {
	No         string
	CustomerID int64
	Currency   string
	Type       AccountType
	Status     AccountStatus
	Current    int64
	Hold       int64
	OpenedAt   time.Time
}

// available balance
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
	Held      TransactionStatus = "held"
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

	AccountNo string `json:"-"`
}

type Side string

const (
	Debit  Side = "debit"
	Credit Side = "credit"
)

type Entry struct {
	TransactionID int64  `json:"-"`
	No            int    `json:"entry_no"`
	AccountNo     string `json:"account_no"`
	Side          Side   `json:"side"`
	Amount        int64  `json:"amount"`
}

type TransactionFilter struct {
	AccountNo string
	Type      TransactionType
	Status    TransactionStatus
	From, To  time.Time
}

type AccountFilter struct {
	CustomerID int64
	Status     AccountStatus
}

var (
	ErrInsufficientFunds = httpx.Conflict("insufficient_funds", "Not enough money on the account.")
	ErrAccountNotActive  = httpx.Conflict("account_not_active", "The account is frozen or closed.")
)

type Repository interface {
	CreateAccount(ctx context.Context, a Account) error
	Account(ctx context.Context, no string) (Account, error)
	UpdateAccount(ctx context.Context, a Account) error
	CustomerAccounts(ctx context.Context, customerID int64) ([]Account, error)
	Accounts(ctx context.Context, f AccountFilter, p store.Page) ([]Account, int, error)

	CreateTransaction(ctx context.Context, t Transaction) (int64, error)
	Transaction(ctx context.Context, id int64) (Transaction, error)
	SetTransactionStatus(ctx context.Context, id int64, s TransactionStatus) error
	Transactions(ctx context.Context, f TransactionFilter, p store.Page) ([]Transaction, int, error)

	CountStarted(ctx context.Context, accountNo string, since time.Time) (int, error)

	SpentByCard(ctx context.Context, cardID int64, since time.Time) (int64, error)

	AddEntries(ctx context.Context, entries []Entry) error
	Entries(ctx context.Context, transactionIDs ...int64) ([]Entry, error)
}
