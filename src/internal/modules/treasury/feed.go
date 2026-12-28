package treasury

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
)

type SimulatedFeed struct{ Now clock.Clock }

// market rates
func (f SimulatedFeed) Quotes(context.Context) ([]Quote, error) {
	step := decimal.Decimal(f.Now().Unix() / 3600 % 11)
	move := func(mid decimal.Decimal) decimal.Decimal { return mid + mid*(step-5)/2000 }
	return []Quote{
		{Base: "USD", Quote: local, Mid: move(12_000 * decimal.Scale)},
		{Base: "EUR", Quote: local, Mid: move(13_800 * decimal.Scale)},
		{Base: "RUB", Quote: local, Mid: move(150 * decimal.Scale)},
	}, nil
}
