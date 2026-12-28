package memory

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// test undo
func TestInTxUndoesChangesOnError(t *testing.T) {
	ctx := context.Background()
	db := newDB()
	tab := newTable[int64, string](db)
	tab.put(ctx, 1, "old")
	fail := errors.New("fail")
	err := db.InTx(ctx, func(ctx context.Context) error {
		tab.put(ctx, 1, "new")
		tab.put(ctx, tab.nextID(ctx)+1, "second")
		return fail
	})
	if !errors.Is(err, fail) {
		t.Fatalf("got %v", err)
	}
	if v, _ := tab.get(ctx, 1); v != "old" {
		t.Errorf("row 1 = %q, want old", v)
	}
	if _, err := tab.get(ctx, 2); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("row 2 must not exist, got %v", err)
	}
}

// test panic
func TestInTxUndoesChangesOnPanicAndReleasesLock(t *testing.T) {
	ctx := context.Background()
	db := newDB()
	tab := newTable[int64, string](db)
	func() {
		defer func() { _ = recover() }()
		_ = db.InTx(ctx, func(ctx context.Context) error {
			tab.put(ctx, 1, "x")
			panic("boom")
		})
	}()
	if _, err := tab.get(ctx, 1); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("the row must be undone, got %v", err)
	}
}

// test nesting
func TestNestedInTxJoinsAndParallelInTxIsSafe(t *testing.T) {
	db := newDB()
	tab := newTable[int64, int](db)
	tab.put(context.Background(), 1, 0)
	var wg sync.WaitGroup
	for range 50 {
		wg.Go(func() {
			_ = db.InTx(context.Background(), func(ctx context.Context) error {
				return db.InTx(ctx, func(ctx context.Context) error {
					v, _ := tab.get(ctx, 1)
					return tab.update(ctx, 1, v+1)
				})
			})
		})
	}
	wg.Wait()
	if v, _ := tab.get(context.Background(), 1); v != 50 {
		t.Errorf("got %d, want 50", v)
	}
}
