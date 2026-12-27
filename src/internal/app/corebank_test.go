package app_test

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// approved creates a customer that the bank has already approved.
func (b *bank) approved(email string) *client {
	b.t.Helper()
	c, customer, application := b.apply(person(email))
	b.ready(customer, application, "low", "clear")
	b.staff(authn.Compliance, "Compliance Officer").want(201, "POST", "/staff/registration-applications/"+application+"/compliance-check", obj{"type": "kyc", "result": "approved"})
	return c
}

func (c *client) account(currency string) string {
	c.b.t.Helper()
	return c.want(201, "POST", "/me/accounts", obj{"currency_code": currency, "type": "checking"}).str("account_no")
}

// key returns a new idempotency header.
func (b *bank) key() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.keys++
	return []string{"Idempotency-Key", fmt.Sprintf("00000000-0000-4000-8000-%012d", b.keys)}
}

// deposit puts cash on an account.
func (b *bank) deposit(no string, amount int64) {
	b.t.Helper()
	b.staff(authn.CoreBanking, "Account Operations Specialist").want(201, "POST", "/staff/accounts/"+no+"/deposits", obj{"amount": amount}, b.key()...)
}

// balance checks the three balances of an account.
func (c *client) balance(no string, current, hold int64) {
	c.b.t.Helper()
	a := c.want(200, "GET", "/me/accounts/"+no, nil)
	eq(c.b.t, "current", a.num("current_balance"), current)
	eq(c.b.t, "hold", a.num("hold_balance"), hold)
	eq(c.b.t, "available", a.num("available_balance"), current-hold)
}

// audit checks the main rule of the ledger. Debits equal credits in every
// transaction and currency, and each balance is the sum of its entries.
func (b *bank) audit() {
	b.t.Helper()
	ctx := context.Background()
	list, _, err := b.storage.Ledger.Transactions(ctx, corebankAll, store.Page{})
	if err != nil {
		b.t.Fatal(err)
	}
	sums, holds := map[string]int64{}, map[string]int64{}
	for _, tx := range list {
		entries, _ := b.storage.Ledger.Entries(ctx, tx.ID)
		if (tx.Status == "completed") != (len(entries) >= 2) {
			b.t.Errorf("transaction %d is %s and has %d entries", tx.ID, tx.Status, len(entries))
		}
		if tx.Status == "held" {
			holds[tx.AccountNo] += tx.Amount
		}
		byCurrency := map[string]int64{}
		for _, e := range entries {
			a, err := b.storage.Ledger.Account(ctx, e.AccountNo)
			if err != nil {
				b.t.Fatal(err)
			}
			n := e.Amount
			if e.Side == "debit" {
				n = -n
			}
			byCurrency[a.Currency] += n
			sums[a.No] += n
		}
		for cur, n := range byCurrency {
			eq(b.t, fmt.Sprintf("debits and credits of transaction %d in %s", tx.ID, cur), n, 0)
		}
	}
	for no, n := range sums {
		a, _ := b.storage.Ledger.Account(ctx, no)
		eq(b.t, "balance of "+no, a.Current, n)
		eq(b.t, "hold of "+no, a.Hold, holds[no])
		if a.CustomerID != 0 && a.Available() < 0 {
			b.t.Errorf("account %s is negative", no)
		}
	}
}

func TestAccounts(t *testing.T) {
	b := newBank(t)
	b.register(person("new@b.uz")).refuse(403, "customer_not_active", "POST", "/me/accounts", obj{"currency_code": "USD", "type": "checking"})
	c := b.approved("a@b.uz")
	eq(t, "currencies", c.want(200, "GET", "/currencies", nil).len(""), 4)
	c.want(422, "POST", "/me/accounts", obj{"currency_code": "GBP", "type": "checking"})
	c.want(422, "POST", "/me/accounts", obj{"currency_code": "USD", "type": "internal"})
	usd, uzs := c.account("USD"), c.account("UZS")
	if usd == uzs || len(usd) != 20 {
		t.Errorf("account numbers: %s, %s", usd, uzs)
	}
	c.balance(usd, 0, 0)
	eq(t, "accounts", c.want(200, "GET", "/me/accounts", nil).len(""), 2)

	other := b.approved("b@b.uz")
	other.want(404, "GET", "/me/accounts/"+usd, nil)
	other.want(404, "GET", "/me/accounts/"+usd+"/transactions", nil)
}

