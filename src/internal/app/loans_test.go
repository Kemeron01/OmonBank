package app_test

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

func (b *bank) login(email string) *client {
	b.t.Helper()
	c := b.client()
	c.want(200, "POST", "/auth/login", obj{"email": email, "password": testPassword})
	return c
}

// borrow gives a loan of the USD tariff: 12% a year for 12 months, late fee 5.00.
func (c *client) borrow(account string, amount int64) string {
	c.b.t.Helper()
	id := c.want(201, "POST", "/me/loan-applications", obj{"tariff_id": "2", "amount": amount, "account_no": account}).str("loan_application_id")
	return c.b.staff(authn.Loans, "Loan Officer").want(200, "POST", "/staff/loan-applications/"+id+"/decision", obj{"decision": "approved"}).str("loan_id")
}

func (b *bank) daily() {
	b.t.Helper()
	if err := b.app.Daily(context.Background()); err != nil {
		b.t.Fatal(err)
	}
}

func TestLoanApplication(t *testing.T) {
	b := newBank(t)
	c, d := b.approved("a@b.uz"), b.approved("b@b.uz")
	usd, uzs := c.account("USD"), c.account("UZS")
	eq(t, "tariffs", c.want(200, "GET", "/loan-tariffs", nil).len(""), 2)
	apply := obj{"tariff_id": "2", "amount": 120_000, "account_no": usd}
	c.want(422, "POST", "/me/loan-applications", with(apply, "amount", 1_000_001))
	c.want(422, "POST", "/me/loan-applications", with(apply, "amount", 9_999))
	c.want(422, "POST", "/me/loan-applications", with(apply, "account_no", uzs))
	c.want(422, "POST", "/me/loan-applications", with(apply, "tariff_id", "9"))
	d.want(404, "POST", "/me/loan-applications", apply)
	id := c.want(201, "POST", "/me/loan-applications", apply).str("loan_application_id")

	officer := b.staff(authn.Loans, "Loan Officer")
	eq(t, "queue", officer.want(200, "GET", "/staff/loan-applications?status=pending", nil).num("total"), 1)
	path := "/staff/loan-applications/" + id
	a := officer.want(200, "POST", path+"/decision", obj{"decision": "approved"})
	officer.refuse(409, "already_decided", "POST", path+"/decision", obj{"decision": "rejected"})
	eq(t, "status", officer.want(200, "GET", path, nil).str("status"), "approved")
	c.balance(usd, 120_000, 0)

	loan := c.want(200, "GET", "/me/loans/"+a.str("loan_id"), nil)
	eq(t, "installments", loan.len("installments"), 12)
	eq(t, "first date", loan.str("installments.0.due_date"), "2027-01-26")
	eq(t, "monthly payment at 1% a month", loan.num("installments.0.amount_due"), 10_662)
	var sum int64
	for _, k := range []string{"0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"} {
		sum += loan.num("installments." + k + ".amount_due")
	}
	eq(t, "debt", loan.num("remaining_debt"), sum)
	d.want(404, "GET", "/me/loans/"+a.str("loan_id"), nil)

	other := c.want(201, "POST", "/me/loan-applications", apply).str("loan_application_id")
	eq(t, "rejected", officer.want(200, "POST", "/staff/loan-applications/"+other+"/decision", obj{"decision": "rejected"}).at("loan_id"), nil)
	eq(t, "applications", c.want(200, "GET", "/me/loan-applications", nil).len(""), 2)
	eq(t, "loans", c.want(200, "GET", "/me/loans", nil).len(""), 1)
	b.audit()
}

func TestRepayWholeLoan(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	usd, eur := c.account("USD"), c.account("EUR")
	path := "/me/loans/" + c.borrow(usd, 120_000)
	b.deposit(usd, 50_000)
	debt := c.want(200, "GET", path, nil).num("remaining_debt")
	pay := func(amount int64) obj { return obj{"from_account_no": usd, "amount": amount} }

	c.refuse(400, "bad_request", "POST", path+"/payments", pay(5))
	c.want(422, "POST", path+"/payments", pay(debt+1), b.key()...)
	c.want(422, "POST", path+"/payments", with(pay(5), "from_account_no", eur), b.key()...)
	k := b.key()
	r := c.want(201, "POST", path+"/payments", pay(1_000), k...)
	eq(t, "the same receipt", string(c.want(201, "POST", path+"/payments", pay(1_000), k...).Body), string(r.Body))
	eq(t, "interest goes first", r.num("interest_paid"), 1_000)
	eq(t, "status", c.want(200, "GET", path, nil).str("installments.0.status"), "partly_paid")

	r = c.want(201, "POST", path+"/payments", pay(9_662+100), b.key()...)
	eq(t, "interest", r.num("interest_paid"), 200+100-0)
	eq(t, "principal", r.num("principal_paid"), 9_462)
	l := c.want(200, "GET", path, nil)
	eq(t, "first", l.str("installments.0.status"), "paid")
	eq(t, "second", l.num("installments.1.amount_paid"), 100)
	left := l.num("remaining_debt")
	eq(t, "debt", left, debt-10_762)
	eq(t, "nothing left", c.want(201, "POST", path+"/payments", pay(left), b.key()...).num("remaining_debt"), 0)
	eq(t, "loan", c.want(200, "GET", path, nil).str("status"), "closed")
	c.refuse(409, "loan_closed", "POST", path+"/payments", pay(5), b.key()...)
	c.balance(usd, 170_000-debt, 0)
	eq(t, "history", c.want(200, "GET", "/me/accounts/"+usd+"/transactions?type=loan_payback", nil).num("total"), 3)
	b.audit()
}

