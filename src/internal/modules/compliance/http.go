package compliance

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/staff/registration-applications/{application_id}", authn.Staff(h.details, authn.Onboarding, authn.Compliance))
	mux.Handle("GET /api/staff/watchlists", authn.Staff(h.watchlists, authn.Compliance))
	mux.Handle("POST /api/staff/customers/{customer_id}/screenings", authn.Staff(h.screen, authn.Compliance))
	mux.Handle("PUT /api/staff/customers/{customer_id}/risk-rating", authn.Staff(h.setRisk, authn.Compliance))
	mux.Handle("POST /api/staff/registration-applications/{application_id}/compliance-check", authn.Staff(h.decide, authn.Compliance))
}

// application details
func (h HTTP) details(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "application_id")
	if err != nil {
		return err
	}
	d, err := h.Service.Details(r.Context(), id)
	return httpx.Respond(w, http.StatusOK, d, err)
}

// list watchlists
func (h HTTP) watchlists(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.Watchlists(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// screen customer
func (h HTTP) screen(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "customer_id")
	if err != nil {
		return err
	}
	var in struct {
		ListID int64           `json:"list_id,string"`
		Result ScreeningResult `json:"result"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	s, err := h.Service.Screen(r.Context(), id, authn.From(r.Context()).EmployeeID, in.ListID, in.Result)
	return httpx.Respond(w, http.StatusCreated, s, err)
}

// set risk
func (h HTTP) setRisk(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "customer_id")
	if err != nil {
		return err
	}
	var in struct {
		RiskRating onboarding.RiskRating `json:"risk_rating"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.SetRisk(r.Context(), id, in.RiskRating)
	return httpx.Respond(w, http.StatusOK, onboarding.ForStaff(c), err)
}

// decide application
func (h HTTP) decide(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "application_id")
	if err != nil {
		return err
	}
	var in struct {
		Type   CheckType   `json:"type"`
		Result CheckResult `json:"result"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.Decide(r.Context(), authn.From(r.Context()), id, in.Type, in.Result)
	return httpx.Respond(w, http.StatusCreated, c, err)
}
