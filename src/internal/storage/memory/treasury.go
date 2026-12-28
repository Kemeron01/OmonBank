package memory

import (
	"context"
	"slices"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/treasury"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type treasuryRepo struct {
	currencies *table[string, treasury.Currency]
	rates      *table[int64, treasury.Record]
	spreads    *table[int64, treasury.Spread]
}

// create repository
func newTreasuryRepo(db *DB) *treasuryRepo {
	return &treasuryRepo{currencies: newTable[string, treasury.Currency](db), rates: newTable[int64, treasury.Record](db), spreads: newTable[int64, treasury.Spread](db)}
}

// list currencies
func (r *treasuryRepo) Currencies(ctx context.Context) ([]treasury.Currency, error) {
	return r.currencies.all(ctx, nil), nil
}

// create currency
func (r *treasuryRepo) CreateCurrency(ctx context.Context, c treasury.Currency) error {
	r.currencies.put(ctx, c.Code, c)
	return nil
}

// create rate
func (r *treasuryRepo) CreateRate(ctx context.Context, x treasury.Record) (int64, error) {
	x.ID = r.rates.nextID(ctx)
	r.rates.put(ctx, x.ID, x)
	return x.ID, nil
}

// find rate
func (r *treasuryRepo) Rate(ctx context.Context, id int64) (treasury.Record, error) {
	return r.rates.get(ctx, id)
}

// update rate
func (r *treasuryRepo) UpdateRate(ctx context.Context, x treasury.Record) error {
	return r.rates.update(ctx, x.ID, x)
}

// list rates
func (r *treasuryRepo) Rates(ctx context.Context, f treasury.RateFilter, p store.Page) ([]treasury.Record, int, error) {
	rows, total := cut(r.rates.newest(ctx, func(x treasury.Record) bool {
		return (f.Base == "" || x.Base == f.Base) && (f.Quote == "" || x.Quote == f.Quote) && (f.Status == "" || x.Status == f.Status)
	}), p)
	return rows, total, nil
}

// list rates
func (r *treasuryRepo) CurrentRates(ctx context.Context, at time.Time) (out []treasury.Record, err error) {
	best := map[string]treasury.Record{}
	for _, x := range r.rates.all(ctx, func(x treasury.Record) bool { return x.Status == treasury.Published && !x.ValidFrom.After(at) }) {
		if k := x.Base + x.Quote; !x.ValidFrom.Before(best[k].ValidFrom) {
			best[k] = x
		}
	}
	for _, x := range best {
		out = append(out, x)
	}
	slices.SortFunc(out, func(a, b treasury.Record) int { return int(a.ID - b.ID) })
	return out, nil
}

// create spread
func (r *treasuryRepo) CreateSpread(ctx context.Context, s treasury.Spread) (int64, error) {
	s.ID = r.spreads.nextID(ctx)
	r.spreads.put(ctx, s.ID, s)
	return s.ID, nil
}

// list spreads
func (r *treasuryRepo) Spreads(ctx context.Context) ([]treasury.Spread, error) {
	return r.spreads.newest(ctx, nil), nil
}
