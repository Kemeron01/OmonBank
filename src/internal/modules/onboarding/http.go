package onboarding

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

// HTTP serves the profile, documents and applications of the signed-in customer.
type HTTP struct{ Service *Service }

func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/me/profile", authn.Customer(h.profile))
	mux.Handle("PATCH /api/me/profile", authn.Customer(h.changeProfile))
	mux.Handle("GET /api/me/documents", authn.Customer(h.documents))
	mux.Handle("POST /api/me/documents", authn.Customer(h.addDocument))
	mux.Handle("GET /api/me/registration-applications", authn.Customer(h.applications))
	mux.Handle("POST /api/me/registration-applications", authn.Customer(h.submit))
}

func me(r *http.Request) int64 { return authn.From(r.Context()).CustomerID }

func (h HTTP) profile(w http.ResponseWriter, r *http.Request) error {
	c, err := h.Service.customers.Customer(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, c, err)
}

func (h HTTP) changeProfile(w http.ResponseWriter, r *http.Request) error {
	var in Contacts
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.ChangeContacts(r.Context(), authn.From(r.Context()).UserID, me(r), in)
	return httpx.Respond(w, http.StatusOK, c, err)
}

func (h HTTP) documents(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.applications.Documents(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

func (h HTTP) addDocument(w http.ResponseWriter, r *http.Request) error {
	var in Document
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	d, err := h.Service.AddDocument(r.Context(), me(r), in)
	return httpx.Respond(w, http.StatusCreated, d, err)
}

func (h HTTP) applications(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.applications.CustomerApplications(r.Context(), me(r))
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

func (h HTTP) submit(w http.ResponseWriter, r *http.Request) error {
	a, err := h.Service.Submit(r.Context(), me(r), "web")
	return httpx.Respond(w, http.StatusCreated, a, err)
}
