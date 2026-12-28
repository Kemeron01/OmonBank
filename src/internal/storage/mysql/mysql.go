package mysql

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"time"

	driver "github.com/go-sql-driver/mysql"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type DB struct{ pool *sql.DB }

// open database
func Open(ctx context.Context, dsn string) (*DB, error) {
	cfg, err := driver.ParseDSN(dsn)
	if err != nil {
		return nil, fmt.Errorf("DATABASE_DSN must look like user:password@tcp(127.0.0.1:3306)/omon_bank: %w", err)
	}
	cfg.ParseTime = true
	cfg.Loc = time.UTC
	cfg.ClientFoundRows = true
	connector, err := driver.NewConnector(cfg)
	if err != nil {
		return nil, err
	}
	pool := sql.OpenDB(connector)
	pool.SetMaxOpenConns(25)
	pool.SetMaxIdleConns(25)
	pool.SetConnMaxLifetime(3 * time.Minute)
	if err := pool.PingContext(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to the database: %w", err)
	}
	return &DB{pool: pool}, nil
}

// close database
func (d *DB) Close() error { return d.pool.Close() }

// check connection
func (d *DB) Ping(ctx context.Context) error { return d.pool.PingContext(ctx) }

type txKey struct{}

const (
	errDuplicate   = 1062
	errLockTimeout = 1205
	errDeadlock    = 1213
	maxAttempts    = 10
)

// check error
func isError(err error, codes ...uint16) bool {
	var e *driver.MySQLError
	if errors.As(err, &e) {
		for _, c := range codes {
			if e.Number == c {
				return true
			}
		}
	}
	return false
}

// run transaction
func (d *DB) InTx(ctx context.Context, fn func(ctx context.Context) error) error {
	if ctx.Value(txKey{}) != nil {
		return fn(ctx)
	}
	for attempt := 1; ; attempt++ {
		err := d.once(ctx, fn)
		if !isError(err, errDeadlock, errLockTimeout) || attempt == maxAttempts {
			return err
		}
		slog.DebugContext(ctx, "transaction is repeated", "attempt", attempt, "error", err)
		select {
		case <-time.After(time.Duration(rand.IntN(10*attempt)+1) * time.Millisecond):
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// run once
func (d *DB) once(ctx context.Context, fn func(ctx context.Context) error) error {
	tx, err := d.pool.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(context.WithValue(ctx, txKey{}, tx)); err != nil {
		return err
	}
	return tx.Commit()
}

type querier interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// current connection
func (d *DB) conn(ctx context.Context) querier {
	if tx, ok := ctx.Value(txKey{}).(*sql.Tx); ok {
		return tx
	}
	return d.pool
}

// lock row
func lock(ctx context.Context, alias string) string {
	if ctx.Value(txKey{}) == nil {
		return ""
	}
	return " FOR UPDATE OF " + alias
}

type scanner interface{ Scan(dest ...any) error }

// read row
func one[T any](ctx context.Context, d *DB, scan func(scanner) (T, error), query string, args ...any) (T, error) {
	v, err := scan(d.conn(ctx).QueryRowContext(ctx, query, args...))
	if errors.Is(err, sql.ErrNoRows) {
		err = store.ErrNotFound
	}
	return v, err
}

// read rows
func many[T any](ctx context.Context, d *DB, scan func(scanner) (T, error), query string, args ...any) ([]T, error) {
	rows, err := d.conn(ctx).QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []T
	for rows.Next() {
		v, err := scan(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

// read value
func value[T any](ctx context.Context, d *DB, query string, args ...any) (T, error) {
	return one(ctx, d, func(s scanner) (v T, err error) { return v, s.Scan(&v) }, query, args...)
}

// read page
func paged[T any](ctx context.Context, d *DB, scan func(scanner) (T, error), columns, from, order string, p store.Page, args ...any) ([]T, int, error) {
	total, err := value[int](ctx, d, "SELECT COUNT(*) "+from, args...)
	if err != nil {
		return nil, 0, err
	}
	query := columns + from + " ORDER BY " + order
	if p.Limit > 0 {
		query += " LIMIT ? OFFSET ?"
		args = append(args, p.Limit, p.Offset)
	}
	list, err := many(ctx, d, scan, query, args...)
	return list, total, err
}

// insert row
func (d *DB) insert(ctx context.Context, query string, args ...any) (int64, error) {
	res, err := d.conn(ctx).ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

// run query
func (d *DB) exec(ctx context.Context, query string, args ...any) error {
	_, err := d.conn(ctx).ExecContext(ctx, query, args...)
	return err
}

// update row
func (d *DB) update(ctx context.Context, query string, args ...any) error {
	res, err := d.conn(ctx).ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return errors.Join(err, store.ErrNotFound)
	}
	return nil
}

// null value
func null[T comparable](v T) any {
	var empty T
	if v == empty {
		return nil
	}
	return v
}
