package app_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"
	"github.com/getkin/kin-openapi/routers/gorillamux"

	"github.com/Kemeron01/OmonBank/src/internal/app"
	"github.com/Kemeron01/OmonBank/src/internal/config"
	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/storage/memory"
	"github.com/Kemeron01/OmonBank/src/internal/storage/mysql/mysqltest"
)

// run tests
func TestMain(m *testing.M) {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelError})))
	code := m.Run()
	if f := flag.Lookup("test.run"); code == 0 && f.Value.String() == "" {
		code = checkCoverage()
	}
	os.Exit(code)
}

var later = map[string]bool{"POST /api/staff/nl2sql": true}

// check coverage
func checkCoverage() int {
	doc, err := openapi3.NewLoader().LoadFromFile("../../../api/openapi.yaml")
	if err != nil {
		panic(err)
	}
	code := 0
	for path, item := range doc.Paths.Map() {
		for method := range item.Operations() {
			op := method + " " + path
			if _, ok := covered.Load(op); !ok && !later[op] {
				fmt.Println("no test calls", op)
				code = 1
			}
		}
	}
	return code
}

var contract = sync.OnceValue(func() routers.Router {
	doc, err := openapi3.NewLoader().LoadFromFile("../../../api/openapi.yaml")
	if err != nil {
		panic(err)
	}
	r, err := gorillamux.NewRouter(doc)
	if err != nil {
		panic(err)
	}
	return r
})

type bank struct {
	t       *testing.T
	app     *app.App
	mu      sync.Mutex
	now     time.Time
	people  int
	keys    int
	storage app.Storage
	feed    *market
}

const testPassword = "long-enough-password"

// create bank
func newBank(t *testing.T) *bank {
	t.Helper()
	t.Parallel()
	b := &bank{t: t, now: time.Date(2026, 12, 26, 9, 0, 0, 0, time.UTC), feed: &market{usd: "12000", eur: "13800"}}
	b.storage = memory.New()
	if db := mysqltest.New(t); db != nil {
		b.storage = db.Storage()
	}
	a, err := app.New(config.Config{AdminEmail: "admin@omonbank.test", AdminPassword: testPassword, FastHash: true}, b.storage, app.Outside{Now: b.clock, Feed: b.feed})
	if err != nil {
		t.Fatal(err)
	}
	b.app = a
	return b
}

// current time
func (b *bank) clock() time.Time {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.now
}

// move time
func (b *bank) sleep(d time.Duration) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.now = b.now.Add(d)
}

type client struct {
	b       *bank
	cookies map[string]*http.Cookie
}

// new client
func (b *bank) client() *client { return &client{b: b, cookies: map[string]*http.Cookie{}} }

type obj = map[string]any

var corebankAll corebank.TransactionFilter

type answer struct {
	t      *testing.T
	Status int
	Header http.Header
	Body   []byte
}

// send request
func (c *client) send(method, path string, body any, header ...string) answer {
	c.b.t.Helper()
	var raw []byte
	if body != nil {
		raw, _ = json.Marshal(body)
	}
	req := httptest.NewRequest(method, "/api"+path, bytes.NewReader(raw))
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	for _, k := range c.cookies {
		req.AddCookie(k)
	}
	rec := httptest.NewRecorder()
	c.b.app.Handler.ServeHTTP(rec, req)
	res := rec.Result()
	for _, k := range res.Cookies() {
		if k.MaxAge < 0 {
			delete(c.cookies, k.Name)
		} else {
			c.cookies[k.Name] = k
		}
	}
	a := answer{t: c.b.t, Status: res.StatusCode, Header: res.Header, Body: rec.Body.Bytes()}
	c.check(req, raw, a)
	return a
}

// check answer
func (c *client) check(req *http.Request, raw []byte, a answer) {
	c.b.t.Helper()
	route, params, err := contract().FindRoute(req)
	if err != nil {
		c.b.t.Fatalf("%s %s is not in openapi.yaml: %v", req.Method, req.URL.Path, err)
	}
	opt := &openapi3filter.Options{IncludeResponseStatus: true, AuthenticationFunc: openapi3filter.NoopAuthenticationFunc}
	req.Body = io.NopCloser(bytes.NewReader(raw))
	in := &openapi3filter.RequestValidationInput{Request: req, PathParams: params, Route: route, Options: opt}
	if a.Status < 300 {
		if err := openapi3filter.ValidateRequest(context.Background(), in); err != nil {
			c.b.t.Errorf("%s %s: the server accepted a request that breaks the contract: %v", req.Method, req.URL.Path, err)
		}
	}
	out := &openapi3filter.ResponseValidationInput{RequestValidationInput: in, Status: a.Status, Header: a.Header, Options: opt}
	out.SetBodyBytes(a.Body)
	if err := openapi3filter.ValidateResponse(context.Background(), out); err != nil {
		c.b.t.Errorf("%s %s: answer breaks the contract: %v\n%s", req.Method, req.URL.Path, err, a.Body)
	}
	if a.Status < 300 {
		covered.Store(req.Method+" "+route.Path, true)
	}
}

var covered sync.Map

// expect status
func (c *client) want(status int, method, path string, body any, header ...string) answer {
	c.b.t.Helper()
	a := c.send(method, path, body, header...)
	if a.Status != status {
		c.b.t.Fatalf("%s %s: status %d, want %d: %s", method, path, a.Status, status, a.Body)
	}
	return a
}

// expect error
func (c *client) refuse(status int, code, method, path string, body any, header ...string) answer {
	c.b.t.Helper()
	a := c.want(status, method, path, body, header...)
	if got := a.str("code"); got != code {
		c.b.t.Fatalf("%s %s: code %q, want %q", method, path, got, code)
	}
	return a
}

// find value
func (a answer) at(path string) any {
	a.t.Helper()
	var v any
	d := json.NewDecoder(bytes.NewReader(a.Body))
	d.UseNumber()
	if err := d.Decode(&v); err != nil {
		a.t.Fatalf("answer is not JSON: %v: %s", err, a.Body)
	}
	if path == "" {
		return v
	}
	for _, k := range strings.Split(path, ".") {
		switch x := v.(type) {
		case obj:
			v = x[k]
		case []any:
			var i int
			if err := json.Unmarshal([]byte(k), &i); err != nil || i >= len(x) {
				a.t.Fatalf("no element %q of %q in %s", k, path, a.Body)
			}
			v = x[i]
		default:
			a.t.Fatalf("no %q in %s", path, a.Body)
		}
	}
	return v
}

// read text
func (a answer) str(path string) string {
	a.t.Helper()
	s, _ := a.at(path).(string)
	return s
}

// read number
func (a answer) num(path string) int64 {
	a.t.Helper()
	n, ok := a.at(path).(json.Number)
	if !ok {
		a.t.Fatalf("%q is not a number in %s", path, a.Body)
	}
	i, err := n.Int64()
	if err != nil {
		a.t.Fatal(err)
	}
	return i
}

// list length
func (a answer) len(path string) int {
	a.t.Helper()
	l, ok := a.at(path).([]any)
	if !ok {
		a.t.Fatalf("%q is not a list in %s", path, a.Body)
	}
	return len(l)
}

// compare values
func eq[T comparable](t *testing.T, what string, got, want T) {
	t.Helper()
	if got != want {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}
