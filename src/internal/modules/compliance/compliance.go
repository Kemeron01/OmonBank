// Package compliance is the Compliance department: KYC and KYB checks,
// screening against watchlists and the risk rating of customers.
package compliance

import (
	"context"
	"errors"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// ManagerRole is the employee role that may approve a high-risk customer.
const ManagerRole = "Compliance Manager"

type Watchlist struct {
	ID   int64  `json:"list_id,string"`
	Name string `json:"name"`
	Type string `json:"type"` // sanctions or pep
}

type ScreeningResult string

const (
	Clear ScreeningResult = "clear"
	Match ScreeningResult = "match"
)

// Screening is identified by the employee, the customer and the list. Repeating
// it replaces the result and the time.
type Screening struct {
	CustomerID int64           `json:"-"`
	ListID     int64           `json:"list_id,string"`
	ListName   string          `json:"list_name"`
	Result     ScreeningResult `json:"result"`
	ScreenedAt time.Time       `json:"screened_at"`
	EmployeeID int64           `json:"employee_id,string"`
}

type CheckType string

const (
	KYC CheckType = "kyc" // an individual
	KYB CheckType = "kyb" // a company
)

type CheckResult string

const (
	Approved CheckResult = "approved"
	Rejected CheckResult = "rejected"
)

// Check is the final decision on a registration application.
type Check struct {
	ID            int64       `json:"check_id,string"`
	ApplicationID int64       `json:"-"`
	Type          CheckType   `json:"type"`
	Result        CheckResult `json:"result"`
	CheckedAt     time.Time   `json:"checked_at"`
	EmployeeID    int64       `json:"employee_id,string"`
}

// Repository keeps watchlists, screenings and checks.
//
// DB: tables watchlist, screens and compliance_check.
type Repository interface {
	Watchlists(ctx context.Context) ([]Watchlist, error)
	// CreateWatchlist is used only to fill an empty storage at the first start.
	CreateWatchlist(ctx context.Context, l Watchlist) error

	// SaveScreening adds or replaces a screening.
	//
	// DB: PRIMARY KEY (employee_id, customer_id, list_id), use
	// INSERT ... ON DUPLICATE KEY UPDATE. ListName comes from a JOIN and is not stored.
	SaveScreening(ctx context.Context, s Screening) error
	Screenings(ctx context.Context, customerID int64) ([]Screening, error)

	// DB: application_id is UNIQUE, one application has one check.
	CreateCheck(ctx context.Context, c Check) (int64, error)
	// CheckOf returns store.ErrNotFound while there is no decision.
	CheckOf(ctx context.Context, applicationID int64) (Check, error)
}

type Service struct {
	repo         Repository
	customers    onboarding.CustomerRepository
	applications onboarding.ApplicationRepository
	tx           store.Transactor
	now          clock.Clock
}

func NewService(repo Repository, customers onboarding.CustomerRepository, applications onboarding.ApplicationRepository, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, customers: customers, applications: applications, tx: tx, now: now}
}

// Prepare fills an empty storage with the two lists of Phase 1.
func (s *Service) Prepare(ctx context.Context) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		lists, err := s.repo.Watchlists(ctx)
		if err != nil || len(lists) > 0 {
			return err
		}
		if err := s.repo.CreateWatchlist(ctx, Watchlist{Name: "Sanctions list", Type: "sanctions"}); err != nil {
			return err
		}
		return s.repo.CreateWatchlist(ctx, Watchlist{Name: "PEP list", Type: "pep"})
	})
}

// Details is everything that an employee needs to check an application.
type Details struct {
	Application   onboarding.Application      `json:"application"`
	Customer      onboarding.CustomerForStaff `json:"customer"`
	Documents     []onboarding.Document       `json:"documents"`
	Verifications []onboarding.Verification   `json:"verifications"`
	Check         *Check                      `json:"compliance_check"`
	Screenings    []Screening                 `json:"screenings"`
}

func (s *Service) Details(ctx context.Context, applicationID int64) (d Details, err error) {
	if d.Application, err = s.applications.Application(ctx, applicationID); err != nil {
		return d, err
	}
	c, err := s.customers.Customer(ctx, d.Application.CustomerID)
	if err != nil {
		return d, err
	}
	d.Customer = onboarding.ForStaff(c)
	if d.Documents, err = s.applications.Documents(ctx, c.ID); err != nil {
		return d, err
	}
	if d.Verifications, err = s.applications.Verifications(ctx, applicationID); err != nil {
		return d, err
	}
	if d.Screenings, err = s.repo.Screenings(ctx, c.ID); err != nil {
		return d, err
	}
	d.Documents, d.Verifications, d.Screenings = httpx.NonNil(d.Documents), httpx.NonNil(d.Verifications), httpx.NonNil(d.Screenings)
	switch check, err := s.repo.CheckOf(ctx, applicationID); {
	case err == nil:
		d.Check = &check
	case !errors.Is(err, store.ErrNotFound):
		return d, err
	}
	return d, nil
}

