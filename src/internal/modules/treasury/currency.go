// Package treasury is the Treasury department: currencies, exchange rates and
// the spread of the bank.
package treasury

import "context"

// Currency is identified by its ISO code. All supported currencies have two
// digits after the point, so 1025 always means 10.25.
type Currency struct {
	Code string `json:"currency_code"`
	Name string `json:"name"`
}

// Currencies returns the currencies of the bank.
func (s *Service) Currencies(ctx context.Context) ([]Currency, error) { return s.repo.Currencies(ctx) }

// Known reports whether the bank works with this currency.
func (s *Service) Known(ctx context.Context, code string) (bool, error) {
	list, err := s.repo.Currencies(ctx)
	for _, c := range list {
		if c.Code == code {
			return true, err
		}
	}
	return false, err
}
