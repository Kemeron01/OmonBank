// Package loans is the Loans department: tariffs, applications, the repayment
// schedule, repayments and overdue loans.
package loans

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type Tariff struct {
	ID           int64           `json:"tariff_id,string"`
	InterestRate decimal.Decimal `json:"interest_rate"` // percent per year
	MaxAmount    int64           `json:"max_amount"`
	Currency     string          `json:"currency_code"`
	Term         int             `json:"term"` // months
	LateFee      int64           `json:"late_fee"`
}

type RequestStatus string

const (
	Pending  RequestStatus = "pending"
	Approved RequestStatus = "approved"
	Rejected RequestStatus = "rejected"
)

type Application struct {
	ID           int64         `json:"loan_application_id,string"`
	CustomerID   int64         `json:"customer_id,string"`
	TariffID     int64         `json:"tariff_id,string"`
	Amount       int64         `json:"amount"`
	AccountNo    string        `json:"account_no"`
	Status       RequestStatus `json:"status"`
	SubmittedAt  time.Time     `json:"submitted_at"`
	DecisionDate *time.Time    `json:"decision_date"`
	LoanID       *int64        `json:"loan_id,string"`
	EmployeeID   *int64        `json:"-"` // who decided
}

type Status string

const (
	Active  Status = "active"
	Overdue Status = "overdue" // an installment is unpaid after the grace period
	Closed  Status = "closed"
)

type Loan struct {
	ID            int64     `json:"loan_id,string"`
	ApplicationID int64     `json:"loan_application_id,string"`
	AccountNo     string    `json:"account_no"`
	Currency      string    `json:"currency_code"`
	Principal     int64     `json:"principal"`
	RemainingDebt int64     `json:"remaining_debt"` // calculated from the installments
	StartDate     date.Date `json:"start_date"`
	Status        Status    `json:"status"`

	CustomerID int64 `json:"-"`
	LateFee    int64 `json:"-"` // from the tariff
}

// Parts is a sum divided into what it is for.
type Parts struct{ LateFee, Interest, Principal int64 }

func (p Parts) Total() int64 { return p.LateFee + p.Interest + p.Principal }

// Installment is identified by the loan and the number together (a weak entity).
type Installment struct {
	LoanID     int64
	No         int
	DueDate    date.Date
	Due        Parts
	Paid       Parts
	FeeCharged bool // the late fee is charged once
}

func (i Installment) Left() int64 { return i.Due.Total() - i.Paid.Total() }

// Cover connects a repayment with an installment (M:N in the ERD).
type Cover struct {
	TransactionID int64
	LoanID        int64
	InstallmentNo int
	Amount        int64
}

type Stage string

const (
	Reminder    Stage = "reminder"
	Call        Stage = "call"
	Collections Stage = "collections"
)

// Delinquency is an open case about an overdue loan.
type Delinquency struct {
	ID          int64      `json:"delinquency_id,string"`
	LoanID      int64      `json:"loan_id,string"`
	CustomerID  int64      `json:"customer_id,string"`
	OpenedAt    time.Time  `json:"opened_at"`
	DaysOverdue int        `json:"days_overdue"` // calculated
	Stage       Stage      `json:"stage"`
	ClosedAt    *time.Time `json:"-"`
}

type ApplicationFilter struct {
	CustomerID int64
	Status     RequestStatus
}

type LoanFilter struct {
	CustomerID int64
	Status     Status
}

// Repository keeps the data of Loans.
//
// DB: tables loan_tariff, loan_application, loan, installment, covers and
// delinquency_case. Extra columns that are not in the ERD: loan_tariff.currency_code,
// loan_application.account_no, delinquency_case.closed_at, and in installment the
// parts of due and paid sums (late_fee, interest, principal) with fee_charged.
// Loan.CustomerID, Currency and LateFee come from JOIN with the application,
// the account and the tariff. RemainingDebt is set by the service.
type Repository interface {
	Tariffs(ctx context.Context) ([]Tariff, error)
	Tariff(ctx context.Context, id int64) (Tariff, error)
	CreateTariff(ctx context.Context, t Tariff) (int64, error)

	CreateApplication(ctx context.Context, a Application) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Application(ctx context.Context, id int64) (Application, error)
	UpdateApplication(ctx context.Context, a Application) error
	// Applications returns the newest first.
	Applications(ctx context.Context, f ApplicationFilter, p store.Page) ([]Application, int, error)

	CreateLoan(ctx context.Context, l Loan, schedule []Installment) (int64, error)
	// DB: inside a transaction add FOR UPDATE. Two repayments of one loan must not
	// run at the same time.
	Loan(ctx context.Context, id int64) (Loan, error)
	SetLoanStatus(ctx context.Context, id int64, s Status) error
	// Loans returns the newest first.
	Loans(ctx context.Context, f LoanFilter, p store.Page) ([]Loan, int, error)

	// Installments returns the schedule ordered by number.
	Installments(ctx context.Context, loanID int64) ([]Installment, error)
	UpdateInstallment(ctx context.Context, i Installment) error
	AddCovers(ctx context.Context, list []Cover) error

	CreateDelinquency(ctx context.Context, d Delinquency) (int64, error)
	Delinquency(ctx context.Context, id int64) (Delinquency, error)
	UpdateDelinquency(ctx context.Context, d Delinquency) error
	// OpenDelinquency returns store.ErrNotFound when the loan has no open case.
	OpenDelinquency(ctx context.Context, loanID int64) (Delinquency, error)
	// Delinquencies returns open cases, the oldest first.
	Delinquencies(ctx context.Context, stage Stage, p store.Page) ([]Delinquency, int, error)
}
