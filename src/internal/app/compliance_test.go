package app_test

import (
	"testing"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
)

// apply registers a customer who sends an application. It returns both ids.
func (b *bank) apply(body obj) (c *client, customerID, applicationID string) {
	b.t.Helper()
	c = b.register(body)
	doc := passport("AB1234567")
	if body["type"] == "corporate" {
		doc["type"] = "company_certificate"
	}
	c.want(201, "POST", "/me/documents", doc)
	a := c.want(201, "POST", "/me/registration-applications", nil)
	return c, a.str("customer_id"), a.str("application_id")
}

func TestCustomerJourneyToActive(t *testing.T) {
	b := newBank(t)
	c, customer, application := b.apply(person("a@b.uz"))
	onboarder, officer := b.staff(authn.Onboarding, "Data Verification Officer"), b.staff(authn.Compliance, "Compliance Officer")
	path := "/staff/registration-applications/" + application
	approve := obj{"type": "kyc", "result": "approved"}

	eq(t, "queue", onboarder.want(200, "GET", "/staff/registration-applications?status=submitted", nil).num("total"), 1)
	officer.refuse(409, "verification_required", "POST", path+"/compliance-check", approve)
	officer.refuse(403, "forbidden", "POST", path+"/verifications", obj{"result": "passed"})
	onboarder.want(422, "POST", path+"/verifications", obj{"result": "maybe"})
	onboarder.want(201, "POST", path+"/verifications", obj{"result": "passed"})
	onboarder.want(201, "POST", path+"/verifications", obj{"result": "failed"})
	officer.refuse(409, "verification_required", "POST", path+"/compliance-check", approve) // the last result counts
	onboarder.want(201, "POST", path+"/verifications", obj{"result": "passed"})

	onboarder.refuse(403, "forbidden", "POST", path+"/compliance-check", approve)
	officer.want(422, "POST", path+"/compliance-check", obj{"type": "kyb", "result": "approved"})
	lists := officer.want(200, "GET", "/staff/watchlists", nil)
	eq(t, "lists", lists.len(""), 2)
	screen := "/staff/customers/" + customer + "/screenings"
	officer.want(201, "POST", screen, obj{"list_id": lists.str("0.list_id"), "result": "clear"})
	officer.refuse(409, "screening_required", "POST", path+"/compliance-check", approve)
	officer.want(422, "POST", screen, obj{"list_id": "99", "result": "clear"})
	officer.want(404, "POST", "/staff/customers/99/screenings", obj{"list_id": "1", "result": "clear"})
	officer.want(201, "POST", screen, obj{"list_id": lists.str("1.list_id"), "result": "clear"})
	officer.refuse(409, "risk_rating_required", "POST", path+"/compliance-check", approve)
	eq(t, "risk", officer.want(200, "PUT", "/staff/customers/"+customer+"/risk-rating", obj{"risk_rating": "low"}).str("risk_rating"), "low")

	officer.want(201, "POST", path+"/compliance-check", approve)
	eq(t, "status", c.want(200, "GET", "/auth/session", nil).str("customer_status"), "active")
	eq(t, "application", c.want(200, "GET", "/me/registration-applications", nil).str("0.status"), "approved")
	officer.refuse(409, "already_checked", "POST", path+"/compliance-check", obj{"type": "kyc", "result": "rejected"})
	onboarder.refuse(409, "application_closed", "POST", path+"/verifications", obj{"result": "passed"})
	c.refuse(409, "application_exists", "POST", "/me/registration-applications", nil)

	d := onboarder.want(200, "GET", path, nil)
	eq(t, "verifications", d.len("verifications"), 3)
	eq(t, "screenings", d.len("screenings"), 2)
	eq(t, "check", d.str("compliance_check.result"), "approved")
	eq(t, "document", d.str("documents.0.document_no"), "AB1234567")
}

// ready prepares an application for the decision with the given risk and screening.
func (b *bank) ready(customer, application, risk, result string) {
	b.t.Helper()
	b.staff(authn.Onboarding, "Data Verification Officer").want(201, "POST", "/staff/registration-applications/"+application+"/verifications", obj{"result": "passed"})
	officer := b.staff(authn.Compliance, "Compliance Officer")
	for _, list := range []string{"1", "2"} {
		officer.want(201, "POST", "/staff/customers/"+customer+"/screenings", obj{"list_id": list, "result": result})
	}
	officer.want(200, "PUT", "/staff/customers/"+customer+"/risk-rating", obj{"risk_rating": risk})
}

func TestHighRiskNeedsManager(t *testing.T) {
	b := newBank(t)
	c, customer, application := b.apply(company("firm@b.uz"))
	b.ready(customer, application, "high", "clear")
	path, approve := "/staff/registration-applications/"+application+"/compliance-check", obj{"type": "kyb", "result": "approved"}
	b.staff(authn.Compliance, "Compliance Officer").refuse(403, "manager_required", "POST", path, approve)
	b.admin().refuse(403, "manager_required", "POST", path, approve)
	b.staff(authn.Compliance, "Compliance Manager").want(201, "POST", path, approve)
	eq(t, "status", c.want(200, "GET", "/me/profile", nil).str("status"), "active")
}

func TestWatchlistMatchStopsCustomerAndNewTryNeedsNewScreening(t *testing.T) {
	b := newBank(t)
	c, customer, application := b.apply(person("a@b.uz"))
	b.ready(customer, application, "low", "match")
	manager := b.staff(authn.Compliance, "Compliance Manager")
	path := "/staff/registration-applications/" + application + "/compliance-check"
	manager.refuse(409, "watchlist_match", "POST", path, obj{"type": "kyc", "result": "approved"})
	manager.want(201, "POST", path, obj{"type": "kyc", "result": "rejected"})
	eq(t, "status", c.want(200, "GET", "/me/profile", nil).str("status"), "rejected")

	b.sleep(time.Hour)
	second := c.want(201, "POST", "/me/registration-applications", nil).str("application_id")
	eq(t, "status", c.want(200, "GET", "/me/profile", nil).str("status"), "pending")
	path = "/staff/registration-applications/" + second
	b.staff(authn.Onboarding, "Onboarding Specialist").want(201, "POST", path+"/verifications", obj{"result": "passed"})
	manager.refuse(409, "screening_required", "POST", path+"/compliance-check", obj{"type": "kyc", "result": "approved"})
}

func TestFindCustomers(t *testing.T) {
	b := newBank(t)
	b.register(person("a@b.uz"))
	b.register(company("firm@b.uz"))
	s := b.staff(authn.Loans, "Loan Officer")
	eq(t, "all", s.want(200, "GET", "/staff/customers", nil).num("total"), 2)
	a := s.want(200, "GET", "/staff/customers?search=omad&status=pending", nil)
	eq(t, "found", a.num("total"), 1)
	eq(t, "name", a.str("items.0.company_name"), "Omad LLC")
	eq(t, "nobody has a rating", s.want(200, "GET", "/staff/customers?risk_rating=high", nil).num("total"), 0)
	eq(t, "one", s.want(200, "GET", "/staff/customers/"+a.str("items.0.customer_id"), nil).str("type"), "corporate")
	s.want(404, "GET", "/staff/customers/77", nil)
	s.want(422, "GET", "/staff/customers?status=x", nil)
}
