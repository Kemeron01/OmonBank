package mysql

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/cards"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type cardRepo struct{ *DB }

const selectCard = `
	SELECT c.card_id, c.account_no, c.last_digits, c.card_type, c.card_form, c.expiry_date, c.request_id, a.customer_id, q.replaces_card_id,
	       COALESCE((SELECT s.card_status FROM card_status_record s WHERE s.card_id = c.card_id ORDER BY s.changed_at DESC LIMIT 1), '')
	FROM card c
	JOIN account a ON a.account_no = c.account_no
	JOIN card_request q ON q.request_id = c.request_id `

// read card
func scanCard(s scanner) (c cards.Card, err error) {
	var digits string
	var expiry time.Time
	err = s.Scan(&c.ID, &c.AccountNo, &digits, &c.Type, &c.Form, &expiry, &c.RequestID, &c.CustomerID, &c.Replaces, &c.Status)
	c.Number = "**** **** **** " + digits
	c.ExpiryDate = date.Of(expiry)
	return c, err
}

// create card
func (r cardRepo) CreateCard(ctx context.Context, c cards.Card) (int64, error) {
	return r.insert(ctx, `INSERT INTO card (account_no, request_id, last_digits, card_type, card_form, expiry_date) VALUES (?, ?, ?, ?, ?, ?)`,
		c.AccountNo, c.RequestID, c.Number[len(c.Number)-4:], c.Type, c.Form, c.ExpiryDate.String())
}

// load limits
func (r cardRepo) limits(ctx context.Context, cardID int64) ([]cards.Limit, error) {
	return many(ctx, r.DB, func(s scanner) (l cards.Limit, err error) {
		return l, s.Scan(&l.Type, &l.MaxAmount)
	}, `SELECT limit_type, max_amount FROM card_limit WHERE card_id = ? ORDER BY limit_type`, cardID)
}

// find card
func (r cardRepo) Card(ctx context.Context, id int64) (cards.Card, error) {
	c, err := one(ctx, r.DB, scanCard, selectCard+`WHERE c.card_id = ?`+lock(ctx, "c"), id)
	if err != nil {
		return c, err
	}
	c.Limits, err = r.limits(ctx, id)
	return c, err
}

// list cards
func (r cardRepo) CustomerCards(ctx context.Context, customerID int64) ([]cards.Card, error) {
	list, err := many(ctx, r.DB, scanCard, selectCard+`WHERE a.customer_id = ? ORDER BY c.card_id`, customerID)
	for i := range list {
		if err == nil {
			list[i].Limits, err = r.limits(ctx, list[i].ID)
		}
	}
	return list, err
}

// save limit
func (r cardRepo) SaveLimit(ctx context.Context, cardID int64, l cards.Limit) error {
	return r.exec(ctx, `INSERT INTO card_limit (card_id, limit_type, max_amount) VALUES (?, ?, ?) AS new
		ON DUPLICATE KEY UPDATE max_amount = new.max_amount`, cardID, l.Type, l.MaxAmount)
}

// add status
func (r cardRepo) AddStatus(ctx context.Context, s cards.StatusRecord) error {
	return r.exec(ctx, `INSERT INTO card_status_record (card_id, changed_at, card_status, change_reason, changed_by_bank) VALUES (?, ?, ?, ?, ?)`,
		s.CardID, s.ChangedAt, s.Status, s.Reason, s.ByBank)
}

// list statuses
func (r cardRepo) Statuses(ctx context.Context, cardID int64) ([]cards.StatusRecord, error) {
	return many(ctx, r.DB, func(s scanner) (x cards.StatusRecord, err error) {
		return x, s.Scan(&x.CardID, &x.ChangedAt, &x.Status, &x.Reason, &x.ByBank)
	}, `SELECT card_id, changed_at, card_status, change_reason, changed_by_bank FROM card_status_record WHERE card_id = ? ORDER BY changed_at`, cardID)
}

const (
	requestColumns = `SELECT q.request_id, q.customer_id, q.request_type, q.account_no, q.card_type, q.card_form, q.replaces_card_id, q.requested_at, q.request_status, c.card_id `
	requestFrom    = `FROM card_request q LEFT JOIN card c ON c.request_id = q.request_id `
)

// read request
func scanRequest(s scanner) (x cards.Request, err error) {
	return x, s.Scan(&x.ID, &x.CustomerID, &x.Type, &x.AccountNo, &x.CardType, &x.Form, &x.Replaces, &x.RequestedAt, &x.Status, &x.CardID)
}

// create request
func (r cardRepo) CreateRequest(ctx context.Context, x cards.Request) (int64, error) {
	return r.insert(ctx, `
		INSERT INTO card_request (customer_id, account_no, replaces_card_id, request_type, card_type, card_form, requested_at, request_status)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		x.CustomerID, x.AccountNo, x.Replaces, x.Type, x.CardType, x.Form, x.RequestedAt, x.Status)
}

// find request
func (r cardRepo) Request(ctx context.Context, id int64) (cards.Request, error) {
	return one(ctx, r.DB, scanRequest, requestColumns+requestFrom+`WHERE q.request_id = ?`+lock(ctx, "q"), id)
}

// update request
func (r cardRepo) UpdateRequest(ctx context.Context, x cards.Request) error {
	return r.update(ctx, `UPDATE card_request SET request_status = ? WHERE request_id = ?`, x.Status, x.ID)
}

// list requests
func (r cardRepo) Requests(ctx context.Context, f cards.RequestFilter, p store.Page) ([]cards.Request, int, error) {
	return paged(ctx, r.DB, scanRequest, requestColumns, requestFrom+`
		WHERE (? = 0 OR q.customer_id = ?) AND (? = '' OR q.request_status = ?)`, `q.request_id DESC`, p,
		f.CustomerID, f.CustomerID, f.Status, f.Status)
}
