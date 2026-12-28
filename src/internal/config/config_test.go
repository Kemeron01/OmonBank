package config

import "testing"

// test load
func TestLoad(t *testing.T) {
	env := func(m map[string]string) func(string) string { return func(k string) string { return m[k] } }
	c, err := Load(env(nil))
	if err != nil || c.HTTPAddr != ":8080" || !c.CookieSecure {
		t.Errorf("defaults: %+v, %v", c, err)
	}
	if _, err := Load(env(map[string]string{"ADMIN_EMAIL": "a@b.uz"})); err == nil {
		t.Error("an email without a password must be refused")
	}
	if _, err := Load(env(map[string]string{"COOKIE_SECURE": "maybe"})); err == nil {
		t.Error("a wrong boolean must be refused")
	}
}
