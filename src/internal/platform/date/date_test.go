package date

import (
	"encoding/json"
	"testing"
)

// test months
func TestAddMonthsUsesLastDayOfShortMonth(t *testing.T) {
	for _, c := range []struct {
		from string
		n    int
		want string
	}{{"2027-01-31", 1, "2027-02-28"}, {"2028-01-31", 1, "2028-02-29"}, {"2026-12-26", 1, "2027-01-26"}, {"2026-10-31", 6, "2027-04-30"}} {
		d, err := Parse(c.from)
		if err != nil {
			t.Fatal(err)
		}
		if got := d.AddMonths(c.n).String(); got != c.want {
			t.Errorf("%s + %d months = %s, want %s", c.from, c.n, got, c.want)
		}
	}
}

// test json
func TestJSON(t *testing.T) {
	var d Date
	if err := json.Unmarshal([]byte(`"2026-12-26"`), &d); err != nil {
		t.Fatal(err)
	}
	if b, _ := json.Marshal(d); string(b) != `"2026-12-26"` {
		t.Errorf("got %s", b)
	}
	if err := json.Unmarshal([]byte(`"26.12.2026"`), &d); err == nil {
		t.Error("a wrong format must be refused")
	}
}
