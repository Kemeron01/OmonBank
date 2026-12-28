package app_test

import (
	"maps"
	"sync"
	"testing"
	"time"
)

// test person
func person(email string) obj {
	return obj{"type": "individual", "email": email, "password": testPassword, "phones": []string{"+998901112233"},
		"address":    obj{"street": "Amir Temur 15", "city": "Tashkent", "zip": "100000"},
		"first_name": "Aziz", "last_name": "Karimov", "birth_date": "1998-04-12"}
}

// test company
func company(email string) obj {
	return obj{"type": "corporate", "email": email, "password": testPassword, "phones": []string{"+998712000000", "+998712000001"},
		"address":      obj{"street": "Navoi 1", "city": "Tashkent", "zip": "100011"},
		"company_name": "Omad LLC", "registration_no": "305112233", "owners": []string{"Dilnoza Yusupova"}}
}

// change field
func with(o obj, kv ...any) obj {
	o = maps.Clone(o)
	for i := 0; i < len(kv); i += 2 {
		if kv[i+1] == nil {
			delete(o, kv[i].(string))
		} else {
			o[kv[i].(string)] = kv[i+1]
		}
	}
	return o
}

// test login
func TestRegisterLoginLogout(t *testing.T) {
	b := newBank(t)
	c := b.client()
	c.refuse(401, "unauthorized", "GET", "/auth/session", nil)

	a := c.want(201, "POST", "/auth/register", person("Aziz@Example.com"))
	eq(t, "kind", a.str("kind"), "customer")
	eq(t, "email", a.str("email"), "aziz@example.com")
	eq(t, "name", a.str("display_name"), "Aziz Karimov")
	eq(t, "status", a.str("customer_status"), "pending")
	k := c.cookies["session"]
	if k == nil || !k.HttpOnly || k.SameSite != 3 {
		t.Fatalf("cookie must be HttpOnly and SameSite=Strict: %+v", k)
	}
	eq(t, "session email", c.want(200, "GET", "/auth/session", nil).str("email"), "aziz@example.com")

	c.want(204, "POST", "/auth/logout", nil)
	c.cookies["session"] = k
	c.refuse(401, "unauthorized", "GET", "/auth/session", nil)

	c.refuse(401, "invalid_credentials", "POST", "/auth/login", obj{"email": "aziz@example.com", "password": "wrong"})
	c.refuse(401, "invalid_credentials", "POST", "/auth/login", obj{"email": "nobody@example.com", "password": "wrong"})
	c.want(200, "POST", "/auth/login", obj{"email": "AZIZ@example.com", "password": testPassword})
	c.want(200, "GET", "/auth/session", nil)
}

// test company
func TestRegisterCompany(t *testing.T) {
	a := newBank(t).client().want(201, "POST", "/auth/register", company("office@omad.uz"))
	eq(t, "name", a.str("display_name"), "Omad LLC")
}

// test validation
func TestRegisterValidation(t *testing.T) {
	b := newBank(t)
	for field, body := range map[string]obj{
		"email":           with(person("a@b.uz"), "email", "not an email"),
		"password":        with(person("a@b.uz"), "password", "short"),
		"phones":          with(person("a@b.uz"), "phones", []string{"12"}),
		"address.city":    with(person("a@b.uz"), "address", obj{"street": "x", "city": " ", "zip": "1"}),
		"birth_date":      with(person("a@b.uz"), "birth_date", "2030-01-01"),
		"first_name":      with(person("a@b.uz"), "first_name", nil),
		"company_name":    with(person("a@b.uz"), "company_name", "X"),
		"type":            with(person("a@b.uz"), "type", "robot"),
		"owners":          with(company("a@b.uz"), "owners", nil),
		"registration_no": with(company("a@b.uz"), "registration_no", ""),
		"last_name":       with(company("a@b.uz"), "last_name", "X"),
	} {
		a := b.client().refuse(422, "validation_failed", "POST", "/auth/register", body)
		if m, _ := a.at("fields").(obj); m[field] == nil {
			t.Errorf("field %s is not reported: %s", field, a.Body)
		}
	}
	b.client().refuse(400, "bad_request", "POST", "/auth/register", with(person("a@b.uz"), "status", "active"))
	b.client().refuse(400, "bad_request", "POST", "/auth/login", nil)
}

// test email
func TestEmailIsUniqueForParallelRequests(t *testing.T) {
	b := newBank(t)
	var wg sync.WaitGroup
	statuses := make(chan int, 10)
	for range 10 {
		wg.Go(func() { statuses <- b.client().send("POST", "/auth/register", person("same@example.com")).Status })
	}
	wg.Wait()
	close(statuses)
	created := 0
	for s := range statuses {
		if s == 201 {
			created++
		} else {
			eq(t, "status", s, 409)
		}
	}
	eq(t, "registered", created, 1)
}

// test session
func TestSessionExpires(t *testing.T) {
	b := newBank(t)
	c := b.client()
	c.want(201, "POST", "/auth/register", person("a@b.uz"))
	b.sleep(12*time.Hour - time.Second)
	c.want(200, "GET", "/auth/session", nil)
	b.sleep(time.Second)
	c.refuse(401, "unauthorized", "GET", "/auth/session", nil)
}

// test limit
func TestLoginIsLimited(t *testing.T) {
	b := newBank(t)
	b.client().want(201, "POST", "/auth/register", person("a@b.uz"))
	good := obj{"email": "a@b.uz", "password": testPassword}
	for range 10 {
		b.client().want(401, "POST", "/auth/login", with(good, "password", "wrong"))
	}
	b.client().refuse(429, "too_many_requests", "POST", "/auth/login", good)
	b.sleep(15 * time.Minute)
	b.client().want(200, "POST", "/auth/login", good)
}
