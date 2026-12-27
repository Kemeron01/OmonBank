package app_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/Kemeron01/OmonBank/src/internal/app"
	"github.com/Kemeron01/OmonBank/src/internal/config"
)

func TestHealthAndUnknownPath(t *testing.T) {
	b := newBank(t)
	for path, want := range map[string]int{"/healthz": 200, "/api/nothing": 404} {
		rec := httptest.NewRecorder()
		b.app.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		eq(t, path, rec.Code, want)
		eq(t, "content type", rec.Header().Get("Content-Type"), "application/json; charset=utf-8")
	}
}

// A restart must keep the data and must not create the first records again.
func TestRestartKeepsData(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	no := c.account("USD")
	b.deposit(no, 700)

	again, err := app.New(config.Config{AdminEmail: "admin@omonbank.test", AdminPassword: "another-password", FastHash: true}, b.storage, app.Outside{Now: b.clock, Feed: b.feed})
	if err != nil {
		t.Fatal(err)
	}
	b.app = again
	c.balance(no, 700, 0) // the old session still works too
	admin := b.admin()
	eq(t, "departments", admin.want(200, "GET", "/staff/departments", nil).len(""), 9)
	eq(t, "administrators", admin.want(200, "GET", "/staff/employees?department=admin", nil).num("total"), 1)
	eq(t, "currencies", admin.want(200, "GET", "/currencies", nil).len(""), 4)
	eq(t, "tariffs", admin.want(200, "GET", "/loan-tariffs", nil).len(""), 2)
	b.audit()
}

func TestSpecialCharacters(t *testing.T) {
	b := newBank(t)
	b.register(with(company("firm@b.uz"), "company_name", "100% \"Ўзбек\" O'_Bank\\ 😀", "owners", []string{"Али", "Али", "O'Neil"}))
	b.register(person("plain@b.uz"))
	s := b.admin()
	for search, want := range map[string]int64{"%25": 1, "_": 1, "%27": 1, "%5C": 1, "Karimov": 1, "nobody": 0} {
		eq(t, "found by "+search, s.want(200, "GET", "/staff/customers?search="+search, nil).num("total"), want)
	}
	eq(t, "name", s.want(200, "GET", "/staff/customers/1", nil).str("company_name"), "100% \"Ўзбек\" O'_Bank\\ 😀")
}