func TestOverdueLoan(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	usd := c.account("USD")
	id := c.borrow(usd, 120_000)
	path := "/me/loans/" + id

	b.sleep((31 + 5) * 24 * time.Hour) // 31 January, the last day of grace
	b.daily()
	c = b.login("a@b.uz")
	l := c.want(200, "GET", path, nil)
	eq(t, "in the grace period", l.str("status")+l.str("installments.0.status"), "activeoverdue")
	eq(t, "no fee yet", l.num("installments.0.amount_due"), 10_662)

	b.sleep(24 * time.Hour)
	b.daily()
	b.daily() // the second run must change nothing
	c = b.login("a@b.uz")
	l = c.want(200, "GET", path, nil)
	eq(t, "status", l.str("status"), "overdue")
	eq(t, "late fee once", l.num("installments.0.amount_due"), 11_162)

	officer := b.staff(authn.Loans, "Loan Officer")
	q := officer.want(200, "GET", "/staff/delinquency-cases", nil)
	eq(t, "cases", q.num("total"), 1)
	eq(t, "days", q.num("items.0.days_overdue"), 6)
	stage := "/staff/delinquency-cases/" + q.str("items.0.delinquency_id")
	officer.want(422, "PATCH", stage, obj{"stage": "prison"})
	eq(t, "stage", officer.want(200, "PATCH", stage, obj{"stage": "collections"}).str("stage"), "collections")
	eq(t, "overdue loans", officer.want(200, "GET", "/staff/loans?status=overdue", nil).num("total"), 1)
	eq(t, "staff view", officer.want(200, "GET", "/staff/loans/"+id, nil).str("status"), "overdue")

	app := c.want(201, "POST", "/me/loan-applications", obj{"tariff_id": "2", "amount": 20_000, "account_no": usd}).str("loan_application_id")
	officer.refuse(409, "customer_has_overdue_loan", "POST", "/staff/loan-applications/"+app+"/decision", obj{"decision": "approved"})

	r := c.want(201, "POST", path+"/payments", obj{"from_account_no": usd, "amount": 11_162}, b.key()...)
	eq(t, "fee", r.num("late_fee_paid"), 500)
	eq(t, "loan is fine again", c.want(200, "GET", path, nil).str("status"), "active")
	eq(t, "case is closed", officer.want(200, "GET", "/staff/delinquency-cases", nil).num("total"), 0)
	officer.want(404, "PATCH", stage, obj{"stage": "call"})
	b.audit()
}

func TestRepaymentChargesFeeEvenBeforeDailyCheck(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	usd := c.account("USD")
	path := "/me/loans/" + c.borrow(usd, 120_000)
	b.sleep(40 * 24 * time.Hour)
	c = b.login("a@b.uz")
	eq(t, "fee", c.want(201, "POST", path+"/payments", obj{"from_account_no": usd, "amount": 600}, b.key()...).num("late_fee_paid"), 500)
	eq(t, "status", c.want(200, "GET", path, nil).str("status"), "overdue")
	b.audit()
}

func TestParallelRepaymentsNeverPayTooMuch(t *testing.T) {
	b := newBank(t)
	c := b.approved("a@b.uz")
	usd := c.account("USD")
	path := "/me/loans/" + c.borrow(usd, 120_000)
	b.deposit(usd, 500_000)
	debt := c.want(200, "GET", path, nil).num("remaining_debt")
	var wg sync.WaitGroup
	for range 10 {
		k, s := b.key(), &client{b: b, cookies: c.cookies}
		wg.Go(func() { s.send("POST", path+"/payments", obj{"from_account_no": usd, "amount": debt}, k...) })
	}
	wg.Wait()
	c.balance(usd, 620_000-debt, 0)
	b.audit()
}

func TestTariffs(t *testing.T) {
	b := newBank(t)
	officer := b.staff(authn.Loans, "Loan Officer")
	tariff := obj{"interest_rate": "18.5", "max_amount": 5_000_000, "currency_code": "EUR", "term": 24, "late_fee": 1_000}
	eq(t, "rate", officer.want(201, "POST", "/staff/loan-tariffs", tariff).str("interest_rate"), "18.5000")
	officer.want(422, "POST", "/staff/loan-tariffs", with(tariff, "term", 0))
	officer.want(422, "POST", "/staff/loan-tariffs", with(tariff, "currency_code", "GBP"))
	officer.want(422, "POST", "/staff/loan-tariffs", with(tariff, "interest_rate", "101"))
	b.staff(authn.Cards, "Card Support Agent").refuse(403, "forbidden", "POST", "/staff/loan-tariffs", tariff)
}
