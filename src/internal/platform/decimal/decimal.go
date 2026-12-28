package decimal

import (
	"encoding/json"
	"fmt"
	"math/big"
	"regexp"
	"strconv"
	"strings"
)

type Decimal int64

const Scale = 10_000

var decimal = regexp.MustCompile(`^[0-9]{1,12}(\.[0-9]{1,4})?$`)

// parse decimal
func Parse(s string) (Decimal, error) {
	if !decimal.MatchString(s) {
		return 0, fmt.Errorf("%q must look like 11950.0000", s)
	}
	whole, frac, _ := strings.Cut(s, ".")
	n, err := strconv.ParseInt(whole+(frac + "0000")[:4], 10, 64)
	return Decimal(n), err
}

// to text
func (d Decimal) String() string { return fmt.Sprintf("%d.%04d", d/Scale, d%Scale) }

// write json
func (d Decimal) MarshalJSON() ([]byte, error) { return json.Marshal(d.String()) }

// read json
func (d *Decimal) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	v, err := Parse(s)
	*d = v
	return err
}

// to fraction
func (d Decimal) Rat() *big.Rat { return big.NewRat(int64(d), Scale) }

// round number
func Round(r *big.Rat) (int64, bool) {
	n := new(big.Int).Mul(r.Num(), big.NewInt(2))
	n.Add(n, r.Denom())
	n.Div(n, new(big.Int).Mul(r.Denom(), big.NewInt(2)))
	return n.Int64(), n.IsInt64()
}
