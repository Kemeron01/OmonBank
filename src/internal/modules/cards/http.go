package cards

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/me/cards", authn.Customer(h.mine))
	mux.Handle("GET /api/me/cards/{card_id}", authn.Customer(h.one))
	mux.Handle("POST /api/me/cards/{card_id}/status", authn.Customer(h.change))
	mux.Handle("GET /api/me/cards/{card_id}/status-history", authn.Customer(h.history))
	mux.Handle("PUT /api/me/cards/{card_id}/limits/{limit_type}", authn.Customer(h.setLimit))
	mux.Handle("GET /api/me/card-requests", authn.Customer(h.myRequests))
	mux.Handle("POST /api/me/card-requests", authn.Customer(h.ask))

	mux.Handle("GET /api/staff/card-requests", authn.Staff(h.requests, authn.Cards))
	mux.Handle("POST /api/staff/card-requests/{request_id}/decision", authn.Staff(h.decide, authn.Cards))
	mux.Handle("GET /api/staff/cards/{card_id}", authn.Staff(h.any, authn.Cards))
	mux.Handle("POST /api/staff/cards/{card_id}/status", authn.Staff(h.change, authn.Cards, authn.Monitoring))
	mux.Handle("POST /api/staff/simulator/card-payments", authn.Staff(h.pay, authn.Admin))
}

// current customer
func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

// list cards
func (h HTTP) mine(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.Mine(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// show card
func (h HTTP) one(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "card_id")
	if err != nil {
		return err
	}
	c, err := h.Service.Own(r.Context(), me(r), id)
	return httpx.Respond(w, http.StatusOK, c, err)
}

// show card
func (h HTTP) any(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "card_id")
	if err != nil {
		return err
	}
	c, err := h.Service.Card(r.Context(), id)
	return httpx.Respond(w, http.StatusOK, c, err)
}

// change status
func (h HTTP) change(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "card_id")
	if err != nil {
		return err
	}
	var in Change
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.ChangeStatus(r.Context(), me(r), id, in)
	return httpx.Respond(w, http.StatusOK, c, err)
}

// status history
func (h HTTP) history(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "card_id")
	if err != nil {
		return err
	}
	list, err := h.Service.History(r.Context(), me(r), id)
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// set limit
func (h HTTP) setLimit(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "card_id")
	if err != nil {
		return err
	}
	var in struct {
		MaxAmount int64 `json:"max_amount"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	l, err := h.Service.SetLimit(r.Context(), me(r), id, Limit{Type: LimitType(r.PathValue("limit_type")), MaxAmount: in.MaxAmount})
	return httpx.Respond(w, http.StatusOK, l, err)
}

// list requests
func (h HTTP) myRequests(w http.ResponseWriter, r *http.Request) error {
	list, _, err := h.Service.repo.Requests(r.Context(), RequestFilter{CustomerID: me(r)}, store.Page{})
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// request card
func (h HTTP) ask(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Type      string   `json:"type"`
		AccountNo string   `json:"account_no"`
		CardType  CardType `json:"card_type"`
		Form      Form     `json:"form"`
		Replaces  *int64   `json:"replaces_card_id,string"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	out, err := h.Service.Ask(r.Context(), me(r), Request{Type: in.Type, AccountNo: in.AccountNo, CardType: in.CardType, Form: in.Form, Replaces: in.Replaces})
	return httpx.Respond(w, http.StatusCreated, out, err)
}

// list requests
func (h HTTP) requests(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := RequestFilter{Status: httpx.Enum(r, f, "status", Pending, Approved, Rejected)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Requests(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// decide request
func (h HTTP) decide(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "request_id")
	if err != nil {
		return err
	}
	approve, err := httpx.Decision(w, r)
	if err != nil {
		return err
	}
	out, err := h.Service.Decide(r.Context(), id, approve)
	return httpx.Respond(w, http.StatusOK, out, err)
}

// card payment
func (h HTTP) pay(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		CardID int64  `json:"card_id,string"`
		Amount int64  `json:"amount"`
		Shop   string `json:"shop"`
		Online bool   `json:"is_online"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	t, err := h.Service.Pay(r.Context(), in.CardID, in.Amount, in.Shop, in.Online)
	if err != nil {
		return err
	}
	out, err := h.Service.ledger.Detail(r.Context(), t)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out[0])
	return nil
}
