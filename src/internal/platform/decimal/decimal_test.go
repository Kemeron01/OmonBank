package decimal

import (
	"math/big"
	"testing"
)

// test decimal
func TestDecimal(t *testing.T) {
	for in, want := range map[string]string{"11950": "11950.0000", "0.5": "0.5000", "1.2345": "1.2345"} {
		d, err := Parse(in)
		if err != nil || d.String() != want {
			t.Errorf("%s: got %s, %v", in, d, err)
		}
	}
	for _, in := range []string{"", "-1", "1.23456", "1e5", ".5", "1.", "abc"} {
		if _, err := Parse(in); err == nil {
			t.Errorf("%q must be refused", in)
		}
	}
}

// test round
func TestRound(t *testing.T) {
	for _, c := range []struct{ a, b, want int64 }{{5, 2, 3}, {7, 3, 2}, {8, 3, 3}, {4, 2, 2}, {1, 3, 0}} {
		if got, ok := Round(big.NewRat(c.a, c.b)); got != c.want || !ok {
			t.Errorf("%d/%d = %d, want %d", c.a, c.b, got, c.want)
		}
	}
}
