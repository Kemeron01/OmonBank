package onboarding

import (
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"net/http"
	"strings"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/me/profile", authn.Customer(h.profile))
	mux.Handle("PATCH /api/me/profile", authn.Customer(h.changeProfile))
	mux.Handle("GET /api/me/documents", authn.Customer(h.documents))
	mux.Handle("POST /api/me/documents", authn.Customer(h.addDocument))
	mux.Handle("GET /api/me/registration-applications", authn.Customer(h.applications))
	mux.Handle("POST /api/me/registration-applications", authn.Customer(h.submit))

	mux.Handle("GET /api/staff/customers", authn.Staff(h.findCustomers))
	mux.Handle("GET /api/staff/customers/{customer_id}", authn.Staff(h.customer))
	mux.Handle("GET /api/staff/registration-applications", authn.Staff(h.queue, authn.Onboarding, authn.Compliance))
	mux.Handle("POST /api/staff/registration-applications/{application_id}/verifications", authn.Staff(h.verify, authn.Onboarding))
}

type CustomerForStaff struct {
	Customer
	RiskRating *RiskRating `json:"risk_rating"`
}

// staff view
func ForStaff(c Customer) CustomerForStaff {
	return CustomerForStaff{Customer: c, RiskRating: c.RiskRating}
}

// find customers
func (h HTTP) findCustomers(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := CustomerFilter{
		Search:     strings.TrimSpace(r.URL.Query().Get("search")),
		Status:     httpx.Enum(r, f, "status", CustomerPending, CustomerActive, CustomerRejected, CustomerBlocked),
		RiskRating: httpx.Enum(r, f, "risk_rating", RiskLow, RiskMedium, RiskHigh),
	}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.customers.Customers(r.Context(), filter, page)
	out := make([]CustomerForStaff, len(list))
	for i, c := range list {
		out[i] = ForStaff(c)
	}
	return httpx.Respond(w, http.StatusOK, httpx.NewList(out, total), err)
}

// show customer
func (h HTTP) customer(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "customer_id")
	if err != nil {
		return err
	}
	c, err := h.Service.customers.Customer(r.Context(), id)
	return httpx.Respond(w, http.StatusOK, ForStaff(c), err)
}

// list applications
func (h HTTP) queue(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	status := httpx.Enum(r, f, "status", Submitted, Approved, Rejected)
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.applications.Applications(r.Context(), status, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// verify data
func (h HTTP) verify(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "application_id")
	if err != nil {
		return err
	}
	var in struct {
		Result VerificationResult `json:"result"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	v, err := h.Service.Verify(r.Context(), id, authn.From(r.Context()).EmployeeID, in.Result)
	return httpx.Respond(w, http.StatusCreated, v, err)
}

// current customer
func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

// show profile
func (h HTTP) profile(w http.ResponseWriter, r *http.Request) error {
	c, err := h.Service.customers.Customer(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, c, err)
}

// change profile
func (h HTTP) changeProfile(w http.ResponseWriter, r *http.Request) error {
	var in Contacts
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.ChangeContacts(r.Context(), authn.From(r.Context()).UserID, me(r), in)
	return httpx.Respond(w, http.StatusOK, c, err)
}

// list documents
func (h HTTP) documents(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.applications.Documents(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// add document
func (h HTTP) addDocument(w http.ResponseWriter, r *http.Request) error {
	var in Document
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	d, err := h.Service.AddDocument(r.Context(), me(r), in)
	return httpx.Respond(w, http.StatusCreated, d, err)
}

// list applications
func (h HTTP) applications(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.applications.CustomerApplications(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// submit application
func (h HTTP) submit(w http.ResponseWriter, r *http.Request) error {
	a, err := h.Service.Submit(r.Context(), me(r), "web")
	return httpx.Respond(w, http.StatusCreated, a, err)
}
