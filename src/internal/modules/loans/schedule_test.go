package loans

import (
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
)

func TestScheduleKnownExample(t *testing.T) {
	// 12000.00 for 12 months at 24% a year: the annuity is 1134.72.
	list := Schedule(1_200_000, 24*decimal.Scale, 12, date.New(2026, time.December, 26))
	if got := list[0].Due; got != (Parts{Interest: 24_000, Principal: 89_472}) {
		t.Errorf("first installment %+v", got)
	}
	if got := list[1].DueDate.String(); got != "2027-02-26" {
		t.Errorf("second date %s", got)
	}
}

func TestScheduleAlwaysReturnsWholePrincipal(t *testing.T) {
	for _, principal := range []int64{10_000, 10_001, 999_999, 123_456_789_012} {
		for _, rate := range []decimal.Decimal{0, 1, 5 * decimal.Scale, 24 * decimal.Scale, 100 * decimal.Scale} {
			for _, term := range []int{1, 2, 12, 60, 360} {
				list := Schedule(principal, rate, term, date.New(2026, time.January, 31))
				var sum int64
				for _, i := range list {
					if i.Due.Interest < 0 || i.Due.Principal < 0 {
						t.Fatalf("negative part %+v", i)
					}
					sum += i.Due.Principal
				}
				if sum != principal || len(list) != term {
					t.Errorf("%d at %s for %d months: principal %d in %d parts", principal, rate, term, sum, len(list))
				}
			}
		}
	}
}

// The example of Phase 2: with a $5 late fee and $20 of interest due, a payment
// of $100 must return $5, $20 and $75.
func TestPaybackExampleOfPhase2(t *testing.T) {
	i := Installment{Due: Parts{LateFee: 500, Interest: 2_000, Principal: 20_000}}
	used, rest := i.Pay(10_000)
	if used != (Parts{500, 2_000, 7_500}) || rest != 0 || i.Left() != 12_500 {
		t.Errorf("used %+v, rest %d, left %d", used, rest, i.Left())
	}
	used, rest = i.Pay(20_000)
	if used != (Parts{Principal: 12_500}) || rest != 7_500 || i.Left() != 0 {
		t.Errorf("second payment: used %+v, rest %d", used, rest)
	}
	small := Installment{Due: Parts{LateFee: 500, Interest: 2_000}}
	if used, _ := small.Pay(300); used != (Parts{LateFee: 300}) {
		t.Errorf("a payment smaller than the fee: %+v", used)
	}
}