func TestDepositIsDoubleEntryAndRunsOnce(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	no := c.account("USD")
	teller := b.staff(authn.CoreBanking, "Account Operations Specialist")
	path, body := "/staff/accounts/"+no+"/deposits", obj{"amount": 50_000, "description": "Salary"}

	teller.refuse(400, "bad_request", "POST", path, body)
	k := b.key()
	first := teller.want(201, "POST", path, body, k...)
	again := teller.want(201, "POST", path, body, k...)
	eq(t, "the same answer", string(again.Body), string(first.Body))
	teller.refuse(409, "idempotency_key_reused", "POST", path, obj{"amount": 1}, k...)
	c.balance(no, 50_000, 0)
	eq(t, "entries", first.len("ledger_entries"), 2)
	eq(t, "cash is debited", first.str("ledger_entries.0.side"), "debit")
	eq(t, "customer is credited", first.str("ledger_entries.1.account_no"), no)

	teller.want(422, "POST", path, obj{"amount": 0}, b.key()...)
	teller.want(422, "POST", path, obj{"amount": -5}, b.key()...)
	teller.want(404, "POST", "/staff/accounts/1/deposits", body, b.key()...)
	teller.want(404, "POST", "/staff/accounts/"+first.str("ledger_entries.0.account_no")+"/deposits", body, b.key()...) // not into the bank's own account
	c.refuse(403, "forbidden", "POST", path, body, b.key()...)

	h := c.want(200, "GET", "/me/accounts/"+no+"/transactions", nil)
	eq(t, "history", h.num("total"), 1)
	eq(t, "direction", h.str("items.0.direction"), "in")
	eq(t, "description", h.str("items.0.description"), "Salary")
	b.audit()
}

func TestHistoryFilters(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	no := c.account("USD")
	for range 3 {
		b.deposit(no, 100)
		b.sleep(24 * time.Hour) // 26, 27 and 28 December
	}
	c = b.client()
	c.want(200, "POST", "/auth/login", obj{"email": "a@b.uz", "password": testPassword})
	path := "/me/accounts/" + no + "/transactions"
	for q, want := range map[string]int64{"": 3, "?from=2026-12-27": 2, "?to=2026-12-27": 2, "?from=2026-12-27&to=2026-12-27": 1, "?type=deposit&limit=1": 3, "?type=inner": 0} {
		eq(t, "total for "+q, c.want(200, "GET", path+q, nil).num("total"), want)
	}
	eq(t, "page", c.want(200, "GET", path+"?limit=2&offset=2", nil).len("items"), 1)
	c.want(422, "GET", path+"?from=yesterday", nil)
}

func TestAccountStatus(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	no := c.account("USD")
	b.deposit(no, 100)
	s := b.staff(authn.CoreBanking, "Core Banking Manager")
	path := "/staff/accounts/" + no + "/status"
	s.refuse(409, "balance_not_zero", "PUT", path, obj{"status": "closed"})
	eq(t, "status", s.want(200, "PUT", path, obj{"status": "frozen"}).str("status"), "frozen")
	s.refuse(409, "account_not_active", "POST", "/staff/accounts/"+no+"/deposits", obj{"amount": 5}, b.key()...)
	s.want(422, "PUT", path, obj{"status": "lost"})
	eq(t, "frozen accounts", s.want(200, "GET", "/staff/accounts?status=frozen", nil).num("total"), 1)

	empty := c.account("EUR")
	path = "/staff/accounts/" + empty + "/status"
	s.want(200, "PUT", path, obj{"status": "closed"})
	s.refuse(409, "account_closed", "PUT", path, obj{"status": "active"})
	eq(t, "bank accounts are hidden", s.want(200, "GET", "/staff/accounts", nil).num("total"), 2)
	b.audit()
}

func TestSameKeyInParallelMovesMoneyOnce(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	no := c.account("USD")
	teller := b.staff(authn.CoreBanking, "Account Operations Specialist")
	k := b.key()
	var wg sync.WaitGroup
	for range 20 {
		s := &client{b: b, cookies: teller.cookies}
		wg.Go(func() { s.want(201, "POST", "/staff/accounts/"+no+"/deposits", obj{"amount": 700}, k...) })
	}
	wg.Wait()
	c.balance(no, 700, 0)
	b.audit()
}
