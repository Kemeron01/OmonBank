// Package app connects the modules with each other and with the HTTP routes.
package app

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"golang.org/x/crypto/bcrypt"

	"github.com/Kemeron01/OmonBank/src/internal/config"
	"github.com/Kemeron01/OmonBank/src/internal/modules/auth"
	"github.com/Kemeron01/OmonBank/src/internal/modules/cards"
	"github.com/Kemeron01/OmonBank/src/internal/modules/compliance"
	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/modules/loans"
	"github.com/Kemeron01/OmonBank/src/internal/modules/monitoring"
	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/modules/payments"
	"github.com/Kemeron01/OmonBank/src/internal/modules/staff"
	"github.com/Kemeron01/OmonBank/src/internal/modules/treasury"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Storage is the set of repositories that the application needs.
// Both storage/mysql and storage/memory fill it.
type Storage struct {
	// Ping checks the connection. It may be nil.
	Ping         func(ctx context.Context) error
	Tx           store.Transactor
	Auth         auth.Repository
	Customers    onboarding.CustomerRepository
	Applications onboarding.ApplicationRepository
	Compliance   compliance.Repository
	Ledger       corebank.Repository
	Treasury     treasury.Repository
	Idempotency  idem.Repository
	Payments     payments.Repository
	Monitoring   monitoring.Repository
	Cards        cards.Repository
	Loans        loans.Repository
	Staff        staff.Repository
}

type App struct {
	Handler http.Handler
	// Daily is the work that the bank does without a request: it finds overdue
	// loans. It is safe to run it more often than once a day.
	Daily func(ctx context.Context) error
}

// Outside is what the application takes from the outside world. Tests replace it.
type Outside struct {
	Now  clock.Clock
	Feed treasury.Feed
}

func New(cfg config.Config, st Storage, out Outside) (*App, error) {
	now := out.Now
	cost := bcrypt.DefaultCost
	if cfg.FastHash {
		cost = bcrypt.MinCost
	}
	logins, err := auth.NewService(st.Auth, st.Customers, st.Staff, st.Tx, now, cost)
	if err != nil {
		return nil, err
	}

	employees := staff.NewService(st.Staff, logins, st.Tx, now)
	if err := employees.Prepare(context.Background(), cfg.AdminEmail, cfg.AdminPassword); err != nil {
		return nil, fmt.Errorf("prepare the storage: %w", err)
	}

	customers := onboarding.NewService(st.Customers, st.Applications, logins, st.Tx, now)
	checks := compliance.NewService(st.Compliance, st.Customers, st.Applications, st.Tx, now)
	if err := checks.Prepare(context.Background()); err != nil {
		return nil, fmt.Errorf("prepare the storage: %w", err)
	}
	rates := treasury.NewService(st.Treasury, out.Feed, st.Tx, now)
	if err := rates.Prepare(context.Background()); err != nil {
		return nil, fmt.Errorf("prepare the storage: %w", err)
	}
	ledger := corebank.NewService(st.Ledger, st.Customers, rates, st.Tx, now)
	once := idem.Guard{Repo: st.Idempotency, Tx: st.Tx}
	transfers := payments.NewService(st.Payments, ledger, rates, st.Tx, now)
	plastic := cards.NewService(st.Cards, ledger, st.Tx, now)
	watch := monitoring.NewService(st.Monitoring, ledger, rates, map[corebank.TransactionType]monitoring.Settler{
		corebank.Inner:       transfers,
		corebank.Outer:       transfers,
		corebank.CardPayment: plastic,
	}, st.Tx, now)
	if err := watch.Prepare(context.Background()); err != nil {
		return nil, fmt.Errorf("prepare the storage: %w", err)
	}
	ledger.Watch(watch)
	credit := loans.NewService(st.Loans, ledger, rates, st.Tx, now)
	if err := credit.Prepare(context.Background()); err != nil {
		return nil, fmt.Errorf("prepare the storage: %w", err)
	}

	mux := http.NewServeMux()
	authHTTP := auth.HTTP{Service: logins, Secure: cfg.CookieSecure}
	authHTTP.Routes(mux)
	staff.HTTP{Service: employees}.Routes(mux)
	onboarding.HTTP{Service: customers}.Routes(mux)
	compliance.HTTP{Service: checks}.Routes(mux)
	treasury.HTTP{Service: rates}.Routes(mux)
	corebank.HTTP{Service: ledger, Once: once}.Routes(mux)
	payments.HTTP{Service: transfers, Once: once}.Routes(mux)
	monitoring.HTTP{Service: watch}.Routes(mux)
	cards.HTTP{Service: plastic}.Routes(mux)
	loans.HTTP{Service: credit, Once: once}.Routes(mux)

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		if st.Ping != nil {
			if err := st.Ping(r.Context()); err != nil {
				slog.ErrorContext(r.Context(), "database", "error", err)
				httpx.JSON(w, http.StatusServiceUnavailable, map[string]string{"status": "no database"})
				return
			}
		}
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.Handle("/", httpx.Handler(func(http.ResponseWriter, *http.Request) error { return httpx.NotFound() }))

	return &App{Handler: httpx.Wrap(authHTTP.Middleware(mux)), Daily: credit.CheckAll}, nil
}
