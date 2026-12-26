// Package store describes what the modules need from a storage.
//
// DB: this is the main place where the database is connected. The modules never
// open connections and never write SQL. Each module declares a Repository
// interface, and a storage package implements it. Now the only implementation is
// storage/memory. To use MySQL, create storage/mysql with the same methods and
// replace memory.New() in cmd/omonbank/main.go.
package store

import (
	"context"
	"errors"
)

// ErrNotFound is returned by repositories when there is no such record.
//
// DB: return it instead of sql.ErrNoRows.
var ErrNotFound = errors.New("not found")

// Page selects a part of a long list.
//
// DB: LIMIT ? OFFSET ?. The total is a separate SELECT COUNT(*) with the same WHERE.
type Page struct {
	Limit  int
	Offset int
}

// Transactor runs several repository calls as one unit.
//
// DB: begin a transaction, put *sql.Tx into ctx, call fn, then commit. If fn
// returns an error or panics, roll back. Every repository method must take the
// transaction from ctx when there is one, and use *sql.DB otherwise. A call with
// a ctx that already has a transaction must join it and not open a second one.
type Transactor interface {
	InTx(ctx context.Context, fn func(ctx context.Context) error) error
}
