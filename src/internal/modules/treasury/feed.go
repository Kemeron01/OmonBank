package treasury

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
)

// SimulatedFeed plays the role of the FX Market Data Feed, because Omon Bank is
// a simulation. The rates move a little every hour.
type SimulatedFeed struct{ Now clock.Clock }

func (f SimulatedFeed) Quotes(context.Context) ([]Quote, error) {
	step := Decimal(f.Now().Unix() / 3600 % 11) // from 0 to 10
	move := func(mid Decimal) Decimal { return mid + mid*(step-5)/2000 }
	return []Quote{
		{Base: "USD", Quote: local, Mid: move(12_000 * scale)},
		{Base: "EUR", Quote: local, Mid: move(13_800 * scale)},
		{Base: "RUB", Quote: local, Mid: move(150 * scale)},
	}, nil
}
