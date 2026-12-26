package treasury

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Repository keeps the data of Treasury.
//
// DB: table currency.
type Repository interface {
	Currencies(ctx context.Context) ([]Currency, error)
	// CreateCurrency is used only to fill an empty storage at the first start.
	CreateCurrency(ctx context.Context, c Currency) error
}

type Service struct {
	repo Repository
	tx   store.Transactor
}

func NewService(repo Repository, tx store.Transactor) *Service { return &Service{repo: repo, tx: tx} }

// Prepare fills an empty storage.
func (s *Service) Prepare(ctx context.Context) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		list, err := s.repo.Currencies(ctx)
		if err != nil || len(list) > 0 {
			return err
		}
		for _, c := range []Currency{{"EUR", "Euro"}, {"RUB", "Russian Ruble"}, {"USD", "US Dollar"}, {"UZS", "Uzbek Sum"}} {
			if err := s.repo.CreateCurrency(ctx, c); err != nil {
				return err
			}
		}
		return nil
	})
}
