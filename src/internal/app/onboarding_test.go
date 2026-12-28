package app_test

import (
	"sync"
	"testing"
	"time"
)

// test passport
func passport(no string) obj {
	return obj{"document_no": no, "type": "passport", "expiry_date": "2031-05-01"}
}

// register customer
func (b *bank) register(body obj) *client {
	b.t.Helper()
	c := b.client()
	c.want(201, "POST", "/auth/register", body)
	return c
}

// test profile
func TestProfile(t *testing.T) {
	b := newBank(t)
	b.register(person("taken@b.uz"))
	c := b.register(person("a@b.uz"))
	a := c.want(200, "GET", "/me/profile", nil)
	eq(t, "name", a.str("first_name"), "Aziz")
	if m := a.at("").(obj); m["risk_rating"] != nil || m["owners"] != nil {
		t.Errorf("a customer must not see internal or corporate fields: %s", a.Body)
	}
	c.want(422, "PATCH", "/me/profile", obj{"phones": []string{}})
	c.refuse(409, "email_taken", "PATCH", "/me/profile", obj{"email": "TAKEN@b.uz"})
	c.refuse(400, "bad_request", "PATCH", "/me/profile", obj{"status": "active"})
	a = c.want(200, "PATCH", "/me/profile", obj{"email": "new@b.uz", "phones": []string{"+998907654321"}})
	eq(t, "phone", a.str("phones.0"), "+998907654321")
	eq(t, "address stays", a.str("address.city"), "Tashkent")
	b.client().want(200, "POST", "/auth/login", obj{"email": "new@b.uz", "password": testPassword})
	b.admin().refuse(403, "forbidden", "GET", "/me/profile", nil)
}

// test documents
func TestDocumentsAndApplication(t *testing.T) {
	b := newBank(t)
	c := b.register(person("a@b.uz"))
	eq(t, "documents", c.want(200, "GET", "/me/documents", nil).len(""), 0)
	c.refuse(409, "documents_required", "POST", "/me/registration-applications", nil)

	c.want(422, "POST", "/me/documents", with(passport("AB1"), "document_no", "?"))
	c.want(422, "POST", "/me/documents", with(passport("AB1234567"), "type", "company_certificate"))
	c.want(422, "POST", "/me/documents", with(passport("AB1234567"), "expiry_date", "2026-12-26"))
	eq(t, "number", c.want(201, "POST", "/me/documents", passport(" ab1234567 ")).str("document_no"), "AB1234567")
	c.refuse(409, "document_exists", "POST", "/me/documents", passport("AB1234567"))
	b.register(person("other@b.uz")).want(201, "POST", "/me/documents", passport("AB1234567"))

	a := c.want(201, "POST", "/me/registration-applications", nil)
	eq(t, "status", a.str("status"), "submitted")
	eq(t, "channel", a.str("channel"), "web")
	c.refuse(409, "application_exists", "POST", "/me/registration-applications", nil)
	eq(t, "applications", c.want(200, "GET", "/me/registration-applications", nil).len(""), 1)

	firm := b.register(company("firm@b.uz"))
	firm.want(422, "POST", "/me/documents", passport("AB7654321"))
	firm.want(201, "POST", "/me/documents", obj{"document_no": "CERT-1", "type": "company_certificate", "expiry_date": "2030-01-01"})
	firm.want(201, "POST", "/me/registration-applications", nil)
}

// test document
func TestExpiredDocumentIsNotEnough(t *testing.T) {
	b := newBank(t)
	c := b.register(person("a@b.uz"))
	c.want(201, "POST", "/me/documents", with(passport("AB1234567"), "expiry_date", "2026-12-27"))
	b.sleep(24 * time.Hour)
	c = b.client()
	c.want(200, "POST", "/auth/login", obj{"email": "a@b.uz", "password": testPassword})
	c.refuse(409, "documents_required", "POST", "/me/registration-applications", nil)
}

// test parallel
func TestOnlyOneApplicationForParallelRequests(t *testing.T) {
	b := newBank(t)
	c := b.register(person("a@b.uz"))
	c.want(201, "POST", "/me/documents", passport("AB1234567"))
	var wg sync.WaitGroup
	for range 10 {
		k := &client{b: b, cookies: c.cookies}
		wg.Go(func() { k.send("POST", "/me/registration-applications", nil) })
	}
	wg.Wait()
	eq(t, "applications", c.want(200, "GET", "/me/registration-applications", nil).len(""), 1)
}
