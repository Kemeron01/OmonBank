package treasury

import (
	"math/big"
	"testing"
)

func TestDecimal(t *testing.T) {
	for in, want := range map[string]string{"11950": "11950.0000", "0.5": "0.5000", "1.2345": "1.2345"} {
		d, err := ParseDecimal(in)
		if err != nil || d.String() != want {
			t.Errorf("%s: got %s, %v", in, d, err)
		}
	}
	for _, in := range []string{"", "-1", "1.23456", "1e5", ".5", "1.", "abc"} {
		if _, err := ParseDecimal(in); err == nil {
			t.Errorf("%q must be refused", in)
		}
	}
}

func TestRound(t *testing.T) {
	for _, c := range []struct{ a, b, want int64 }{{5, 2, 3}, {7, 3, 2}, {8, 3, 3}, {4, 2, 2}, {1, 3, 0}} {
		if got, ok := round(big.NewRat(c.a, c.b)); got != c.want || !ok {
			t.Errorf("%d/%d = %d, want %d", c.a, c.b, got, c.want)
		}
	}
}

func TestAddPercent(t *testing.T) {
	d, _ := ParseDecimal("12000")
	if got := addPercent(d, 5000).String(); got != "12060.0000" {
		t.Errorf("12000 + 0.5%% = %s", got)
	}
	if got := addPercent(d, -5000).String(); got != "11940.0000" {
		t.Errorf("12000 - 0.5%% = %s", got)
	}
}
