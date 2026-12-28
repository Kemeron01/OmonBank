package cards

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type (
	CardType  string
	Form      string
	Status    string
	LimitType string
)

const (
	Debit  CardType = "debit"
	Credit CardType = "credit"

	Physical Form = "physical"
	Virtual  Form = "virtual"

	Inactive Status = "inactive"
	Active   Status = "active"
	Frozen   Status = "frozen"
	Blocked  Status = "blocked"
	Expired  Status = "expired"

	Daily         LimitType = "daily"
	Monthly       LimitType = "monthly"
	Online        LimitType = "online"
	International LimitType = "international"
	ATM           LimitType = "atm"
)

type Limit struct {
	Type      LimitType `json:"limit_type"`
	MaxAmount int64     `json:"max_amount"`
}

type Card struct {
	ID         int64     `json:"card_id,string"`
	AccountNo  string    `json:"account_no"`
	Number     string    `json:"masked_number"`
	Type       CardType  `json:"type"`
	Form       Form      `json:"form"`
	ExpiryDate date.Date `json:"expiry_date"`
	Status     Status    `json:"status"`
	Limits     []Limit   `json:"limits"`

	RequestID  int64  `json:"-"`
	CustomerID int64  `json:"-"`
	Replaces   *int64 `json:"-"`
}

type StatusRecord struct {
	CardID    int64     `json:"-"`
	ChangedAt time.Time `json:"changed_at"`
	Status    Status    `json:"status"`
	Reason    string    `json:"reason"`
	ByBank    bool      `json:"-"`
}

type RequestStatus string

const (
	Pending  RequestStatus = "pending"
	Approved RequestStatus = "approved"
	Rejected RequestStatus = "rejected"
)

type Request struct {
	ID          int64         `json:"request_id,string"`
	CustomerID  int64         `json:"customer_id,string"`
	Type        string        `json:"type"`
	AccountNo   string        `json:"account_no"`
	CardType    CardType      `json:"card_type"`
	Form        Form          `json:"form"`
	Replaces    *int64        `json:"replaces_card_id,string,omitempty"`
	RequestedAt time.Time     `json:"requested_at"`
	Status      RequestStatus `json:"status"`
	CardID      *int64        `json:"card_id,string"`
}

type RequestFilter struct {
	CustomerID int64
	Status     RequestStatus
}

type Repository interface {
	CreateCard(ctx context.Context, c Card) (int64, error)
	Card(ctx context.Context, id int64) (Card, error)
	CustomerCards(ctx context.Context, customerID int64) ([]Card, error)
	SaveLimit(ctx context.Context, cardID int64, l Limit) error

	AddStatus(ctx context.Context, s StatusRecord) error
	Statuses(ctx context.Context, cardID int64) ([]StatusRecord, error)

	CreateRequest(ctx context.Context, r Request) (int64, error)
	Request(ctx context.Context, id int64) (Request, error)
	UpdateRequest(ctx context.Context, r Request) error
	Requests(ctx context.Context, f RequestFilter, p store.Page) ([]Request, int, error)
}
