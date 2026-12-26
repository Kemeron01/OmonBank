// Package cards is the Cards Operations department: requests, issue, limits and
// the life of physical and virtual cards.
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
	Blocked  Status = "blocked" // for ever, the customer asks for a replacement
	Expired  Status = "expired" // calculated from the expiry date

	Daily         LimitType = "daily"
	Monthly       LimitType = "monthly"
	Online        LimitType = "online"        // for one payment, 0 switches such payments off
	International LimitType = "international" // the same
	ATM           LimitType = "atm"
)

type Limit struct {
	Type      LimitType `json:"limit_type"`
	MaxAmount int64     `json:"max_amount"`
}

type Card struct {
	ID         int64     `json:"card_id,string"`
	AccountNo  string    `json:"account_no"`
	Number     string    `json:"masked_number"` // only the last four digits exist in the system
	Type       CardType  `json:"type"`
	Form       Form      `json:"form"`
	ExpiryDate date.Date `json:"expiry_date"`
	Status     Status    `json:"status"` // the status of the last StatusRecord
	Limits     []Limit   `json:"limits"`

	RequestID  int64  `json:"-"`
	CustomerID int64  `json:"-"` // the owner of the account
	Replaces   *int64 `json:"-"`
}

// StatusRecord is one step in the life of a card. It is identified by the card
// and the time together (a weak entity).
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
	Type        string        `json:"type"` // new or replacement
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

// Repository keeps cards, limits, status records and requests.
//
// DB: tables card, card_limit, card_status_record and card_request. Extra columns
// that are not in the ERD: card.last_digits; card_request.account_no, card_type,
// form, replaces_card_id; card_status_record.by_bank. CustomerID of a card comes
// from JOIN account, Replaces comes from JOIN card_request.
type Repository interface {
	CreateCard(ctx context.Context, c Card) (int64, error)
	// Card returns a card with its limits and last status.
	//
	// DB: the status is the row of card_status_record with the largest changed_at.
	// Inside a transaction add FOR UPDATE for the card.
	Card(ctx context.Context, id int64) (Card, error)
	CustomerCards(ctx context.Context, customerID int64) ([]Card, error)
	// DB: PRIMARY KEY (card_id, limit_type), INSERT ... ON DUPLICATE KEY UPDATE.
	SaveLimit(ctx context.Context, cardID int64, l Limit) error

	// DB: PRIMARY KEY (card_id, changed_at), use DATETIME(3).
	AddStatus(ctx context.Context, s StatusRecord) error
	// Statuses returns the oldest first.
	Statuses(ctx context.Context, cardID int64) ([]StatusRecord, error)

	CreateRequest(ctx context.Context, r Request) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Request(ctx context.Context, id int64) (Request, error)
	UpdateRequest(ctx context.Context, r Request) error
	// Requests returns the newest first.
	Requests(ctx context.Context, f RequestFilter, p store.Page) ([]Request, int, error)
}
