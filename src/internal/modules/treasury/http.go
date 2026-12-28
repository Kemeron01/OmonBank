package treasury

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/currencies", authn.SignedIn(h.currencies))
	mux.Handle("GET /api/exchange-rates", authn.SignedIn(h.current))

	mux.Handle("GET /api/staff/exchange-rates", authn.Staff(h.rates, authn.Treasury))
	mux.Handle("POST /api/staff/exchange-rates/refresh", authn.Staff(h.refresh, authn.Treasury))
	mux.Handle("POST /api/staff/exchange-rates/override", authn.Staff(h.override, authn.Treasury))
	mux.Handle("POST /api/staff/exchange-rates/{rate_id}/decision", authn.Staff(h.decide, authn.Treasury))
	mux.Handle("GET /api/staff/spreads", authn.Staff(h.spreads, authn.Treasury))
	mux.Handle("POST /api/staff/spreads", authn.Staff(h.addSpread, authn.Treasury))
}

// list currencies
func (h HTTP) currencies(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.Currencies(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// current rates
func (h HTTP) current(w http.ResponseWriter, r *http.Request) error {
	base, quote := r.URL.Query().Get("base"), r.URL.Query().Get("quote")
	list, err := h.Service.repo.CurrentRates(r.Context(), h.Service.now())
	out := []Rate{}
	for _, x := range list {
		if (base == "" || x.Base == base) && (quote == "" || x.Quote == quote) {
			out = append(out, x.Rate)
		}
	}
	return httpx.Respond(w, http.StatusOK, out, err)
}

// list rates
func (h HTTP) rates(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := RateFilter{Base: r.URL.Query().Get("base"), Quote: r.URL.Query().Get("quote"), Status: httpx.Enum(r, f, "status", Pending, Published, Rejected)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Rates(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// refresh rates
func (h HTTP) refresh(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.Refresh(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// manual rate
func (h HTTP) override(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Base  string          `json:"base_currency"`
		Quote string          `json:"quote_currency"`
		Buy   decimal.Decimal `json:"buy_rate"`
		Sell  decimal.Decimal `json:"sell_rate"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	rec, err := h.Service.Override(r.Context(), authn.From(r.Context()).EmployeeID, Rate{Base: in.Base, Quote: in.Quote, Buy: in.Buy, Sell: in.Sell})
	return httpx.Respond(w, http.StatusCreated, rec, err)
}

// decide rate
func (h HTTP) decide(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "rate_id")
	if err != nil {
		return err
	}
	approve, err := httpx.Decision(w, r)
	if err != nil {
		return err
	}
	rec, err := h.Service.Decide(r.Context(), authn.From(r.Context()), id, approve)
	return httpx.Respond(w, http.StatusOK, rec, err)
}

// list spreads
func (h HTTP) spreads(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.Spreads(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// add spread
func (h HTTP) addSpread(w http.ResponseWriter, r *http.Request) error {
	var in Spread
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	in.ID = 0
	s, err := h.Service.AddSpread(r.Context(), in)
	return httpx.Respond(w, http.StatusCreated, s, err)
}
