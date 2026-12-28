package loans

import (
	"context"
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type HTTP struct {
	Service *Service
	Once    idem.Guard
}

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/loan-tariffs", authn.SignedIn(h.tariffs))
	mux.Handle("GET /api/me/loan-applications", authn.Customer(h.myApplications))
	mux.Handle("POST /api/me/loan-applications", authn.Customer(h.apply))
	mux.Handle("GET /api/me/loans", authn.Customer(h.mine))
	mux.Handle("GET /api/me/loans/{loan_id}", authn.Customer(h.one))
	mux.Handle("POST /api/me/loans/{loan_id}/payments", authn.Customer(h.repay))

	staff := func(f httpx.Handler) http.Handler { return authn.Staff(f, authn.Loans) }
	mux.Handle("POST /api/staff/loan-tariffs", staff(h.addTariff))
	mux.Handle("GET /api/staff/loan-applications", staff(h.applications))
	mux.Handle("GET /api/staff/loan-applications/{loan_application_id}", staff(h.application))
	mux.Handle("POST /api/staff/loan-applications/{loan_application_id}/decision", staff(h.decide))
	mux.Handle("GET /api/staff/loans", staff(h.loans))
	mux.Handle("GET /api/staff/loans/{loan_id}", staff(h.loan))
	mux.Handle("GET /api/staff/delinquency-cases", staff(h.delinquencies))
	mux.Handle("PATCH /api/staff/delinquency-cases/{delinquency_id}", staff(h.moveCase))
}

// current customer
func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

// list tariffs
func (h HTTP) tariffs(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.Tariffs(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// add tariff
func (h HTTP) addTariff(w http.ResponseWriter, r *http.Request) error {
	var in Tariff
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	in.ID = 0
	t, err := h.Service.AddTariff(r.Context(), in)
	return httpx.Respond(w, http.StatusCreated, t, err)
}

// list applications
func (h HTTP) myApplications(w http.ResponseWriter, r *http.Request) error {
	list, _, err := h.Service.repo.Applications(r.Context(), ApplicationFilter{CustomerID: me(r)}, store.Page{})
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// apply loan
func (h HTTP) apply(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		TariffID  int64  `json:"tariff_id,string"`
		Amount    int64  `json:"amount"`
		AccountNo string `json:"account_no"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	a, err := h.Service.Apply(r.Context(), me(r), in.TariffID, in.Amount, in.AccountNo)
	return httpx.Respond(w, http.StatusCreated, a, err)
}

// list applications
func (h HTTP) applications(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := ApplicationFilter{Status: httpx.Enum(r, f, "status", Pending, Approved, Rejected)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Applications(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// show application
func (h HTTP) application(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "loan_application_id")
	if err != nil {
		return err
	}
	a, err := h.Service.repo.Application(r.Context(), id)
	return httpx.Respond(w, http.StatusOK, a, err)
}

// decide application
func (h HTTP) decide(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "loan_application_id")
	if err != nil {
		return err
	}
	approve, err := httpx.Decision(w, r)
	if err != nil {
		return err
	}
	a, err := h.Service.Decide(r.Context(), authn.From(r.Context()).EmployeeID, id, approve)
	return httpx.Respond(w, http.StatusOK, a, err)
}

// list loans
func (h HTTP) mine(w http.ResponseWriter, r *http.Request) error {
	list, _, err := h.Service.List(r.Context(), LoanFilter{CustomerID: me(r)}, store.Page{})
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// list loans
func (h HTTP) loans(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := LoanFilter{CustomerID: httpx.QueryID(r, f, "customer_id"), Status: httpx.Enum(r, f, "status", Active, Overdue, Closed)}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.List(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// show loan
func (h HTTP) one(w http.ResponseWriter, r *http.Request) error {
	return h.show(w, r, func(ctx context.Context, id int64) (Loan, error) { return h.Service.Own(ctx, me(r), id) })
}

// show loan
func (h HTTP) loan(w http.ResponseWriter, r *http.Request) error {
	return h.show(w, r, h.Service.repo.Loan)
}

// show loan
func (h HTTP) show(w http.ResponseWriter, r *http.Request, find func(context.Context, int64) (Loan, error)) error {
	id, err := httpx.ID(r, "loan_id")
	if err != nil {
		return err
	}
	l, err := find(r.Context(), id)
	if err != nil {
		return err
	}
	d, err := h.Service.Details(r.Context(), l)
	return httpx.Respond(w, http.StatusOK, d, err)
}

// repay loan
func (h HTTP) repay(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "loan_id")
	if err != nil {
		return err
	}
	var in struct {
		From   string `json:"from_account_no"`
		Amount int64  `json:"amount"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	return h.Once.Run(w, r, in, func(ctx context.Context) (any, error) {
		return h.Service.Repay(ctx, me(r), id, in.From, in.Amount)
	})
}

// list delinquencies
func (h HTTP) delinquencies(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	stage := httpx.Enum(r, f, "stage", Reminder, Call, Collections)
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.Delinquencies(r.Context(), stage, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// move case
func (h HTTP) moveCase(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "delinquency_id")
	if err != nil {
		return err
	}
	var in struct {
		Stage Stage `json:"stage"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	d, err := h.Service.MoveCase(r.Context(), id, in.Stage)
	return httpx.Respond(w, http.StatusOK, d, err)
}
