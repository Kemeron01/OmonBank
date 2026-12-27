package loans

import (
	"math/big"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/decimal"
)

// Schedule divides a loan into equal monthly payments (an annuity). The last one
// differs by a few units because of rounding.
func Schedule(principal int64, yearly decimal.Decimal, term int, start date.Date) []Installment {
	monthly := new(big.Rat).Quo(yearly.Rat(), big.NewRat(1200, 1))
	payment := new(big.Rat).SetFrac64(principal, int64(term))
	if monthly.Sign() > 0 {
		// payment = principal * r * (1+r)^n / ((1+r)^n - 1)
		one := big.NewRat(1, 1)
		growth, step := big.NewRat(1, 1), new(big.Rat).Add(one, monthly)
		for range term {
			growth.Mul(growth, step)
		}
		payment.SetInt64(principal)
		payment.Mul(payment, monthly).Mul(payment, growth).Quo(payment, new(big.Rat).Sub(growth, one))
	}
	whole, _ := decimal.Round(payment)

	left := principal
	out := make([]Installment, term)
	for i := range out {
		interest, _ := decimal.Round(new(big.Rat).Mul(new(big.Rat).SetInt64(left), monthly))
		part := min(max(whole-interest, 0), left)
		if i == term-1 {
			part = left
		}
		left -= part
		out[i] = Installment{No: i + 1, DueDate: start.AddMonths(i + 1), Due: Parts{Interest: interest, Principal: part}}
	}
	return out
}

// Pay takes money for one installment: first the late fee, then the interest,
// then the principal. It returns what the money was used for and what is left.
func (i *Installment) Pay(amount int64) (used Parts, rest int64) {
	take := func(due int64, paid, use *int64) {
		n := min(amount, due-*paid)
		*paid += n
		*use = n
		amount -= n
	}
	take(i.Due.LateFee, &i.Paid.LateFee, &used.LateFee)
	take(i.Due.Interest, &i.Paid.Interest, &used.Interest)
	take(i.Due.Principal, &i.Paid.Principal, &used.Principal)
	return used, amount
}
