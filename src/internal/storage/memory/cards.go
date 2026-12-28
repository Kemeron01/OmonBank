package memory

import (
	"context"
	"fmt"
	"slices"

	"github.com/Kemeron01/OmonBank/src/internal/modules/cards"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type cardRepo struct {
	db       *DB
	cards    *table[int64, cards.Card]
	limits   *table[string, cards.Limit]
	statuses *table[string, cards.StatusRecord]
	requests *table[int64, cards.Request]
}

// create repository
func newCardRepo(db *DB) *cardRepo {
	return &cardRepo{db: db, cards: newTable[int64, cards.Card](db), limits: newTable[string, cards.Limit](db),
		statuses: newTable[string, cards.StatusRecord](db), requests: newTable[int64, cards.Request](db)}
}

// create card
func (r *cardRepo) CreateCard(ctx context.Context, c cards.Card) (int64, error) {
	c.ID = r.cards.nextID(ctx)
	r.cards.put(ctx, c.ID, c)
	return c.ID, nil
}

// find card
func (r *cardRepo) Card(ctx context.Context, id int64) (c cards.Card, err error) {
	err = r.db.InTx(ctx, func(ctx context.Context) error {
		if c, err = r.cards.get(ctx, id); err != nil {
			return err
		}
		c = r.full(ctx, c)
		return nil
	})
	return c, err
}

// full card
func (r *cardRepo) full(ctx context.Context, c cards.Card) cards.Card {
	c.Limits = nil
	for _, t := range []cards.LimitType{cards.Daily, cards.Monthly, cards.Online, cards.International, cards.ATM} {
		if l, err := r.limits.get(ctx, limitKey(c.ID, t)); err == nil {
			c.Limits = append(c.Limits, l)
		}
	}
	if list, _ := r.Statuses(ctx, c.ID); len(list) > 0 {
		c.Status = list[len(list)-1].Status
	}
	return c
}

// list cards
func (r *cardRepo) CustomerCards(ctx context.Context, customerID int64) (list []cards.Card, err error) {
	err = r.db.InTx(ctx, func(ctx context.Context) error {
		list = r.cards.all(ctx, func(c cards.Card) bool { return c.CustomerID == customerID })
		for i := range list {
			list[i] = r.full(ctx, list[i])
		}
		return nil
	})
	return list, err
}

// limit key
func limitKey(cardID int64, t cards.LimitType) string { return fmt.Sprintf("%d/%s", cardID, t) }

// save limit
func (r *cardRepo) SaveLimit(ctx context.Context, cardID int64, l cards.Limit) error {
	r.limits.put(ctx, limitKey(cardID, l.Type), l)
	return nil
}

// add status
func (r *cardRepo) AddStatus(ctx context.Context, s cards.StatusRecord) error {
	r.statuses.put(ctx, fmt.Sprintf("%d/%d", s.CardID, s.ChangedAt.UnixMilli()), s)
	return nil
}

// list statuses
func (r *cardRepo) Statuses(ctx context.Context, cardID int64) ([]cards.StatusRecord, error) {
	list := r.statuses.all(ctx, func(s cards.StatusRecord) bool { return s.CardID == cardID })
	slices.SortFunc(list, func(a, b cards.StatusRecord) int { return a.ChangedAt.Compare(b.ChangedAt) })
	return list, nil
}

// create request
func (r *cardRepo) CreateRequest(ctx context.Context, x cards.Request) (int64, error) {
	x.ID = r.requests.nextID(ctx)
	r.requests.put(ctx, x.ID, x)
	return x.ID, nil
}

// find request
func (r *cardRepo) Request(ctx context.Context, id int64) (cards.Request, error) {
	return r.requests.get(ctx, id)
}

// update request
func (r *cardRepo) UpdateRequest(ctx context.Context, x cards.Request) error {
	return r.requests.update(ctx, x.ID, x)
}

// list requests
func (r *cardRepo) Requests(ctx context.Context, f cards.RequestFilter, p store.Page) ([]cards.Request, int, error) {
	rows, total := cut(r.requests.newest(ctx, func(x cards.Request) bool {
		return (f.CustomerID == 0 || x.CustomerID == f.CustomerID) && (f.Status == "" || x.Status == f.Status)
	}), p)
	return rows, total, nil
}
