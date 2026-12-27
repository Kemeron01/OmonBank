package treasury

import (
	"context"
	"errors"
	"log/slog"
	"math/big"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const (
	// CFORole is the employee role that approves unusual and manual rates.
	CFORole = "Chief Financial Officer"
	// maxChange is the largest change that is published without approval, in percent.
	maxChange = 5
	// local is the currency that every rate is quoted in, so any pair can be
	// calculated through it.
	local = "UZS"
)

type RateStatus string

const (
	Pending   RateStatus = "pending"
	Published RateStatus = "published"
	Rejected  RateStatus = "rejected"
)

// Rate says how many units of Quote one unit of Base costs. Old rates are never
// changed: they are the history that Phase 1 asks for.
type Rate struct {
	Base      string          `json:"base_currency"`
	Quote     string          `json:"quote_currency"`
	Buy       decimal.Decimal `json:"buy_rate"`
	Sell      decimal.Decimal `json:"sell_rate"`
	ValidFrom time.Time       `json:"valid_from"`
}

// Record is a rate with the data for the staff.
type Record struct {
	Rate
	ID         int64      `json:"rate_id,string"`
	SpreadID   *int64     `json:"spread_id,string"`
	IsOverride bool       `json:"is_override"`
	Status     RateStatus `json:"status"`
	ApprovedBy *int64     `json:"approved_by,string"`
	EnteredBy  int64      `json:"-"` // 0 when the system loaded the rate
}

// Spread is the profit of the bank on an exchange, in percent of the market rate.
type Spread struct {
	ID        int64           `json:"spread_id,string"`
	Buy       decimal.Decimal `json:"buy_spread"`
	Sell      decimal.Decimal `json:"sell_spread"`
	ValidFrom time.Time       `json:"valid_from"`
}

// Quote is a market rate from the feed.
type Quote struct {
	Base, Quote string
	Mid         decimal.Decimal
}

// Feed is the outside FX Market Data Feed. If it changes, only its adapter changes.
type Feed interface {
	Quotes(ctx context.Context) ([]Quote, error)
}

type RateFilter struct {
	Base, Quote string
	Status      RateStatus
}

// Repository keeps the data of Treasury.
//
// DB: tables currency, exchange_rate and spread_configuration. Extra columns that
// are not in the ERD: exchange_rate.status and exchange_rate.entered_by.
type Repository interface {
	Currencies(ctx context.Context) ([]Currency, error)
	// CreateCurrency is used only to fill an empty storage at the first start.
	CreateCurrency(ctx context.Context, c Currency) error

	CreateRate(ctx context.Context, r Record) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Rate(ctx context.Context, id int64) (Record, error)
	UpdateRate(ctx context.Context, r Record) error
	// Rates returns the newest first.
	Rates(ctx context.Context, f RateFilter, p store.Page) ([]Record, int, error)
	// CurrentRates returns the last published rate of each pair at the given time.
	//
	// DB: ROW_NUMBER() OVER (PARTITION BY base_currency, quote_currency
	// ORDER BY valid_from DESC, rate_id DESC) and take row 1.
	CurrentRates(ctx context.Context, at time.Time) ([]Record, error)

	CreateSpread(ctx context.Context, s Spread) (int64, error)
	// Spreads returns the newest first.
	Spreads(ctx context.Context) ([]Spread, error)
}

type Service struct {
	repo Repository
	feed Feed
	tx   store.Transactor
	now  clock.Clock
}

func NewService(repo Repository, feed Feed, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, feed: feed, tx: tx, now: now}
}

// Prepare fills an empty storage with currencies, a spread and the first rates.
func (s *Service) Prepare(ctx context.Context) error {
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		list, err := s.repo.Currencies(ctx)
		if err != nil || len(list) > 0 {
			return err
		}
		for _, c := range []Currency{{"EUR", "Euro"}, {"RUB", "Russian Ruble"}, {"USD", "US Dollar"}, {"UZS", "Uzbek Sum"}} {
			if err := s.repo.CreateCurrency(ctx, c); err != nil {
				return err
			}
		}
		_, err = s.repo.CreateSpread(ctx, Spread{Buy: decimal.Scale / 2, Sell: decimal.Scale / 2, ValidFrom: s.now()})
		return err
	})
	if err != nil {
		return err
	}
	current, err := s.repo.CurrentRates(ctx, s.now())
	if err != nil || len(current) > 0 {
		return err
	}
	if _, err := s.Refresh(ctx); errors.Is(err, errFeed) {
		slog.Warn("the rate feed is not available, the bank starts without rates")
	} else if err != nil {
		return err
	}
	return nil
}

var errFeed = &httpx.Error{Status: 503, Code: "feed_unavailable", Message: "The rate feed is not available. Enter a manual rate."}

// Refresh loads market rates and adds the spread. A rate that changed too much
// waits for the Chief Financial Officer, the others work at once.
func (s *Service) Refresh(ctx context.Context) ([]Record, error) {
	quotes, err := s.feed.Quotes(ctx)
	if err != nil {
		slog.ErrorContext(ctx, "rate feed", "error", err)
		return nil, errFeed
	}
	var out []Record
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		out = nil // the storage may run this function again
		spread, err := s.spread(ctx)
		if err != nil {
			return err
		}
		current, err := s.current(ctx)
		if err != nil {
			return err
		}
		for _, q := range quotes {
			r := Record{Rate: Rate{Base: q.Base, Quote: q.Quote, Buy: addPercent(q.Mid, -spread.Buy), Sell: addPercent(q.Mid, spread.Sell), ValidFrom: s.now()}, SpreadID: &spread.ID, Status: Published}
			if old, ok := current[q.Base+q.Quote]; ok && unusual(old.Rate, r.Rate) {
				r.Status = Pending
			}
			if r.ID, err = s.repo.CreateRate(ctx, r); err != nil {
				return err
			}
			out = append(out, r)
		}
		return nil
	})
	return out, err
}

