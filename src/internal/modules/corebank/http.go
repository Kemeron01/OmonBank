package corebank

import (
	"context"
	"net/http"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
)

type HTTP struct {
	Service *Service
	Once    idem.Guard
}

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/me/accounts", authn.Customer(h.mine))
	mux.Handle("POST /api/me/accounts", authn.Customer(h.open))
	mux.Handle("GET /api/me/accounts/{account_no}", authn.Customer(h.one))
	mux.Handle("GET /api/me/accounts/{account_no}/transactions", authn.Customer(h.history))

	mux.Handle("GET /api/staff/accounts", authn.Staff(h.accounts, authn.CoreBanking))
	mux.Handle("PUT /api/staff/accounts/{account_no}/status", authn.Staff(h.setStatus, authn.CoreBanking))
	mux.Handle("POST /api/staff/accounts/{account_no}/deposits", authn.Staff(h.deposit, authn.CoreBanking))
	mux.Handle("GET /api/staff/transactions", authn.Staff(h.transactions, authn.CoreBanking, authn.Monitoring, authn.Payments))
	mux.Handle("GET /api/staff/transactions/{transaction_id}", authn.Staff(h.transaction, authn.CoreBanking, authn.Monitoring, authn.Payments))
}

// list transactions
func (h HTTP) transactions(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page, filter := httpx.Page(r, f), ReadFilter(r, f)
	if err := f.Err(); err != nil {
		return err
	}
	filter.AccountNo = r.URL.Query().Get("account_no")
	list, total, err := h.Service.repo.Transactions(r.Context(), filter, page)
	if err != nil {
		return err
	}
	out, err := h.Service.Detail(r.Context(), list...)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(out, total), err)
}

// show transaction
func (h HTTP) transaction(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "transaction_id")
	if err != nil {
		return err
	}
	t, err := h.Service.Transaction(r.Context(), id)
	if err != nil {
		return err
	}
	out, err := h.Service.Detail(r.Context(), t)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out[0])
	return nil
}

type accountView struct {
	No        string        `json:"account_no"`
	Currency  string        `json:"currency_code"`
	Type      AccountType   `json:"type"`
	Status    AccountStatus `json:"status"`
	Current   int64         `json:"current_balance"`
	Hold      int64         `json:"hold_balance"`
	Available int64         `json:"available_balance"`
	OpenedAt  time.Time     `json:"opened_at"`
}

// prepare transaction
func view(a Account) accountView {
	return accountView{a.No, a.Currency, a.Type, a.Status, a.Current, a.Hold, a.Available(), a.OpenedAt}
}

type staffView struct {
	accountView
	CustomerID int64 `json:"customer_id,string"`
}

// current customer
func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

// list accounts
func (h HTTP) mine(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.CustomerAccounts(r.Context(), me(r))
	out := make([]accountView, len(list))
	for i, a := range list {
		out[i] = view(a)
	}
	return httpx.Respond(w, http.StatusOK, out, err)
}

// open account
func (h HTTP) open(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Currency string      `json:"currency_code"`
		Type     AccountType `json:"type"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	a, err := h.Service.Open(r.Context(), me(r), in.Currency, in.Type)
	return httpx.Respond(w, http.StatusCreated, view(a), err)
}

// show account
func (h HTTP) one(w http.ResponseWriter, r *http.Request) error {
	a, err := h.Service.Own(r.Context(), me(r), r.PathValue("account_no"))
	return httpx.Respond(w, http.StatusOK, view(a), err)
}

// read filter
func ReadFilter(r *http.Request, f httpx.Fields) (t TransactionFilter) {
	t.Type = httpx.Enum(r, f, "type", TransactionTypes...)
	t.Status = httpx.Enum(r, f, "status", TransactionStatuses...)
	day := func(name string, add int) time.Time {
		s := r.URL.Query().Get(name)
		if s == "" {
			return time.Time{}
		}
		d, err := date.Parse(s)
		f.Check(err == nil, name, "Must look like 2026-12-26.")
		return d.AddDays(add).Time()
	}
	t.From, t.To = day("from", 0), day("to", 1)
	return t
}

// account history
func (h HTTP) history(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page, filter := httpx.Page(r, f), ReadFilter(r, f)
	if err := f.Err(); err != nil {
		return err
	}
	a, err := h.Service.Own(r.Context(), me(r), r.PathValue("account_no"))
	if err != nil {
		return err
	}
	list, total, err := h.Service.History(r.Context(), a, filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// list accounts
func (h HTTP) accounts(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := AccountFilter{CustomerID: httpx.QueryID(r, f, "customer_id"), Status: httpx.Enum(r, f, "status", Active, Frozen, Closed)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Accounts(r.Context(), filter, page)
	out := make([]staffView, len(list))
	for i, a := range list {
		out[i] = staffView{view(a), a.CustomerID}
	}
	return httpx.Respond(w, http.StatusOK, httpx.NewList(out, total), err)
}

// set status
func (h HTTP) setStatus(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Status AccountStatus `json:"status"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	a, err := h.Service.SetStatus(r.Context(), r.PathValue("account_no"), in.Status)
	return httpx.Respond(w, http.StatusOK, staffView{view(a), a.CustomerID}, err)
}

// deposit cash
func (h HTTP) deposit(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Amount      int64  `json:"amount"`
		Description string `json:"description"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	return h.Once.Run(w, r, in, func(ctx context.Context) (any, error) {
		t, err := h.Service.PutCash(ctx, r.PathValue("account_no"), in.Amount, in.Description)
		if err != nil {
			return nil, err
		}
		d, err := h.Service.Detail(ctx, t)
		if err != nil {
			return nil, err
		}
		return d[0], nil
	})
}
