package payments

import (
	"context"
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
)

type HTTP struct {
	Service *Service
	Once    idem.Guard
}

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("POST /api/me/payments/quote", authn.Customer(h.quote))
	mux.Handle("POST /api/me/payments", authn.Customer(h.send))
	mux.Handle("GET /api/me/payments", authn.Customer(h.mine))
	mux.Handle("GET /api/me/payments/{payment_id}", authn.Customer(h.one))
	mux.Handle("POST /api/me/payments/{payment_id}/cancel", authn.Customer(h.cancel))

	mux.Handle("GET /api/staff/payments", authn.Staff(h.all, authn.Payments))
}

// current customer
func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

// preview payment
func (h HTTP) quote(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		From   string `json:"from_account_no"`
		To     string `json:"to_account_no"`
		Amount int64  `json:"amount"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	q, err := h.Service.Preview(r.Context(), me(r), in.From, in.To, in.Amount)
	return httpx.Respond(w, http.StatusOK, q, err)
}

// send payment
func (h HTTP) send(w http.ResponseWriter, r *http.Request) error {
	var in Order
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	return h.Once.Run(w, r, in, func(ctx context.Context) (any, error) { return h.Service.Send(ctx, me(r), in) })
}

// list payments
func (h HTTP) mine(w http.ResponseWriter, r *http.Request) error { return h.list(w, r, me(r)) }

// list payments
func (h HTTP) all(w http.ResponseWriter, r *http.Request) error { return h.list(w, r, 0) }

// list payments
func (h HTTP) list(w http.ResponseWriter, r *http.Request, customerID int64) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := Filter{CustomerID: customerID, Status: httpx.Enum(r, f, "status", corebank.TransactionStatuses...)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Instructions(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// show payment
func (h HTTP) one(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "payment_id")
	if err != nil {
		return err
	}
	i, err := h.Service.Own(r.Context(), me(r), id)
	return httpx.Respond(w, http.StatusOK, i, err)
}

// cancel payment
func (h HTTP) cancel(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "payment_id")
	if err != nil {
		return err
	}
	i, err := h.Service.Cancel(r.Context(), me(r), id)
	return httpx.Respond(w, http.StatusOK, i, err)
}
