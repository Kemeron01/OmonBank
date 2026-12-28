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

type snapshotter interface{ snapshot() (restore func()) }

type DB struct {
	mu     sync.Mutex
	tables []snapshotter
}

// create storage
func newDB() *DB { return &DB{} }

// run transaction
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

// lock storage
func (db *DB) do(ctx context.Context, fn func()) {
	if ctx.Value(txKey{}) != db {
		db.mu.Lock()
		defer db.mu.Unlock()
	}
	fn()
}

type table[K cmp.Ordered, V any] struct {
	db   *DB
	rows map[K]V
	seq  int64
}

// create table
func newTable[K cmp.Ordered, V any](db *DB) *table[K, V] {
	t := &table[K, V]{db: db, rows: map[K]V{}}
	db.tables = append(db.tables, t)
	return t
}

// copy table
func (t *table[K, V]) snapshot() func() {
	rows, seq := maps.Clone(t.rows), t.seq
	return func() { t.rows, t.seq = rows, seq }
}

// next id
func (t *table[K, V]) nextID(ctx context.Context) (id int64) {
	t.db.do(ctx, func() { t.seq++; id = t.seq })
	return id
}

// save row
func (t *table[K, V]) put(ctx context.Context, k K, v V) {
	t.db.do(ctx, func() { t.rows[k] = v })
}

// update row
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

// find row
func (t *table[K, V]) get(ctx context.Context, k K) (v V, err error) {
	t.db.do(ctx, func() {
		var ok bool
		if v, ok = t.rows[k]; !ok {
			err = store.ErrNotFound
		}
	})
	return v, err
}

// delete row
func (t *table[K, V]) delete(ctx context.Context, k K) {
	t.db.do(ctx, func() { delete(t.rows, k) })
}

// list rows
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

// newest rows
func (t *table[K, V]) newest(ctx context.Context, match func(V) bool) []V {
	out := t.all(ctx, match)
	slices.Reverse(out)
	return out
}

// first row
func (t *table[K, V]) first(ctx context.Context, match func(V) bool) (V, error) {
	if rows := t.all(ctx, match); len(rows) > 0 {
		return rows[0], nil
	}
	var zero V
	return zero, store.ErrNotFound
}

// cut page
func cut[V any](rows []V, p store.Page) ([]V, int) {
	from := min(p.Offset, len(rows))
	to := len(rows)
	if p.Limit > 0 {
		to = min(from+p.Limit, len(rows))
	}
	return rows[from:to], len(rows)
}
