// Package auth signs customers and employees in and out.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/modules/staff"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const (
	sessionLifetime = 12 * time.Hour
	attemptWindow   = 15 * time.Minute
	maxAttempts     = 10
)

// User is a login. It belongs to one customer or to one employee.
type User struct {
	ID           int64
	Email        string
	PasswordHash string
	CustomerID   *int64
	EmployeeID   *int64
}

// Session is one signed-in browser. Only the hash of the token is stored, so
// a stolen copy of the database does not let anyone in.
type Session struct {
	TokenHash string
	UserID    int64
	ExpiresAt time.Time
}

// ErrEmailTaken is returned by the repository when the email already has a user.
var ErrEmailTaken = httpx.Conflict("email_taken", "This email is already registered.")

// Repository keeps users and sessions.
//
// DB: tables user_account and session. They are technical and not in the ERD.
type Repository interface {
	// CreateUser saves a new user and returns the id.
	//
	// DB: make email UNIQUE and turn the MySQL error 1062 into ErrEmailTaken.
	// Checking the email with SELECT first is not enough for parallel requests.
	CreateUser(ctx context.Context, u User) (int64, error)
	UserByEmail(ctx context.Context, email string) (User, error)
	User(ctx context.Context, id int64) (User, error)
	UserByEmployee(ctx context.Context, employeeID int64) (User, error)
	// ChangeEmail also returns ErrEmailTaken.
	ChangeEmail(ctx context.Context, userID int64, email string) error

	// DB: token_hash is the primary key, CHAR(64).
	CreateSession(ctx context.Context, s Session) error
	Session(ctx context.Context, tokenHash string) (Session, error)
	DeleteSession(ctx context.Context, tokenHash string) error
	// DeleteExpiredSessions removes sessions that ended before now.
	DeleteExpiredSessions(ctx context.Context, now time.Time) error
}

type Service struct {
	repo      Repository
	customers onboarding.CustomerRepository
	employees staff.Repository
	tx        store.Transactor
	now       clock.Clock
	attempts  attempts
	dummyHash []byte
	cost      int
}

// NewService prepares the service. cost is the bcrypt cost; tests use a low one.
func NewService(repo Repository, customers onboarding.CustomerRepository, employees staff.Repository, tx store.Transactor, now clock.Clock, cost int) (*Service, error) {
	dummy, err := bcrypt.GenerateFromPassword([]byte(rand.Text()), cost)
	if err != nil {
		return nil, err
	}
	return &Service{repo: repo, customers: customers, employees: employees, tx: tx, now: now, dummyHash: dummy, cost: cost,
		attempts: attempts{failed: map[string][]time.Time{}}}, nil
}

// Info describes the signed-in user for the frontend.
type Info struct {
	Kind           string                     `json:"kind"`
	Email          string                     `json:"email"`
	DisplayName    string                     `json:"display_name"`
	CustomerID     *int64                     `json:"customer_id,string"`
	CustomerStatus *onboarding.CustomerStatus `json:"customer_status"`
	EmployeeID     *int64                     `json:"employee_id,string"`
	Department     *authn.Department          `json:"department"`
}

// Register creates a pending customer with a login and signs the customer in.
func (s *Service) Register(ctx context.Context, p onboarding.Profile, password string) (Info, string, error) {
	f := httpx.Fields{}
	p.Validate(f, date.Of(s.now()))
	f.Password(password, "password")
	if err := f.Err(); err != nil {
		return Info{}, "", err
	}
	hash, err := s.hash(password)
	if err != nil {
		return Info{}, "", err
	}
	u := User{Email: p.Email, PasswordHash: hash}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		id, err := s.customers.CreateCustomer(ctx, onboarding.Customer{Profile: p, Status: onboarding.CustomerPending})
		if err != nil {
			return err
		}
		u.CustomerID = &id
		u.ID, err = s.repo.CreateUser(ctx, u)
		return err
	})
	if err != nil {
		return Info{}, "", err
	}
	return s.open(ctx, u)
}

// CreateEmployeeLogin adds a login for an employee inside the caller's transaction.
func (s *Service) CreateEmployeeLogin(ctx context.Context, employeeID int64, email, passwordHash string) error {
	_, err := s.repo.CreateUser(ctx, User{Email: email, PasswordHash: passwordHash, EmployeeID: &employeeID})
	return err
}

// HashPassword is slow on purpose. Call it before a transaction, not inside.
func (s *Service) HashPassword(password string) (string, error) { return s.hash(password) }

func (s *Service) hash(password string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(password), s.cost)
	return string(b), err
}

