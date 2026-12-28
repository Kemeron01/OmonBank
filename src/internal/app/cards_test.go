package app_test

import (
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

// request card
func askCard(account string) obj {
	return obj{"type": "new", "account_no": account, "card_type": "debit", "form": "virtual"}
}

// issue card
func (c *client) card(account string) string {
	c.b.t.Helper()
	id := c.issue(askCard(account))
	c.want(200, "POST", "/me/cards/"+id+"/status", obj{"action": "activate"})
	return id
}

// create card
func (c *client) issue(request obj) string {
	c.b.t.Helper()
	r := c.want(201, "POST", "/me/card-requests", request).str("request_id")
	return c.b.staff(authn.Cards, "Card Issuance Specialist").want(200, "POST", "/staff/card-requests/"+r+"/decision", obj{"decision": "approved"}).str("card_id")
}

// card payment
func purchase(card string, amount int64) obj {
	return obj{"card_id": card, "amount": amount, "shop": "Korzinka", "is_online": false}
}

// test card
func TestCardLife(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	account := c.account("USD")
	c.want(422, "POST", "/me/card-requests", with(askCard(account), "form", "wooden"))
	c.want(422, "POST", "/me/card-requests", with(askCard(account), "type", "replacement"))
	d.want(404, "POST", "/me/card-requests", askCard(account))

	id := c.issue(askCard(account))
	path := "/me/cards/" + id
	card := c.want(200, "GET", path, nil)
	eq(t, "status", card.str("status"), "inactive")
	eq(t, "expiry", card.str("expiry_date"), "2029-12-26")
	if n := card.str("masked_number"); len(n) != 19 || n[:15] != "**** **** **** " {
		t.Errorf("number %q", n)
	}
	d.want(404, "GET", path, nil)
	d.want(404, "POST", path+"/status", obj{"action": "activate"})

	do := func(action string) string {
		b.sleep(time.Second)
		return c.want(200, "POST", path+"/status", obj{"action": action}).str("status")
	}
	c.refuse(409, "invalid_card_status", "POST", path+"/status", obj{"action": "freeze"})
	eq(t, "activate", do("activate"), "active")
	eq(t, "freeze", do("freeze"), "frozen")
	eq(t, "unfreeze", do("unfreeze"), "active")

	staff := b.staff(authn.Monitoring, "Fraud Risk Investigator")
	staff.want(200, "POST", "/staff/cards/"+id+"/status", obj{"action": "freeze", "reason": "Strange payments"})
	c.refuse(409, "frozen_by_bank", "POST", path+"/status", obj{"action": "unfreeze"})
	staff.want(200, "POST", "/staff/cards/"+id+"/status", obj{"action": "unfreeze"})

	c.want(422, "POST", path+"/status", obj{"action": "block"})
	eq(t, "block", c.want(200, "POST", path+"/status", obj{"action": "block", "reason": "Lost"}).str("status"), "blocked")
	c.refuse(409, "invalid_card_status", "POST", path+"/status", obj{"action": "unfreeze"})
	b.staff(authn.Cards, "Card Lifecycle Administrator").refuse(409, "invalid_card_status", "POST", "/staff/cards/"+id+"/status", obj{"action": "activate"})
	h := c.want(200, "GET", path+"/status-history", nil)
	eq(t, "history", h.len(""), 7)
	eq(t, "last reason", h.str("6.reason"), "Lost")
	eq(t, "cards", c.want(200, "GET", "/me/cards", nil).len(""), 1)
}

// test replacement
func TestReplacementKeepsOldCardUntilActivation(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	account := c.account("USD")
	b.deposit(account, 10_000)
	old := c.card(account)
	request := with(askCard(account), "type", "replacement", "replaces_card_id", old)
	fresh := c.issue(request)
	b.admin().want(201, "POST", "/staff/simulator/card-payments", purchase(old, 100))
	b.admin().refuse(409, "card_not_active", "POST", "/staff/simulator/card-payments", purchase(fresh, 100))
	c.want(200, "POST", "/me/cards/"+fresh+"/status", obj{"action": "activate"})
	eq(t, "old card", c.want(200, "GET", "/me/cards/"+old, nil).str("status"), "blocked")
	b.admin().want(201, "POST", "/staff/simulator/card-payments", purchase(fresh, 100))

	c.want(201, "POST", "/me/card-requests", with(request, "replaces_card_id", fresh))
	c.refuse(409, "request_exists", "POST", "/me/card-requests", with(request, "replaces_card_id", fresh))
	s := b.staff(authn.Cards, "Cards Operations Manager")
	q := s.want(200, "GET", "/staff/card-requests?status=pending", nil)
	eq(t, "queue", q.num("total"), 1)
	decision := "/staff/card-requests/" + q.str("items.0.request_id") + "/decision"
	eq(t, "rejected", s.want(200, "POST", decision, obj{"decision": "rejected"}).str("status"), "rejected")
	s.refuse(409, "already_decided", "POST", decision, obj{"decision": "approved"})
	eq(t, "requests", c.want(200, "GET", "/me/card-requests", nil).len(""), 3)
	eq(t, "staff view", s.want(200, "GET", "/staff/cards/"+fresh, nil).str("account_no"), account)
	b.audit()
}

// test limits
func TestCardPaymentsAndLimits(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	account := c.account("USD")
	b.deposit(account, 100_000)
	id := c.card(account)
	shop := b.admin()
	pay := "/staff/simulator/card-payments"
	limit := func(kind string, amount int64) {
		c.want(200, "PUT", "/me/cards/"+id+"/limits/"+kind, obj{"max_amount": amount})
	}

	limit("daily", 5_000)
	limit("online", 0)
	a := shop.want(201, "POST", pay, purchase(id, 3_000))
	eq(t, "status", a.str("status"), "completed")
	eq(t, "card", a.str("card_id"), id)
	shop.refuse(409, "limit_exceeded", "POST", pay, purchase(id, 2_001))
	shop.refuse(409, "limit_exceeded", "POST", pay, with(purchase(id, 1), "is_online", true))
	shop.want(201, "POST", pay, purchase(id, 2_000))
	b.sleep(15 * time.Hour)
	shop = b.admin()
	shop.want(201, "POST", pay, purchase(id, 5_000))
	limit = func(kind string, amount int64) {
		c = b.client()
		c.want(200, "POST", "/auth/login", obj{"email": "a@b.uz", "password": testPassword})
		c.want(200, "PUT", "/me/cards/"+id+"/limits/"+kind, obj{"max_amount": amount})
	}
	limit("daily", 1_000_000)
	limit("monthly", 10_500)
	shop.refuse(409, "limit_exceeded", "POST", pay, purchase(id, 501))
	limit("monthly", 1_000_000)
	shop.refuse(409, "insufficient_funds", "POST", pay, purchase(id, 90_001))
	c.balance(account, 90_000, 0)
	c.want(422, "PUT", "/me/cards/"+id+"/limits/kitchen", obj{"max_amount": 1})
	c.want(422, "PUT", "/me/cards/"+id+"/limits/daily", obj{"max_amount": -1})
	shop.want(422, "POST", pay, purchase(id, 0))
	shop.want(404, "POST", pay, purchase("99", 5))
	b.staff(authn.Cards, "Card Support Agent").refuse(403, "forbidden", "POST", pay, purchase(id, 5))
	b.audit()
}

// test hold
func TestHeldCardPayment(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	account := c.account("USD")
	b.deposit(account, 10_000_000)
	id := c.card(account)
	shop, analyst := b.admin(), b.staff(authn.Monitoring, "Transaction Monitoring Analyst")
	decide := func(tx, decision string, want int) {
		t.Helper()
		alert := ""
		a := analyst.want(200, "GET", "/staff/fraud-alerts?has_case=false", nil)
		for i := range a.len("items") {
			if n := string(rune('0' + i)); a.str("items."+n+".transaction_id") == tx {
				alert = a.str("items." + n + ".alert_id")
			}
		}
		k := analyst.want(201, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{alert}}).str("case_id")
		analyst.want(want, "POST", "/staff/investigation-cases/"+k+"/decision", obj{"decision": decision})
	}
	first := shop.want(201, "POST", "/staff/simulator/card-payments", purchase(id, 2_000_000))
	eq(t, "status", first.str("status"), "held")
	eq(t, "no entries yet", first.len("ledger_entries"), 0)
	decide(first.str("transaction_id"), "release", 200)
	c.balance(account, 8_000_000, 0)
	second := shop.want(201, "POST", "/staff/simulator/card-payments", purchase(id, 2_000_000))
	c.want(200, "POST", "/me/cards/"+id+"/status", obj{"action": "block", "reason": "Stolen"})
	decide(second.str("transaction_id"), "release", 409)
	c.balance(account, 8_000_000, 2_000_000)
	b.audit()
}

// test expiry
func TestExpiredCard(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	id := c.card(c.account("USD"))
	b.sleep(3*366*24*time.Hour + time.Hour)
	b.admin().refuse(409, "card_not_active", "POST", "/staff/simulator/card-payments", purchase(id, 5))
	eq(t, "status", b.staff(authn.Cards, "Card Support Agent").want(200, "GET", "/staff/cards/"+id, nil).str("status"), "expired")
}
