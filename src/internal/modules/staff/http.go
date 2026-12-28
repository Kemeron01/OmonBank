package staff

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

type HTTP struct{ Service *Service }

// add routes
func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/staff/departments", authn.Staff(h.departments))
	mux.Handle("GET /api/staff/employees", authn.Staff(h.list, authn.Admin))
	mux.Handle("POST /api/staff/employees", authn.Staff(h.create, authn.Admin))
	mux.Handle("PATCH /api/staff/employees/{employee_id}", authn.Staff(h.update, authn.Admin))
}

// list departments
func (h HTTP) departments(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.repo.Departments(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}

// list employees
func (h HTTP) list(w http.ResponseWriter, r *http.Request) error {
	f := httpx.Fields{}
	page := httpx.Page(r, f)
	department := httpx.Enum(r, f, "department", authn.Departments...)
	if err := f.Err(); err != nil {
		return err
	}
	list, total, err := h.Service.repo.Employees(r.Context(), department, page)
	return httpx.Respond(w, http.StatusOK, httpx.NewList(list, total), err)
}

// create employee
func (h HTTP) create(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Employee
		Password string `json:"password"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	in.ID = 0
	e, err := h.Service.Create(r.Context(), in.Employee, in.Password)
	return httpx.Respond(w, http.StatusCreated, e, err)
}

// update employee
func (h HTTP) update(w http.ResponseWriter, r *http.Request) error {
	id, err := httpx.ID(r, "employee_id")
	if err != nil {
		return err
	}
	var in Change
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	e, err := h.Service.Update(r.Context(), authn.From(r.Context()).EmployeeID, id, in)
	return httpx.Respond(w, http.StatusOK, e, err)
}