func addPercent(d, percent decimal.Decimal) decimal.Decimal {
	n, _ := decimal.Round(new(big.Rat).Mul(d.Rat(), big.NewRat(int64(100*decimal.Scale+percent), 100)))
	return decimal.Decimal(n)
}

// unusual compares the middle of two rates.
func unusual(old, r Rate) bool {
	was, is := int64(old.Buy+old.Sell), int64(r.Buy+r.Sell)
	return max(is-was, was-is)*100 > was*maxChange
}

func (s *Service) current(ctx context.Context) (map[string]Record, error) {
	list, err := s.repo.CurrentRates(ctx, s.now())
	out := map[string]Record{}
	for _, r := range list {
		out[r.Base+r.Quote] = r
	}
	return out, err
}

func (s *Service) spread(ctx context.Context) (Spread, error) {
	list, err := s.repo.Spreads(ctx)
	if err != nil {
		return Spread{}, err
	}
	var best Spread
	for _, sp := range list {
		if !sp.ValidFrom.After(s.now()) && sp.ValidFrom.After(best.ValidFrom) {
			best = sp
		}
	}
	if best.ID == 0 {
		return best, httpx.Conflict("spread_required", "Set a spread first.")
	}
	return best, nil
}

// AddSpread saves a spread that starts to work at ValidFrom.
func (s *Service) AddSpread(ctx context.Context, sp Spread) (Spread, error) {
	f := httpx.Fields{}
	f.Check(sp.Buy < 50*decimal.Scale, "buy_spread", "Must be less than 50 percent.")
	f.Check(sp.Sell < 50*decimal.Scale, "sell_spread", "Must be less than 50 percent.")
	f.Check(!sp.ValidFrom.IsZero(), "valid_from", "Is required.")
	err := f.Err()
	if err == nil {
		sp.ID, err = s.repo.CreateSpread(ctx, sp)
	}
	return sp, err
}

// Override saves a manual rate. It works only after approval.
func (s *Service) Override(ctx context.Context, employeeID int64, r Rate) (rec Record, err error) {
	f := httpx.Fields{}
	for field, code := range map[string]string{"base_currency": r.Base, "quote_currency": r.Quote} {
		ok, err := s.Known(ctx, code)
		if err != nil {
			return rec, err
		}
		f.Check(ok, field, "The bank does not have this currency.")
	}
	f.Check(r.Base != local && r.Quote == local, "quote_currency", "Rates are quoted in "+local+".")
	f.Check(r.Buy > 0, "buy_rate", "Must be greater than 0.")
	f.Check(r.Sell >= r.Buy, "sell_rate", "Must not be lower than the buying rate.")
	if err := f.Err(); err != nil {
		return rec, err
	}
	r.ValidFrom = s.now()
	rec = Record{Rate: r, IsOverride: true, Status: Pending, EnteredBy: employeeID}
	rec.ID, err = s.repo.CreateRate(ctx, rec)
	return rec, err
}

// Decide publishes or rejects a pending rate.
func (s *Service) Decide(ctx context.Context, by authn.Principal, id int64, approve bool) (r Record, err error) {
	if by.Role != CFORole {
		return r, httpx.Forbidden("cfo_required", "Only the Chief Financial Officer can decide on rates.")
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if r, err = s.repo.Rate(ctx, id); err != nil {
			return err
		}
		if r.Status != Pending {
			return httpx.Conflict("already_decided", "This rate already has a decision.")
		}
		if r.EnteredBy == by.EmployeeID {
			return httpx.Forbidden("own_rate", "Another person must approve a rate that you entered.")
		}
		r.Status = Rejected
		if approve {
			r.Status, r.ValidFrom = Published, s.now()
		}
		r.ApprovedBy = &by.EmployeeID
		return s.repo.UpdateRate(ctx, r)
	})
	return r, err
}

// ErrNoRate means that the exchange is impossible now.
var ErrNoRate = httpx.Conflict("rate_not_available", "There is no exchange rate for these currencies now.")

// Convert exchanges an amount for a customer. The bank buys the first currency
// at the buy rate and sells the second one at the sell rate. The second result is
// how many units of "to" one unit of "from" gives, or "" without an exchange.
func (s *Service) Convert(ctx context.Context, from, to string, amount int64) (int64, string, error) {
	if from == to {
		return amount, "", nil
	}
	current, err := s.current(ctx)
	if err != nil {
		return 0, "", err
	}
	rate := big.NewRat(1, 1)
	if from != local {
		r, ok := current[from+local]
		if !ok {
			return 0, "", ErrNoRate
		}
		rate.Mul(rate, r.Buy.Rat())
	}
	if to != local {
		r, ok := current[to+local]
		if !ok {
			return 0, "", ErrNoRate
		}
		rate.Quo(rate, r.Sell.Rat())
	}
	out, ok := decimal.Round(new(big.Rat).Mul(rate, new(big.Rat).SetInt64(amount)))
	if !ok {
		return 0, "", httpx.Fields{"amount": "Is too large."}.Err()
	}
	digits := 4
	if rate.Cmp(big.NewRat(1, 1)) < 0 {
		digits = 10
	}
	return out, rate.FloatString(digits), nil
}
