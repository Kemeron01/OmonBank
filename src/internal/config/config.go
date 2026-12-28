package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	HTTPAddr      string
	CookieSecure  bool
	AdminEmail    string
	AdminPassword string

	FastHash bool

	DatabaseDSN string
}

// load settings
func Load(getenv func(string) string) (Config, error) {
	c := Config{
		HTTPAddr:      or(getenv("HTTP_ADDR"), ":8080"),
		DatabaseDSN:   getenv("DATABASE_DSN"),
		AdminEmail:    getenv("ADMIN_EMAIL"),
		AdminPassword: getenv("ADMIN_PASSWORD"),
	}
	var err error
	if c.CookieSecure, err = strconv.ParseBool(or(getenv("COOKIE_SECURE"), "true")); err != nil {
		return c, fmt.Errorf("COOKIE_SECURE must be true or false")
	}
	if (c.AdminEmail == "") != (c.AdminPassword == "") {
		return c, errors.New("set both ADMIN_EMAIL and ADMIN_PASSWORD, or none of them")
	}
	return c, nil
}

// read environment
func FromEnv() (Config, error) { return Load(os.Getenv) }

// default value
func or(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
