package app_test

import (
	"sync"
	"testing"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

func inner(from, to string, amount int64) obj {
	return obj{"from_account_no": from, "type": "inner", "to_account_no": to, "amount": amount}
}

func TestInnerTransfer(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("USD"), d.account("USD")
	b.deposit(from, 50_000)

	k := b.key()
	body := with(inner(from, to, 5_000), "purpose", "Rent for January")
	p := c.want(201, "POST", "/me/payments", body, k...)
	eq(t, "status", p.str("status"), "completed")
	eq(t, "the same payment", c.want(201, "POST", "/me/payments", body, k...).str("payment_id"), p.str("payment_id"))
	c.balance(from, 45_000, 0)
	d.balance(to, 5_000, 0)
	h := d.want(200, "GET", "/me/accounts/"+to+"/transactions", nil)
	eq(t, "receiver sees", h.str("items.0.direction")+" "+h.str("items.0.description"), "in Rent for January")

	c.refuse(400, "bad_request", "POST", "/me/payments", body)
	c.refuse(409, "insufficient_funds", "POST", "/me/payments", inner(from, to, 45_001), b.key()...)
	c.want(422, "POST", "/me/payments", inner(from, from, 5), b.key()...)
	c.want(422, "POST", "/me/payments", inner(from, "123", 5), b.key()...)
	c.want(422, "POST", "/me/payments", inner(from, to, -5), b.key()...)
	c.want(404, "POST", "/me/payments", inner(to, from, 5), b.key()...) // somebody else's money
	c.balance(from, 45_000, 0)

	id := p.str("payment_id")
	eq(t, "purpose", c.want(200, "GET", "/me/payments/"+id, nil).str("purpose"), "Rent for January")
	d.want(404, "GET", "/me/payments/"+id, nil)
	c.refuse(409, "already_finished", "POST", "/me/payments/"+id+"/cancel", nil)
	eq(t, "failed payments leave nothing", c.want(200, "GET", "/me/payments", nil).num("total"), 1)
	eq(t, "nothing of the other customer", d.want(200, "GET", "/me/payments", nil).num("total"), 0)

	s := b.staff(authn.Payments, "Settlement Officer")
	eq(t, "staff list", s.want(200, "GET", "/staff/payments?status=completed", nil).num("total"), 1)
	tx := s.want(200, "GET", "/staff/transactions/"+p.str("transaction_id"), nil)
	eq(t, "sender is debited", tx.str("ledger_entries.0.account_no")+tx.str("ledger_entries.0.side"), from+"debit")
	eq(t, "receiver is credited", tx.str("ledger_entries.1.account_no")+tx.str("ledger_entries.1.side"), to+"credit")
	eq(t, "transactions of the receiver", s.want(200, "GET", "/staff/transactions?account_no="+to, nil).num("total"), 1)
	s.want(404, "GET", "/staff/transactions/999", nil)
	b.audit()
}

func TestOuterTransfer(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	from := c.account("USD")
	b.deposit(from, 10_000)
	body := obj{"from_account_no": from, "type": "outer", "to_account_no": "DE89370400440532013000", "bank_name": "Example Bank", "amount": 4_000}
	c.want(422, "POST", "/me/payments", with(body, "bank_name", nil), b.key()...)
	c.want(422, "POST", "/me/payments", with(body, "to_account_no", "x"), b.key()...)
	c.want(422, "POST", "/me/payments", with(inner(from, "20208000", 5), "bank_name", "X"), b.key()...)
	eq(t, "bank", c.want(201, "POST", "/me/payments", body, b.key()...).str("bank_name"), "Example Bank")
	c.balance(from, 6_000, 0)
	b.audit()
}

func TestTransferWithExchange(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	usd, uzs, eur := c.account("USD"), d.account("UZS"), d.account("EUR")
	b.deposit(usd, 100_000)

	quote := func(to string) answer {
		return c.want(200, "POST", "/me/payments/quote", obj{"from_account_no": usd, "to_account_no": to, "amount": 10_000})
	}
	q := quote(uzs)
	eq(t, "100 USD in UZS at the buy rate 11940", q.num("receiver_amount"), 119_400_000)
	eq(t, "rate", q.str("rate"), "11940.0000")
	p := c.want(201, "POST", "/me/payments", inner(usd, uzs, 10_000), b.key()...)
	d.balance(uzs, 119_400_000, 0)
	h := d.want(200, "GET", "/me/accounts/"+uzs+"/transactions", nil)
	eq(t, "receiver sees own currency", h.str("items.0.currency_code"), "UZS")
	eq(t, "receiver sees own amount", h.num("items.0.amount"), 119_400_000)
	eq(t, "four entries", b.staff(authn.CoreBanking, "Ledger Accountant").want(200, "GET", "/staff/transactions/"+p.str("transaction_id"), nil).len("ledger_entries"), 4)

	// USD -> EUR: 10000 * 11940 / 13869 = 8609.13
	eq(t, "100 USD in EUR", quote(eur).num("receiver_amount"), 8_609)
	c.want(201, "POST", "/me/payments", inner(usd, eur, 10_000), b.key()...)
	d.balance(eur, 8_609, 0)

	// 1 tiyin is less than a cent
	b.deposit(uzs, 1)
	d.want(422, "POST", "/me/payments", inner(uzs, usd, 1), b.key()...)
	b.audit()
}

func TestFrozenAccounts(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("USD"), d.account("USD")
	b.deposit(from, 1_000)
	s := b.staff(authn.CoreBanking, "Core Banking Manager")
	s.want(200, "PUT", "/staff/accounts/"+to+"/status", obj{"status": "frozen"})
	c.refuse(409, "receiver_not_active", "POST", "/me/payments", inner(from, to, 5), b.key()...)
	s.want(200, "PUT", "/staff/accounts/"+to+"/status", obj{"status": "active"})
	s.want(200, "PUT", "/staff/accounts/"+from+"/status", obj{"status": "frozen"})
	c.refuse(409, "account_not_active", "POST", "/me/payments", inner(from, to, 5), b.key()...)
	b.audit()
}

// R1 of Phase 2: a payment can never spend more than the available balance.
func TestR1ParallelPaymentsCannotSpendTheSameMoney(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("USD"), d.account("USD")
	b.deposit(from, 10_000)
	var wg sync.WaitGroup
	results := make(chan answer, 20)
	for range 20 {
		k, s := b.key(), &client{b: b, cookies: c.cookies}
		wg.Go(func() { results <- s.send("POST", "/me/payments", inner(from, to, 8_000), k...) })
	}
	wg.Wait()
	close(results)
	paid := 0
	for a := range results {
		if a.Status == 201 {
			paid++
		} else {
			eq(t, "code", a.str("code"), "insufficient_funds")
		}
	}
	eq(t, "payments", paid, 1)
	c.balance(from, 2_000, 0)
	d.balance(to, 8_000, 0)
	b.audit()
}

func TestTransfersInBothDirectionsAtOnce(t *testing.T) {
	b := newBank(t)
	b.admin().want(200, "PATCH", "/staff/monitoring-rules/2", obj{"max_value": 1000})
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	x, y := c.account("USD"), d.account("USD")
	b.deposit(x, 10_000)
	b.deposit(y, 10_000)
	var wg sync.WaitGroup
	for range 25 {
		k1, k2 := b.key(), b.key()
		s1, s2 := &client{b: b, cookies: c.cookies}, &client{b: b, cookies: d.cookies}
		wg.Go(func() { s1.send("POST", "/me/payments", inner(x, y, 100), k1...) })
		wg.Go(func() { s2.send("POST", "/me/payments", inner(y, x, 100), k2...) })
	}
	wg.Wait()
	c.balance(x, 10_000, 0)
	d.balance(y, 10_000, 0)
	b.audit()
}
