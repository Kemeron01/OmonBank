package app_test

import (
	"testing"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

// admin signs in as the first administrator.
func (b *bank) admin() *client {
	b.t.Helper()
	c := b.client()
	c.want(200, "POST", "/auth/login", obj{"email": "admin@omonbank.test", "password": testPassword})
	return c
}

func employee(email string, d authn.Department, role string) obj {
	return obj{"first_name": "Malika", "last_name": "Saidova", "email": email, "password": testPassword, "role": role, "department": d, "hire_date": "2026-09-01"}
}

// staff creates an employee and signs them in.
func (b *bank) staff(d authn.Department, role string) *client {
	b.t.Helper()
	b.mu.Lock()
	b.people++
	email := string(rune('a'+b.people)) + "." + string(d) + "@omonbank.test"
	b.mu.Unlock()
	b.admin().want(201, "POST", "/staff/employees", employee(email, d, role))
	c := b.client()
	c.want(200, "POST", "/auth/login", obj{"email": email, "password": testPassword})
	return c
}

func TestEmployees(t *testing.T) {
	b := newBank(t)
	admin := b.admin()
	eq(t, "department", admin.want(200, "GET", "/auth/session", nil).str("department"), "admin")
	eq(t, "departments of Phase 1 and administration", admin.want(200, "GET", "/staff/departments", nil).len(""), 9)

	boss := admin.want(201, "POST", "/staff/employees", employee("boss@omonbank.test", authn.Compliance, "Compliance Manager")).str("employee_id")
	a := admin.want(201, "POST", "/staff/employees", with(employee("Officer@omonbank.test", authn.Compliance, "Compliance Officer"), "supervisor_id", boss))
	id := a.str("employee_id")
	eq(t, "supervisor", a.str("supervisor_id"), boss)
	eq(t, "email", a.str("email"), "officer@omonbank.test")

	admin.refuse(409, "email_taken", "POST", "/staff/employees", employee("officer@omonbank.test", authn.Loans, "Loan Officer"))
	eq(t, "nothing is left after an error", admin.want(200, "GET", "/staff/employees", nil).num("total"), 3)
	eq(t, "compliance employees", admin.want(200, "GET", "/staff/employees?department=compliance&limit=1", nil).num("total"), 2)
	admin.want(422, "GET", "/staff/employees?limit=0", nil)
	admin.want(422, "GET", "/staff/employees?department=kitchen", nil)

	path := "/staff/employees/" + id
	admin.want(422, "PATCH", path, obj{"supervisor_id": id})
	admin.want(422, "PATCH", "/staff/employees/"+boss, obj{"supervisor_id": id}) // a circle
	admin.want(422, "PATCH", path, obj{"supervisor_id": "999"})
	admin.want(422, "PATCH", path, obj{"department": "kitchen"})
	admin.want(404, "PATCH", "/staff/employees/999", obj{"role": "x"})
	a = admin.want(200, "PATCH", path, obj{"supervisor_id": nil, "email": "new@omonbank.test", "department": "loans", "role": "Loan Officer"})
	eq(t, "supervisor is removed", a.at("supervisor_id"), nil)
	eq(t, "first name stays", a.str("first_name"), "Malika")

	b.client().want(401, "POST", "/auth/login", obj{"email": "officer@omonbank.test", "password": testPassword})
	officer := b.client()
	eq(t, "new department", officer.want(200, "POST", "/auth/login", obj{"email": "new@omonbank.test", "password": testPassword}).str("department"), "loans")
}

func TestAccessOfDepartments(t *testing.T) {
	b := newBank(t)
	b.client().refuse(401, "unauthorized", "GET", "/staff/employees", nil)
	customer := b.client()
	customer.want(201, "POST", "/auth/register", person("a@b.uz"))
	customer.refuse(403, "forbidden", "GET", "/staff/departments", nil)
	officer := b.staff(authn.Loans, "Loan Officer")
	officer.want(200, "GET", "/staff/departments", nil)
	officer.refuse(403, "forbidden", "GET", "/staff/employees", nil)
	officer.refuse(403, "forbidden", "POST", "/staff/employees", employee("x@omonbank.test", authn.Admin, "Hacker"))
	self := b.admin()
	id := self.want(200, "GET", "/auth/session", nil).str("employee_id")
	self.refuse(409, "own_department", "PATCH", "/staff/employees/"+id, obj{"department": "loans"})
}
