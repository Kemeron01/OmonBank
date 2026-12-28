package app_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/treasury"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
)

type market struct {
	usd, eur string
	down     bool
}

// market rates
func (m *market) Quotes(context.Context) ([]treasury.Quote, error) {
	if m.down {
		return nil, errors.New("no connection")
	}
	usd, _ := decimal.Parse(m.usd)
	eur, _ := decimal.Parse(m.eur)
	return []treasury.Quote{{Base: "USD", Quote: "UZS", Mid: usd}, {Base: "EUR", Quote: "UZS", Mid: eur}}, nil
}

// find rate
func (c *client) rate(base string) (buy, sell string) {
	c.b.t.Helper()
	a := c.want(200, "GET", "/exchange-rates?base="+base, nil)
	if a.len("") != 1 {
		return "", ""
	}
	return a.str("0.buy_rate"), a.str("0.sell_rate")
}

// test rates
func TestRatesHaveSpreadAndUnusualChangeWaitsForCFO(t *testing.T) {
	b := newBank(t)
	c := b.register(person("a@b.uz"))
	buy, sell := c.rate("USD")
	eq(t, "buy", buy, "11940.0000")
	eq(t, "sell", sell, "12060.0000")

	m, cfo := b.staff(authn.Treasury, "Treasury Manager"), b.staff(authn.Treasury, "Chief Financial Officer")
	b.sleep(time.Hour)
	b.feed.usd, b.feed.eur = "12600", "14900"
	a := m.want(200, "POST", "/staff/exchange-rates/refresh", nil)
	eq(t, "5% is allowed", a.str("0.status"), "published")
	eq(t, "8% waits", a.str("1.status"), "pending")
	buy, _ = c.rate("EUR")
	eq(t, "customers see the old rate", buy, "13731.0000")

	path := "/staff/exchange-rates/" + a.str("1.rate_id") + "/decision"
	m.refuse(403, "cfo_required", "POST", path, obj{"decision": "approved"})
	b.admin().refuse(403, "cfo_required", "POST", path, obj{"decision": "approved"})
	cfo.want(422, "POST", path, obj{"decision": "maybe"})
	eq(t, "status", cfo.want(200, "POST", path, obj{"decision": "approved"}).str("status"), "published")
	cfo.refuse(409, "already_decided", "POST", path, obj{"decision": "rejected"})
	buy, _ = c.rate("EUR")
	eq(t, "new rate", buy, "14825.5000")
	eq(t, "history is kept", m.want(200, "GET", "/staff/exchange-rates?base=EUR", nil).num("total"), 2)
}

// test manual
func TestManualRateWhenFeedIsDown(t *testing.T) {
	b := newBank(t)
	m, cfo := b.staff(authn.Treasury, "Treasury Manager"), b.staff(authn.Treasury, "Chief Financial Officer")
	b.feed.down = true
	m.refuse(503, "feed_unavailable", "POST", "/staff/exchange-rates/refresh", nil)

	manual := obj{"base_currency": "USD", "quote_currency": "UZS", "buy_rate": "11900.0000", "sell_rate": "12100"}
	m.want(422, "POST", "/staff/exchange-rates/override", with(manual, "sell_rate", "11899.9999"))
	m.want(422, "POST", "/staff/exchange-rates/override", with(manual, "base_currency", "UZS", "quote_currency", "USD"))
	m.want(422, "POST", "/staff/exchange-rates/override", with(manual, "base_currency", "GBP"))
	m.want(400, "POST", "/staff/exchange-rates/override", with(manual, "buy_rate", "-5"))
	a := m.want(201, "POST", "/staff/exchange-rates/override", manual)
	eq(t, "override", a.at("is_override"), any(true))
	eq(t, "pending", m.want(200, "GET", "/staff/exchange-rates?status=pending", nil).num("total"), 1)
	buy, _ := m.rate("USD")
	eq(t, "the old rate works", buy, "11940.0000")
	a = cfo.want(200, "POST", "/staff/exchange-rates/"+a.str("rate_id")+"/decision", obj{"decision": "approved"})
	eq(t, "approved by", a.str("approved_by"), cfo.want(200, "GET", "/auth/session", nil).str("employee_id"))
	buy, _ = m.rate("USD")
	eq(t, "the manual rate works", buy, "11900.0000")

	own := cfo.want(201, "POST", "/staff/exchange-rates/override", manual).str("rate_id")
	cfo.refuse(403, "own_rate", "POST", "/staff/exchange-rates/"+own+"/decision", obj{"decision": "approved"})
	cfo.want(404, "POST", "/staff/exchange-rates/999/decision", obj{"decision": "approved"})
}

// test spread
func TestSpreadStartsOnItsDate(t *testing.T) {
	b := newBank(t)
	m := b.staff(authn.Treasury, "Treasury Manager")
	m.want(422, "POST", "/staff/spreads", obj{"buy_spread": "60", "sell_spread": "1", "valid_from": "2026-12-26T10:00:00Z"})
	m.want(201, "POST", "/staff/spreads", obj{"buy_spread": "1", "sell_spread": "2", "valid_from": "2026-12-26T10:00:00Z"})
	eq(t, "spreads", m.want(200, "GET", "/staff/spreads", nil).len(""), 2)
	m.want(200, "POST", "/staff/exchange-rates/refresh", nil)
	buy, _ := m.rate("USD")
	eq(t, "before the date", buy, "11940.0000")
	b.sleep(2 * time.Hour)
	m.want(200, "POST", "/staff/exchange-rates/refresh", nil)
	buy, sell := m.rate("USD")
	eq(t, "buy", buy, "11880.0000")
	eq(t, "sell", sell, "12240.0000")
	b.staff(authn.Loans, "Loan Officer").refuse(403, "forbidden", "GET", "/staff/spreads", nil)
}
