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
	InterestRate decimal.Decimal `json:"interest_rate"`
	MaxAmount    int64           `json:"max_amount"`
	Currency     string          `json:"currency_code"`
	Term         int             `json:"term"`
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
	EmployeeID   *int64        `json:"-"`
}

type Status string

const (
	Active  Status = "active"
	Overdue Status = "overdue"
	Closed  Status = "closed"
)

type Loan struct {
	ID            int64     `json:"loan_id,string"`
	ApplicationID int64     `json:"loan_application_id,string"`
	AccountNo     string    `json:"account_no"`
	Currency      string    `json:"currency_code"`
	Principal     int64     `json:"principal"`
	RemainingDebt int64     `json:"remaining_debt"`
	StartDate     date.Date `json:"start_date"`
	Status        Status    `json:"status"`

	CustomerID int64 `json:"-"`
	LateFee    int64 `json:"-"`
}

type Parts struct{ LateFee, Interest, Principal int64 }

// total amount
func (p Parts) Total() int64 { return p.LateFee + p.Interest + p.Principal }

type Installment struct {
	LoanID  int64
	No      int
	DueDate date.Date
	Due     Parts
	Paid    Parts
}

// unpaid amount
func (i Installment) Left() int64 { return i.Due.Total() - i.Paid.Total() }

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

type Delinquency struct {
	ID          int64      `json:"delinquency_id,string"`
	LoanID      int64      `json:"loan_id,string"`
	CustomerID  int64      `json:"customer_id,string"`
	OpenedAt    time.Time  `json:"opened_at"`
	DaysOverdue int        `json:"days_overdue"`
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

type Repository interface {
	Tariffs(ctx context.Context) ([]Tariff, error)
	Tariff(ctx context.Context, id int64) (Tariff, error)
	CreateTariff(ctx context.Context, t Tariff) (int64, error)

	CreateApplication(ctx context.Context, a Application) (int64, error)
	Application(ctx context.Context, id int64) (Application, error)
	UpdateApplication(ctx context.Context, a Application) error
	Applications(ctx context.Context, f ApplicationFilter, p store.Page) ([]Application, int, error)

	CreateLoan(ctx context.Context, l Loan, schedule []Installment) (int64, error)
	Loan(ctx context.Context, id int64) (Loan, error)
	SetLoanStatus(ctx context.Context, id int64, s Status) error
	Loans(ctx context.Context, f LoanFilter, p store.Page) ([]Loan, int, error)

	Installments(ctx context.Context, loanID int64) ([]Installment, error)
	UpdateInstallment(ctx context.Context, i Installment) error
	AddCovers(ctx context.Context, list []Cover) error

	CreateDelinquency(ctx context.Context, d Delinquency) (int64, error)
	Delinquency(ctx context.Context, id int64) (Delinquency, error)
	UpdateDelinquency(ctx context.Context, d Delinquency) error
	OpenDelinquency(ctx context.Context, loanID int64) (Delinquency, error)
	Delinquencies(ctx context.Context, stage Stage, p store.Page) ([]Delinquency, int, error)
}
