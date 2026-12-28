package treasury

import (
	"testing"

	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
)

// test percent
func TestAddPercent(t *testing.T) {
	d, _ := decimal.Parse("12000")
	if got := addPercent(d, 5000).String(); got != "12060.0000" {
		t.Errorf("12000 + 0.5%% = %s", got)
	}
	if got := addPercent(d, -5000).String(); got != "11940.0000" {
		t.Errorf("12000 - 0.5%% = %s", got)
	}
}