// Login checks the password. The answer for an unknown email is the same as for
// a wrong password, and it takes the same time.
func (s *Service) Login(ctx context.Context, email, password string) (Info, string, error) {
	f := httpx.Fields{}
	f.Email(&email, "email")
	f.Check(password != "", "password", "Is required.")
	if err := f.Err(); err != nil {
		return Info{}, "", err
	}
	if s.attempts.blocked(email, s.now()) {
		return Info{}, "", &httpx.Error{Status: 429, Code: "too_many_requests", Message: "Too many attempts. Try again in a few minutes."}
	}
	u, err := s.repo.UserByEmail(ctx, email)
	hash := []byte(u.PasswordHash)
	if errors.Is(err, store.ErrNotFound) {
		hash = s.dummyHash
	} else if err != nil {
		return Info{}, "", err
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(password)) != nil || err != nil {
		s.attempts.fail(email, s.now())
		return Info{}, "", httpx.Unauthorized("invalid_credentials", "The email or password is wrong.")
	}
	s.attempts.reset(email)
	return s.open(ctx, u)
}

func (s *Service) open(ctx context.Context, u User) (Info, string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return Info{}, "", err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	if err := s.repo.DeleteExpiredSessions(ctx, s.now()); err != nil {
		return Info{}, "", err
	}
	if err := s.repo.CreateSession(ctx, Session{TokenHash: hashToken(token), UserID: u.ID, ExpiresAt: s.now().Add(sessionLifetime)}); err != nil {
		return Info{}, "", err
	}
	_, info, err := s.describe(ctx, u)
	return info, token, err
}

func (s *Service) Logout(ctx context.Context, token string) error {
	return s.repo.DeleteSession(ctx, hashToken(token))
}

// Identify finds the user of a session token. It reads the customer or employee
// each time, so a new status or department works at once.
func (s *Service) Identify(ctx context.Context, token string) (authn.Principal, error) {
	p, _, err := s.byToken(ctx, token)
	return p, err
}

// Current describes the user of a session token.
func (s *Service) Current(ctx context.Context, token string) (Info, error) {
	_, info, err := s.byToken(ctx, token)
	return info, err
}

func (s *Service) byToken(ctx context.Context, token string) (authn.Principal, Info, error) {
	ses, err := s.repo.Session(ctx, hashToken(token))
	if err != nil {
		return authn.Principal{}, Info{}, err
	}
	if !ses.ExpiresAt.After(s.now()) {
		return authn.Principal{}, Info{}, store.ErrNotFound
	}
	u, err := s.repo.User(ctx, ses.UserID)
	if err != nil {
		return authn.Principal{}, Info{}, err
	}
	return s.describe(ctx, u)
}

func (s *Service) describe(ctx context.Context, u User) (authn.Principal, Info, error) {
	if u.CustomerID != nil {
		c, err := s.customers.Customer(ctx, *u.CustomerID)
		if err != nil {
			return authn.Principal{}, Info{}, err
		}
		return authn.Principal{UserID: u.ID, CustomerID: c.ID},
			Info{Kind: "customer", Email: u.Email, DisplayName: c.DisplayName(), CustomerID: &c.ID, CustomerStatus: &c.Status}, nil
	}
	e, err := s.employees.Employee(ctx, *u.EmployeeID)
	if err != nil {
		return authn.Principal{}, Info{}, err
	}
	return authn.Principal{UserID: u.ID, EmployeeID: e.ID, Department: e.Department, Role: e.Role},
		Info{Kind: "employee", Email: u.Email, DisplayName: e.DisplayName(), EmployeeID: &e.ID, Department: &e.Department}, nil
}

// ChangeEmployeeEmail changes the login of an employee.
func (s *Service) ChangeEmployeeEmail(ctx context.Context, employeeID int64, email string) error {
	u, err := s.repo.UserByEmployee(ctx, employeeID)
	if err != nil {
		return err
	}
	return s.repo.ChangeEmail(ctx, u.ID, email)
}

// ChangeEmail changes the login of the signed-in user.
func (s *Service) ChangeEmail(ctx context.Context, userID int64, email string) error {
	return s.repo.ChangeEmail(ctx, userID, email)
}

func hashToken(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}

// attempts counts wrong passwords for each email. It lives in memory: with
// several servers it must move to a shared storage.
type attempts struct {
	mu     sync.Mutex
	failed map[string][]time.Time
}

func (a *attempts) recent(email string, now time.Time) []time.Time {
	list := a.failed[email]
	for len(list) > 0 && now.Sub(list[0]) >= attemptWindow {
		list = list[1:]
	}
	return list
}

func (a *attempts) blocked(email string, now time.Time) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return len(a.recent(email, now)) >= maxAttempts
}

func (a *attempts) fail(email string, now time.Time) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if len(a.failed) > 10_000 {
		for k := range a.failed {
			if len(a.recent(k, now)) == 0 {
				delete(a.failed, k)
			}
		}
	}
	a.failed[email] = append(a.recent(email, now), now)
}

func (a *attempts) reset(email string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.failed, email)
}
