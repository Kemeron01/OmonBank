package date

import (
	"fmt"
	"strings"
	"time"
)

type Date struct{ t time.Time }

// take date
func Of(t time.Time) Date {
	y, m, d := t.UTC().Date()
	return New(y, m, d)
}

// create date
func New(y int, m time.Month, d int) Date {
	return Date{time.Date(y, m, d, 0, 0, 0, 0, time.UTC)}
}

// parse date
func Parse(s string) (Date, error) {
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return Date{}, fmt.Errorf("date %q must look like 2026-12-26", s)
	}
	return Date{t}, nil
}

// to time
func (d Date) Time() time.Time { return d.t }

// empty date
func (d Date) IsZero() bool { return d.t.IsZero() }

// is before
func (d Date) Before(o Date) bool { return d.t.Before(o.t) }

// is after
func (d Date) After(o Date) bool { return d.t.After(o.t) }

// add days
func (d Date) AddDays(n int) Date { return Date{d.t.AddDate(0, 0, n)} }

// count days
func (d Date) DaysSince(o Date) int { return int(d.t.Sub(o.t).Hours() / 24) }

// to text
func (d Date) String() string { return d.t.Format(time.DateOnly) }

// add months
func (d Date) AddMonths(n int) Date {
	y, m, day := d.t.Date()
	first := time.Date(y, m+time.Month(n), 1, 0, 0, 0, 0, time.UTC)
	last := first.AddDate(0, 1, -1).Day()
	return New(first.Year(), first.Month(), min(day, last))
}

// write json
func (d Date) MarshalJSON() ([]byte, error) { return []byte(`"` + d.String() + `"`), nil }

// read json
func (d *Date) UnmarshalJSON(b []byte) error {
	s := string(b)
	if s == "null" {
		return nil
	}
	v, err := Parse(strings.Trim(s, `"`))
	if err != nil {
		return err
	}
	*d = v
	return nil
}
