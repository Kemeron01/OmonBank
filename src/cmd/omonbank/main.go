// Command omonbank starts the API server of Omon Bank.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/app"
	"github.com/Kemeron01/OmonBank/src/internal/config"
	"github.com/Kemeron01/OmonBank/src/internal/modules/treasury"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/storage/memory"
	"github.com/Kemeron01/OmonBank/src/internal/storage/mysql"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

// everyHour runs the daily work at the start and then every hour, so that a
// restart never skips a day.
func everyHour(ctx context.Context, work func(context.Context) error) {
	tick := time.NewTicker(time.Hour)
	defer tick.Stop()
	for {
		if err := work(ctx); err != nil {
			slog.Error("daily work", "error", err)
		}
		select {
		case <-tick.C:
		case <-ctx.Done():
			return
		}
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.FromEnv()
	if err != nil {
		return err
	}

	storage := memory.New()
	if cfg.DatabaseDSN == "" {
		slog.Warn("DATABASE_DSN is not set: data is kept in memory and will be lost on restart")
	} else {
		db, err := mysql.Open(ctx, cfg.DatabaseDSN)
		if err != nil {
			return err
		}
		defer db.Close()
		storage = db.Storage()
		slog.Info("connected to MySQL")
	}

	a, err := app.New(cfg, storage, app.Outside{Now: clock.System, Feed: treasury.SimulatedFeed{Now: clock.System}})
	if err != nil {
		return err
	}
	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           a.Handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
	}

	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	slog.Info("server started", "addr", cfg.HTTPAddr)
	go everyHour(ctx, a.Daily)

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	slog.Info("server is stopping")
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdown); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
