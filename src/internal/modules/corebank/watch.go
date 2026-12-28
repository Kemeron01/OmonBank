package corebank

import (
	"context"
	"time"
)

type Watcher interface {
	Inspect(ctx context.Context, t Transaction) (hold bool, report func(ctx context.Context, transactionID int64) error, err error)
}

// add watcher
func (s *Service) Watch(w Watcher) { s.watcher = w }

// execute payment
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

// count payments
func (s *Service) CountStarted(ctx context.Context, accountNo string, since time.Time) (int, error) {
	return s.repo.CountStarted(ctx, accountNo, since)
}

// card spending
func (s *Service) SpentByCard(ctx context.Context, cardID int64, since time.Time) (int64, error) {
	return s.repo.SpentByCard(ctx, cardID, since)
}
