package app_test

import (
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

func TestLargeTransferWaitsForAnalyst(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("USD"), d.account("USD")
	b.deposit(from, 10_000_000)
	analyst := b.staff(authn.Monitoring, "Transaction Monitoring Analyst")

	eq(t, "at the limit", c.want(201, "POST", "/me/payments", inner(from, to, 1_000_000), b.key()...).str("status"), "completed")
	eq(t, "no alert", analyst.want(200, "GET", "/staff/fraud-alerts", nil).num("total"), 0)
	eq(t, "one unit above is only a note", c.want(201, "POST", "/me/payments", inner(from, to, 1_000_001), b.key()...).str("status"), "completed")
	eq(t, "level", analyst.want(200, "GET", "/staff/fraud-alerts", nil).str("items.0.alert_level"), "low")

	p := c.want(201, "POST", "/me/payments", inner(from, to, 2_000_000), b.key()...)
	eq(t, "status", p.str("status"), "held")
	c.balance(from, 7_999_999, 2_000_000)
	d.balance(to, 2_000_001, 0)
	h := c.want(200, "GET", "/me/accounts/"+from+"/transactions?type=inner", nil)
	eq(t, "customer sees the held payment", h.str("items.0.status")+h.str("items.0.direction"), "heldout")
	eq(t, "receiver does not", d.want(200, "GET", "/me/accounts/"+to+"/transactions", nil).num("total"), 2)
	b.audit()

	a := analyst.want(200, "GET", "/staff/fraud-alerts?alert_level=medium&has_case=false", nil)
	eq(t, "alert is about the payment", a.str("items.0.transaction_id"), p.str("transaction_id"))
	open := obj{"alert_ids": []string{a.str("items.0.alert_id")}}
	analyst.want(422, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{"x"}})
	analyst.want(404, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{"999"}})
	id := analyst.want(201, "POST", "/staff/investigation-cases", open).str("case_id")
	analyst.refuse(409, "alert_has_case", "POST", "/staff/investigation-cases", open)
	eq(t, "failed attempts leave no cases", analyst.want(200, "GET", "/staff/investigation-cases?status=open", nil).num("total"), 1)

	path := "/staff/investigation-cases/" + id
	analyst.want(422, "POST", path+"/decision", obj{"decision": "think"})
	eq(t, "status", analyst.want(200, "POST", path+"/decision", obj{"decision": "release"}).str("status"), "closed")
	analyst.refuse(409, "case_closed", "POST", path+"/decision", obj{"decision": "block"})
	eq(t, "decision", analyst.want(200, "GET", path, nil).str("decision"), "release")
	eq(t, "payment", c.want(200, "GET", "/me/payments/"+p.str("payment_id"), nil).str("status"), "completed")
	c.balance(from, 5_999_999, 0)
	d.balance(to, 4_000_001, 0)
	b.audit()
}

func TestBlockReturnsMoney(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	from := c.account("USD")
	b.deposit(from, 5_000_000)
	p := c.want(201, "POST", "/me/payments", obj{"from_account_no": from, "type": "outer", "to_account_no": "DE8937040044", "bank_name": "Bank", "amount": 5_000_000}, b.key()...)
	eq(t, "status", p.str("status"), "held")
	c.refuse(409, "insufficient_funds", "POST", "/me/payments", with(inner(from, from, 1), "type", "outer", "to_account_no", "DE8937040044", "bank_name", "Bank"), b.key()...)
	analyst := b.staff(authn.Monitoring, "Fraud Risk Investigator")
	a := analyst.want(200, "GET", "/staff/fraud-alerts", nil)
	eq(t, "level", a.str("items.0.alert_level"), "high")
	id := analyst.want(201, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{a.str("items.0.alert_id")}}).str("case_id")
	analyst.want(200, "POST", "/staff/investigation-cases/"+id+"/decision", obj{"decision": "block"})
	eq(t, "payment", c.want(200, "GET", "/me/payments/"+p.str("payment_id"), nil).str("status"), "cancelled")
	c.balance(from, 5_000_000, 0)
	b.audit()
}

func TestTooManyTransfersInTenMinutes(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("USD"), d.account("USD")
	b.deposit(from, 100_000)
	send := func() answer { return c.want(201, "POST", "/me/payments", inner(from, to, 100), b.key()...) }
	for range 5 {
		eq(t, "status", send().str("status"), "completed")
	}
	sixth := send()
	eq(t, "sixth", sixth.str("status"), "held")
	id := sixth.str("payment_id")
	eq(t, "cancel", c.want(200, "POST", "/me/payments/"+id+"/cancel", nil).str("status"), "cancelled")
	eq(t, "cancel again", c.want(200, "POST", "/me/payments/"+id+"/cancel", nil).str("status"), "cancelled")
	b.sleep(10*time.Minute + time.Second)
	eq(t, "after ten minutes", send().str("status"), "completed")

	// a case about a cancelled payment can still be closed, and nothing moves
	analyst := b.staff(authn.Monitoring, "Transaction Monitoring Analyst")
	alert := analyst.want(200, "GET", "/staff/fraud-alerts", nil).str("items.0.alert_id")
	id = analyst.want(201, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{alert}}).str("case_id")
	analyst.want(200, "POST", "/staff/investigation-cases/"+id+"/decision", obj{"decision": "release"})
	c.balance(from, 100_000-600, 0)
	b.audit()
}

func TestAlertsOfOneOperationShareOneCase(t *testing.T) {
	b := newBank(t)
	analyst := b.staff(authn.Monitoring, "Fraud Monitoring Manager")
	eq(t, "rules", analyst.want(200, "GET", "/staff/monitoring-rules", nil).len(""), 2)
	analyst.want(422, "POST", "/staff/monitoring-rules", obj{"type": "amount", "max_value": 0})
	analyst.want(404, "PATCH", "/staff/monitoring-rules/99", obj{"max_value": 5})
	analyst.want(201, "POST", "/staff/monitoring-rules", obj{"type": "amount", "max_value": 100})
	analyst.want(200, "PATCH", "/staff/monitoring-rules/2", obj{"max_value": 1})
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	from, to := c.account("UZS"), d.account("UZS")
	b.deposit(from, 1_000_000_000)
	c.want(201, "POST", "/me/payments", inner(from, to, 1_000), b.key()...) // less than one cent
	p := c.want(201, "POST", "/me/payments", inner(from, to, 100_000_000), b.key()...)
	eq(t, "status", p.str("status"), "held")
	a := analyst.want(200, "GET", "/staff/fraud-alerts", nil)
	eq(t, "alerts", a.num("total"), 2)
	eq(t, "both rules are broken", a.str("items.0.alert_level")+a.str("items.1.alert_level"), "highhigh")
	x := analyst.want(201, "POST", "/staff/investigation-cases", obj{"alert_ids": []string{a.str("items.0.alert_id")}})
	eq(t, "alerts in the case", x.len("alerts"), 2)
	b.staff(authn.Payments, "Settlement Officer").refuse(403, "forbidden", "GET", "/staff/fraud-alerts", nil)
	b.audit()
}