// Screen saves the result of a comparison with one watchlist.
func (s *Service) Screen(ctx context.Context, customerID, employeeID, listID int64, result ScreeningResult) (sc Screening, err error) {
	lists, err := s.repo.Watchlists(ctx)
	if err != nil {
		return sc, err
	}
	name := ""
	for _, l := range lists {
		if l.ID == listID {
			name = l.Name
		}
	}
	f := httpx.Fields{}
	f.Check(name != "", "list_id", "There is no such list.")
	f.Check(httpx.In(result, Clear, Match), "result", "Must be clear or match.")
	if err := f.Err(); err != nil {
		return sc, err
	}
	if _, err := s.customers.Customer(ctx, customerID); err != nil {
		return sc, err
	}
	sc = Screening{CustomerID: customerID, ListID: listID, ListName: name, Result: result, ScreenedAt: s.now(), EmployeeID: employeeID}
	return sc, s.repo.SaveScreening(ctx, sc)
}

func (s *Service) SetRisk(ctx context.Context, customerID int64, risk onboarding.RiskRating) (c onboarding.Customer, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(risk, onboarding.RiskLow, onboarding.RiskMedium, onboarding.RiskHigh), "risk_rating", "Must be low, medium or high.")
	if err := f.Err(); err != nil {
		return c, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if c, err = s.customers.Customer(ctx, customerID); err != nil {
			return err
		}
		c.RiskRating = &risk
		return s.customers.UpdateCustomer(ctx, c)
	})
	return c, err
}

// Decide approves or rejects an application. An approved customer becomes active
// and may open accounts.
func (s *Service) Decide(ctx context.Context, by authn.Principal, applicationID int64, typ CheckType, result CheckResult) (check Check, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(typ, KYC, KYB), "type", "Must be kyc or kyb.")
	f.Check(httpx.In(result, Approved, Rejected), "result", "Must be approved or rejected.")
	if err := f.Err(); err != nil {
		return check, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		a, err := s.applications.Application(ctx, applicationID)
		if err != nil {
			return err
		}
		if a.Status != onboarding.Submitted {
			return httpx.Conflict("already_checked", "This application already has a decision.")
		}
		c, err := s.customers.Customer(ctx, a.CustomerID)
		if err != nil {
			return err
		}
		f.Check((typ == KYB) == (c.Type == onboarding.Corporate), "type", "Use kyc for an individual and kyb for a company.")
		if err := f.Err(); err != nil {
			return err
		}
		a.Status, c.Status = onboarding.Rejected, onboarding.CustomerRejected
		if result == Approved {
			if err := s.mayApprove(ctx, by, a, c); err != nil {
				return err
			}
			a.Status, c.Status = onboarding.Approved, onboarding.CustomerActive
		}
		check = Check{ApplicationID: a.ID, Type: typ, Result: result, CheckedAt: s.now(), EmployeeID: by.EmployeeID}
		if check.ID, err = s.repo.CreateCheck(ctx, check); err != nil {
			return err
		}
		if err := s.applications.UpdateApplication(ctx, a); err != nil {
			return err
		}
		return s.customers.UpdateCustomer(ctx, c)
	})
	return check, err
}

// mayApprove holds the approval rules of Phase 1: verified data, a clear
// screening against every list, a risk rating, and the manager for high risk.
func (s *Service) mayApprove(ctx context.Context, by authn.Principal, a onboarding.Application, c onboarding.Customer) error {
	verifications, err := s.applications.Verifications(ctx, a.ID)
	if err != nil {
		return err
	}
	if n := len(verifications); n == 0 || verifications[n-1].Result != onboarding.Passed {
		return httpx.Conflict("verification_required", "Customer Onboarding must verify the data first.")
	}
	lists, err := s.repo.Watchlists(ctx)
	if err != nil {
		return err
	}
	screenings, err := s.repo.Screenings(ctx, c.ID)
	if err != nil {
		return err
	}
	// Only the last result for each list counts, and only if it was made for
	// this application.
	last := map[int64]Screening{}
	for _, sc := range screenings {
		if !sc.ScreenedAt.Before(a.SubmittedAt) && !sc.ScreenedAt.Before(last[sc.ListID].ScreenedAt) {
			last[sc.ListID] = sc
		}
	}
	for _, l := range lists {
		sc, ok := last[l.ID]
		if !ok {
			return httpx.Conflict("screening_required", "Screen the customer against every watchlist first.")
		}
		if sc.Result == Match {
			return httpx.Conflict("watchlist_match", "The customer is on a watchlist and cannot be approved.")
		}
	}
	if c.RiskRating == nil {
		return httpx.Conflict("risk_rating_required", "Set the risk rating first.")
	}
	if *c.RiskRating == onboarding.RiskHigh && by.Role != ManagerRole {
		return httpx.Forbidden("manager_required", "Only the Compliance Manager can approve a high-risk customer.")
	}
	return nil
}
