package authn

import (
	"context"
	"net/http"
	"slices"

	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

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

var Departments = []Department{CoreBanking, Onboarding, Monitoring, Cards, Loans, Payments, Compliance, Treasury, Admin}

type Principal struct {
	UserID     int64
	CustomerID int64
	EmployeeID int64
	Department Department
	Role       string
}

type key struct{}

// save user
func With(ctx context.Context, p Principal) context.Context { return context.WithValue(ctx, key{}, p) }

// read user
func From(ctx context.Context) Principal {
	p, _ := ctx.Value(key{}).(Principal)
	return p
}

var errSignIn = httpx.Unauthorized("unauthorized", "Please sign in.")
var errForbidden = httpx.Forbidden("forbidden", "You do not have access to this section.")

// check access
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

// require login
func SignedIn(h httpx.Handler) http.Handler {
	return guard(func(Principal) bool { return true }, h)
}

// require customer
func Customer(h httpx.Handler) http.Handler {
	return guard(func(p Principal) bool { return p.CustomerID != 0 }, h)
}

// require staff
func Staff(h httpx.Handler, departments ...Department) http.Handler {
	return guard(func(p Principal) bool {
		return p.EmployeeID != 0 && (len(departments) == 0 || p.Department == Admin || slices.Contains(departments, p.Department))
	}, h)
}
