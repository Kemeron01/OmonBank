package treasury

import "context"

type Currency struct {
	Code string `json:"currency_code"`
	Name string `json:"name"`
}

// list currencies
func (s *Service) Currencies(ctx context.Context) ([]Currency, error) { return s.repo.Currencies(ctx) }

// check currency
func (s *Service) Known(ctx context.Context, code string) (bool, error) {
	list, err := s.repo.Currencies(ctx)
	for _, c := range list {
		if c.Code == code {
			return true, err
		}
	}
	return false, err
}
