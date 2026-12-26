// Package decimal has numbers with four digits after the point, for rates and percents.
package decimal

import (
	"encoding/json"
	"fmt"
	"math/big"
	"regexp"
	"strconv"
	"strings"
)

// Decimal is a number with four digits after the point, for rates and percents.
// 11950.5 is stored as 119505000. In JSON it is a string: "11950.5000".
//
// DB: DECIMAL(18,4), or BIGINT with the raw value.
type Decimal int64

// Scale is the raw value of 1.
const Scale = 10_000

var decimal = regexp.MustCompile(`^[0-9]{1,12}(\.[0-9]{1,4})?$`)

func Parse(s string) (Decimal, error) {
	if !decimal.MatchString(s) {
		return 0, fmt.Errorf("%q must look like 11950.0000", s)
	}
	whole, frac, _ := strings.Cut(s, ".")
	n, err := strconv.ParseInt(whole+(frac + "0000")[:4], 10, 64)
	return Decimal(n), err
}

func (d Decimal) String() string { return fmt.Sprintf("%d.%04d", d/Scale, d%Scale) }

func (d Decimal) MarshalJSON() ([]byte, error) { return json.Marshal(d.String()) }

func (d *Decimal) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	v, err := Parse(s)
	*d = v
	return err
}

// Rat returns the exact value.
func (d Decimal) Rat() *big.Rat { return big.NewRat(int64(d), Scale) }

// Round returns the nearest integer, and the larger one for a half.
func Round(r *big.Rat) (int64, bool) {
	n := new(big.Int).Mul(r.Num(), big.NewInt(2))
	n.Add(n, r.Denom())
	n.Div(n, new(big.Int).Mul(r.Denom(), big.NewInt(2)))
	return n.Int64(), n.IsInt64()
}
