// Package authn says who sends the request and what they may open.
package authn

import (
	"context"
	"net/http"
	"slices"

	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

// Department is the code of a bank department. It decides which staff sections
// an employee can open. The first eight are the departments of Phase 1.
type Department string

const (
	CoreBanking Department = "core_banking"
	Onboarding  Department = "onboarding"
	Monitoring  Department = "monitoring"
	Cards       Department = "cards"
	Loans       Department = "loans"
	Payments    Department = "payments"
	Compliance  Department = "compliance"
	Treasury    Department = "treasury"
	Admin       Department = "admin"
)

// Departments lists all departments in the order of Phase 1.
var Departments = []Department{CoreBanking, Onboarding, Monitoring, Cards, Loans, Payments, Compliance, Treasury, Admin}

// Principal is the signed-in user. Exactly one of CustomerID and EmployeeID is set.
type Principal struct {
	UserID     int64
	CustomerID int64
	EmployeeID int64
	Department Department
	Role       string
}

type key struct{}

func With(ctx context.Context, p Principal) context.Context { return context.WithValue(ctx, key{}, p) }

// From returns the signed-in user. Call it only behind SignedIn, Customer or Staff.
func From(ctx context.Context) Principal {
	p, _ := ctx.Value(key{}).(Principal)
	return p
}

var errSignIn = httpx.Unauthorized("unauthorized", "Please sign in.")
var errForbidden = httpx.Forbidden("forbidden", "You do not have access to this section.")

func guard(allowed func(Principal) bool, h httpx.Handler) http.Handler {
	return httpx.Handler(func(w http.ResponseWriter, r *http.Request) error {
		p := From(r.Context())
		if p.UserID == 0 {
			return errSignIn
		}
		if !allowed(p) {
			return errForbidden
		}
		return h(w, r)
	})
}

// SignedIn lets in any user.
func SignedIn(h httpx.Handler) http.Handler {
	return guard(func(Principal) bool { return true }, h)
}

// Customer lets in customers only.
func Customer(h httpx.Handler) http.Handler {
	return guard(func(p Principal) bool { return p.CustomerID != 0 }, h)
}

// Staff lets in employees of the given departments, and administrators.
// Without departments it lets in every employee.
func Staff(h httpx.Handler, departments ...Department) http.Handler {
	return guard(func(p Principal) bool {
		return p.EmployeeID != 0 && (len(departments) == 0 || p.Department == Admin || slices.Contains(departments, p.Department))
	}, h)
}
