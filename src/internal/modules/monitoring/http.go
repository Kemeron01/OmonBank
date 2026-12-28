package monitoring

import (
	"net/http"
	"strconv"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	staff := func(f httpx.Handler) http.Handler { return authn.Staff(f, authn.Monitoring) }
	mux.Handle("GET /api/staff/monitoring-rules", staff(h.rules))
	mux.Handle("POST /api/staff/monitoring-rules", staff(h.addRule))
	mux.Handle("PATCH /api/staff/monitoring-rules/{rule_id}", staff(h.changeRule))
	mux.Handle("GET /api/staff/fraud-alerts", staff(h.alerts))
	mux.Handle("GET /api/staff/investigation-cases", staff(h.cases))
	mux.Handle("POST /api/staff/investigation-cases", staff(h.openCase))
	mux.Handle("GET /api/staff/investigation-cases/{case_id}", staff(h.oneCase))
	mux.Handle("POST /api/staff/investigation-cases/{case_id}/decision", staff(h.decide))
}

// list rules
func (h HTTP) rules(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.Rules(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// add rule
func (h HTTP) addRule(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Type     RuleType `json:"type"`
		MaxValue int64    `json:"max_value"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	rule, err := h.Service.AddRule(r.Context(), Rule{Type: in.Type, MaxValue: in.MaxValue})
	return httpx.Respond(w, http.StatusCreated, rule, err)
}

// change rule
func (h HTTP) changeRule(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "rule_id")
	if err != nil {
		return err
	}
	var in struct {
		MaxValue int64 `json:"max_value"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	rule, err := h.Service.ChangeRule(r.Context(), id, in.MaxValue)
	return httpx.Respond(w, http.StatusOK, rule, err)
}

// list alerts
func (h HTTP) alerts(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	filter := AlertFilter{Level: httpx.Enum(r, f, "alert_level", Low, Medium, High)}
	if s := r.URL.Query().Get("has_case"); s != "" {
		v, err := strconv.ParseBool(s)
		f.Check(err == nil, "has_case", "Must be true or false.")
		filter.HasCase = &v
	}
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Alerts(r.Context(), filter, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// list cases
func (h HTTP) cases(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	status := httpx.Enum(r, f, "status", Open, Closed)
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Cases(r.Context(), status, page)
	for i := range list {
		if err == nil {
			list[i], err = h.Service.withAlerts(r.Context(), list[i])
		}
	}
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// open case
func (h HTTP) openCase(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		AlertIDs []string `json:"alert_ids"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	ids := make([]int64, len(in.AlertIDs))
	f := httpx.Fields{}
	for i, s := range in.AlertIDs {
		id, err := strconv.ParseInt(s, 10, 64)
		f.Check(err == nil, "alert_ids", "Must be numbers.")
		ids[i] = id
	}
	if err := f.Err(); err != nil {
		return err
	}
	c, err := h.Service.OpenCase(r.Context(), authn.From(r.Context()).EmployeeID, ids)
	return httpx.Respond(w, http.StatusCreated, c, err)
}

// show case
func (h HTTP) oneCase(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "case_id")
	if err != nil {
		return err
	}
	c, err := h.Service.repo.Case(r.Context(), id)
	if err == nil {
		c, err = h.Service.withAlerts(r.Context(), c)
	}
	return httpx.Respond(w, http.StatusOK, c, err)
}

// decide case
func (h HTTP) decide(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "case_id")
	if err != nil {
		return err
	}
	var in struct {
		Decision Decision `json:"decision"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	c, err := h.Service.Decide(r.Context(), id, in.Decision)
	return httpx.Respond(w, http.StatusOK, c, err)
}
