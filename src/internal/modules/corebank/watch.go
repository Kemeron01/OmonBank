package corebank

import (
	"context"
	"time"
)

// Watcher is Transaction Monitoring. It looks at an operation before the money
// moves and says whether an analyst must check it first. report saves the alerts
// when the id of the transaction is known.
type Watcher interface {
	Inspect(ctx context.Context, t Transaction) (hold bool, report func(ctx context.Context, transactionID int64) error, err error)
}

// Watch turns the monitoring on. Without it every operation goes through.
func (s *Service) Watch(w Watcher) { s.watcher = w }

// Execute is Record for operations that a customer starts. If the monitoring
// finds them suspicious, the money is put on hold and the status is held.
func (s *Service) Execute(ctx context.Context, t Transaction, moves ...Move) (Transaction, error) {
	err := s.tx.InTx(ctx, func(ctx context.Context) (err error) {
		hold, report := false, func(context.Context, int64) error { return nil }
		if s.watcher != nil {
			if hold, report, err = s.watcher.Inspect(ctx, t); err != nil {
				return err
			}
		}
		if hold {
			t, err = s.PutOnHold(ctx, t)
		} else {
			t, err = s.Record(ctx, t, moves...)
		}
		if err != nil {
			return err
		}
		return report(ctx, t.ID)
	})
	return t, err
}

// CountStarted counts recent operations for the count rules of the monitoring.
func (s *Service) CountStarted(ctx context.Context, accountNo string, since time.Time) (int, error) {
	return s.repo.CountStarted(ctx, accountNo, since)
}

// SpentByCard sums the payments of a card for its limits.
func (s *Service) SpentByCard(ctx context.Context, cardID int64, since time.Time) (int64, error) {
	return s.repo.SpentByCard(ctx, cardID, since)
}
