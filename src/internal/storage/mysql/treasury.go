package mysql

import (
	"context"
	"database/sql"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/treasury"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type treasuryRepo struct{ *DB }

// list currencies
func (r treasuryRepo) Currencies(ctx context.Context) ([]treasury.Currency, error) {
	return many(ctx, r.DB, func(s scanner) (c treasury.Currency, err error) {
		return c, s.Scan(&c.Code, &c.Name)
	}, `SELECT currency_code, currency_name FROM currency ORDER BY currency_code`)
}

// create currency
func (r treasuryRepo) CreateCurrency(ctx context.Context, c treasury.Currency) error {
	return r.exec(ctx, `INSERT INTO currency (currency_code, currency_name) VALUES (?, ?)`, c.Code, c.Name)
}

const rateColumns = `SELECT r.rate_id, r.base_currency, r.quote_currency, r.spread_id, r.entered_by, r.approved_by,
	r.buy_rate, r.sell_rate, r.valid_from, r.is_override, r.rate_status `

// read rate
func scanRate(s scanner) (x treasury.Record, err error) {
	var enteredBy sql.NullInt64
	err = s.Scan(&x.ID, &x.Base, &x.Quote, &x.SpreadID, &enteredBy, &x.ApprovedBy, &x.Buy, &x.Sell, &x.ValidFrom, &x.IsOverride, &x.Status)
	x.EnteredBy = enteredBy.Int64
	return x, err
}

// create rate
func (r treasuryRepo) CreateRate(ctx context.Context, x treasury.Record) (int64, error) {
	return r.insert(ctx, `
		INSERT INTO exchange_rate (base_currency, quote_currency, spread_id, entered_by, approved_by, buy_rate, sell_rate, valid_from, is_override, rate_status)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		x.Base, x.Quote, x.SpreadID, null(x.EnteredBy), x.ApprovedBy, x.Buy, x.Sell, x.ValidFrom, x.IsOverride, x.Status)
}

// find rate
func (r treasuryRepo) Rate(ctx context.Context, id int64) (treasury.Record, error) {
	return one(ctx, r.DB, scanRate, rateColumns+`FROM exchange_rate r WHERE r.rate_id = ?`+lock(ctx, "r"), id)
}

// update rate
func (r treasuryRepo) UpdateRate(ctx context.Context, x treasury.Record) error {
	return r.update(ctx, `UPDATE exchange_rate SET approved_by = ?, valid_from = ?, rate_status = ? WHERE rate_id = ?`, x.ApprovedBy, x.ValidFrom, x.Status, x.ID)
}

// list rates
func (r treasuryRepo) Rates(ctx context.Context, f treasury.RateFilter, p store.Page) ([]treasury.Record, int, error) {
	return paged(ctx, r.DB, scanRate, rateColumns, `FROM exchange_rate r
		WHERE (? = '' OR r.base_currency = ?) AND (? = '' OR r.quote_currency = ?) AND (? = '' OR r.rate_status = ?)`, `r.rate_id DESC`, p,
		f.Base, f.Base, f.Quote, f.Quote, f.Status, f.Status)
}

// list rates
func (r treasuryRepo) CurrentRates(ctx context.Context, at time.Time) ([]treasury.Record, error) {
	return many(ctx, r.DB, scanRate, rateColumns+`FROM (
			SELECT x.*, ROW_NUMBER() OVER (PARTITION BY x.base_currency, x.quote_currency ORDER BY x.valid_from DESC, x.rate_id DESC) AS place
			FROM exchange_rate x
			WHERE x.rate_status = ? AND x.valid_from <= ?
		) r WHERE r.place = 1 ORDER BY r.rate_id`, treasury.Published, at)
}

// create spread
func (r treasuryRepo) CreateSpread(ctx context.Context, s treasury.Spread) (int64, error) {
	return r.insert(ctx, `INSERT INTO spread_configuration (buy_spread, sell_spread, valid_from) VALUES (?, ?, ?)`, s.Buy, s.Sell, s.ValidFrom)
}

// list spreads
func (r treasuryRepo) Spreads(ctx context.Context) ([]treasury.Spread, error) {
	return many(ctx, r.DB, func(s scanner) (x treasury.Spread, err error) {
		return x, s.Scan(&x.ID, &x.Buy, &x.Sell, &x.ValidFrom)
	}, `SELECT spread_id, buy_spread, sell_spread, valid_from FROM spread_configuration ORDER BY spread_id DESC`)
}
