// Package memory keeps all data in memory. It exists so that the server and the
// tests work before the database is connected. All data is lost on restart.
//
// DB: write storage/mysql with the same repositories and use it instead of this
// package. The comments in the Repository interfaces say what each query needs.
package memory

import (
	"cmp"
	"context"
	"maps"
	"slices"
	"sync"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type txKey struct{}

// snapshotter can save its rows and return a function that restores them.
type snapshotter interface{ snapshot() (restore func()) }

// DB is the whole storage. One lock makes every transaction serializable.
type DB struct {
	mu     sync.Mutex
	tables []snapshotter
}

func newDB() *DB { return &DB{} }

// InTx implements store.Transactor. Changes are undone if fn fails or panics.
func (db *DB) InTx(ctx context.Context, fn func(ctx context.Context) error) (err error) {
	if ctx.Value(txKey{}) == db {
		return fn(ctx)
	}
	db.mu.Lock()
	defer db.mu.Unlock()
	undo := make([]func(), len(db.tables))
	for i, t := range db.tables {
		undo[i] = t.snapshot()
	}
	done := false
	defer func() {
		if !done || err != nil {
			for _, f := range undo {
				f()
			}
		}
	}()
	err = fn(context.WithValue(ctx, txKey{}, db))
	done = true
	return err
}

// do runs fn under the lock, unless the caller already holds it.
func (db *DB) do(ctx context.Context, fn func()) {
	if ctx.Value(txKey{}) != db {
		db.mu.Lock()
		defer db.mu.Unlock()
	}
	fn()
}

// table is a map with an auto-increment counter. Rows are values and must not be
// changed in place.
type table[K cmp.Ordered, V any] struct {
	db   *DB
	rows map[K]V
	seq  int64
}

func newTable[K cmp.Ordered, V any](db *DB) *table[K, V] {
	t := &table[K, V]{db: db, rows: map[K]V{}}
	db.tables = append(db.tables, t)
	return t
}

func (t *table[K, V]) snapshot() func() {
	rows, seq := maps.Clone(t.rows), t.seq
	return func() { t.rows, t.seq = rows, seq }
}

func (t *table[K, V]) nextID(ctx context.Context) (id int64) {
	t.db.do(ctx, func() { t.seq++; id = t.seq })
	return id
}

func (t *table[K, V]) put(ctx context.Context, k K, v V) {
	t.db.do(ctx, func() { t.rows[k] = v })
}

// update replaces an existing row.
func (t *table[K, V]) update(ctx context.Context, k K, v V) (err error) {
	t.db.do(ctx, func() {
		if _, ok := t.rows[k]; !ok {
			err = store.ErrNotFound
			return
		}
		t.rows[k] = v
	})
	return err
}

func (t *table[K, V]) get(ctx context.Context, k K) (v V, err error) {
	t.db.do(ctx, func() {
		var ok bool
		if v, ok = t.rows[k]; !ok {
			err = store.ErrNotFound
		}
	})
	return v, err
}

func (t *table[K, V]) delete(ctx context.Context, k K) {
	t.db.do(ctx, func() { delete(t.rows, k) })
}

// all returns the matching rows ordered by key.
func (t *table[K, V]) all(ctx context.Context, match func(V) bool) (out []V) {
	t.db.do(ctx, func() {
		for _, k := range slices.Sorted(maps.Keys(t.rows)) {
			if v := t.rows[k]; match == nil || match(v) {
				out = append(out, v)
			}
		}
	})
	return out
}

// newest returns the matching rows from the last key to the first.
func (t *table[K, V]) newest(ctx context.Context, match func(V) bool) []V {
	out := t.all(ctx, match)
	slices.Reverse(out)
	return out
}

// first returns the first matching row.
func (t *table[K, V]) first(ctx context.Context, match func(V) bool) (V, error) {
	if rows := t.all(ctx, match); len(rows) > 0 {
		return rows[0], nil
	}
	var zero V
	return zero, store.ErrNotFound
}

// cut returns one page and the total number of rows.
func cut[V any](rows []V, p store.Page) ([]V, int) {
	from := min(p.Offset, len(rows))
	to := len(rows)
	if p.Limit > 0 {
		to = min(from+p.Limit, len(rows))
	}
	return rows[from:to], len(rows)
}
