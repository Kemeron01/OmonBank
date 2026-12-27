package staff

import (
	"context"
	"errors"
	"strconv"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Logins is the part of the auth module that employees need.
type Logins interface {
	HashPassword(password string) (string, error)
	CreateEmployeeLogin(ctx context.Context, employeeID int64, email, passwordHash string) error
	ChangeEmployeeEmail(ctx context.Context, employeeID int64, email string) error
}

type Service struct {
	repo   Repository
	logins Logins
	tx     store.Transactor
	now    clock.Clock
}

func NewService(repo Repository, logins Logins, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, logins: logins, tx: tx, now: now}
}

// departments follow Phase 1: one office and one digital place for each.
var departments = []Department{
	{Code: authn.CoreBanking, Name: "Core Banking / Accounts & Ledger", Locations: []string{"Headquarters Core Banking Office", "Digital Banking Portal"}},
	{Code: authn.Onboarding, Name: "Customer Onboarding", Locations: []string{"Customer Service Branch", "Mobile Banking App"}},
	{Code: authn.Monitoring, Name: "Transaction Monitoring", Locations: []string{"Security Operations Center (SOC)", "Monitoring Dashboard Portal"}},
	{Code: authn.Cards, Name: "Cards Operations", Locations: []string{"Cards Operations Office", "Mobile Banking App"}},
	{Code: authn.Loans, Name: "Loans", Locations: []string{"Headquarters Loans Department", "Online Loan Portal"}},
	{Code: authn.Payments, Name: "Payments and Settlement", Locations: []string{"Payments Operations Center", "Mobile and Web Banking App"}},
	{Code: authn.Compliance, Name: "Compliance", Locations: []string{"Headquarters Compliance Office", "Internal Compliance Portal"}},
	{Code: authn.Treasury, Name: "Treasury", Locations: []string{"Headquarters Treasury Desk", "Internal Treasury Portal"}},
	{Code: authn.Admin, Name: "Administration", Locations: []string{"Headquarters"}},
}

// Prepare fills an empty storage with the departments and the first administrator.
func (s *Service) Prepare(ctx context.Context, adminEmail, adminPassword string) error {
	existing, err := s.repo.Departments(ctx)
	if err != nil {
		return err
	}
	if len(existing) == 0 {
		err := s.tx.InTx(ctx, func(ctx context.Context) error {
			for _, d := range departments {
				if err := s.repo.CreateDepartment(ctx, d); err != nil {
					return err
				}
			}
			return nil
		})
		if err != nil {
			return err
		}
	}
	if adminEmail == "" {
		return nil
	}
	_, admins, err := s.repo.Employees(ctx, authn.Admin, store.Page{Limit: 1})
	if err != nil || admins > 0 {
		return err
	}
	_, err = s.Create(ctx, Employee{FirstName: "Bank", LastName: "Administrator", Email: adminEmail, Role: "Administrator", Department: authn.Admin, HireDate: date.Of(s.now())}, adminPassword)
	return err
}

func (e *Employee) validate(f httpx.Fields) {
	f.Text(&e.FirstName, "first_name", 100)
	f.Text(&e.LastName, "last_name", 100)
	f.Text(&e.Role, "role", 100)
	f.Email(&e.Email, "email")
	f.Check(httpx.In(e.Department, authn.Departments...), "department", "Has an unknown value.")
	f.Check(!e.HireDate.IsZero(), "hire_date", "Is required.")
}

// checkSupervisor makes sure that the supervisor exists and that nobody
// supervises themselves, even through other people.
func (s *Service) checkSupervisor(ctx context.Context, e Employee) error {
	next := e.SupervisorID
	for next != nil {
		f := httpx.Fields{}
		f.Check(*next != e.ID, "supervisor_id", "An employee cannot supervise themselves.")
		if err := f.Err(); err != nil {
			return err
		}
		boss, err := s.repo.Employee(ctx, *next)
		if errors.Is(err, store.ErrNotFound) {
			f.Check(false, "supervisor_id", "There is no such employee.")
			return f.Err()
		}
		if err != nil {
			return err
		}
		next = boss.SupervisorID
	}
	return nil
}

// Create adds an employee together with a login.
func (s *Service) Create(ctx context.Context, e Employee, password string) (Employee, error) {
	f := httpx.Fields{}
	e.validate(f)
	f.Password(password, "password")
	if err := f.Err(); err != nil {
		return Employee{}, err
	}
	hash, err := s.logins.HashPassword(password)
	if err != nil {
		return Employee{}, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if err := s.checkSupervisor(ctx, e); err != nil {
			return err
		}
		if e.ID, err = s.repo.CreateEmployee(ctx, e); err != nil {
			return err
		}
		return s.logins.CreateEmployeeLogin(ctx, e.ID, e.Email, hash)
	})
	return e, err
}

// Change holds the new values of an employee. A nil field stays as it was.
type Change struct {
	FirstName    *string                `json:"first_name"`
	LastName     *string                `json:"last_name"`
	Email        *string                `json:"email"`
	Role         *string                `json:"role"`
	Department   *authn.Department      `json:"department"`
	SupervisorID httpx.Optional[string] `json:"supervisor_id"`
}

func set[T any](dst, src *T) {
	if src != nil {
		*dst = *src
	}
}

// Update changes an employee. editorID is the administrator who does it.
func (s *Service) Update(ctx context.Context, editorID, id int64, c Change) (e Employee, err error) {
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if e, err = s.repo.Employee(ctx, id); err != nil {
			return err
		}
		old := e
		set(&e.FirstName, c.FirstName)
		set(&e.LastName, c.LastName)
		set(&e.Email, c.Email)
		set(&e.Role, c.Role)
		set(&e.Department, c.Department)
		f := httpx.Fields{}
		if c.SupervisorID.Set {
			e.SupervisorID = nil
			if v := c.SupervisorID.Value; v != nil {
				n, err := strconv.ParseInt(*v, 10, 64)
				f.Check(err == nil && n > 0, "supervisor_id", "There is no such employee.")
				e.SupervisorID = &n
			}
		}
		e.validate(f)
		if err := f.Err(); err != nil {
			return err
		}
		if id == editorID && e.Department != old.Department {
			return httpx.Conflict("own_department", "You cannot change your own department.")
		}
		if err := s.checkSupervisor(ctx, e); err != nil {
			return err
		}
		if e.Email != old.Email {
			if err := s.logins.ChangeEmployeeEmail(ctx, id, e.Email); err != nil {
				return err
			}
		}
		return s.repo.UpdateEmployee(ctx, e)
	})
	return e, err
}
