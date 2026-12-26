// Package config reads the settings from environment variables.
// All variables are listed in configs/.env.example.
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

	// FastHash makes passwords cheap to check. Only tests may set it.
	FastHash bool

	// DatabaseDSN is the address of MySQL. Without it the data is kept in memory.
	DatabaseDSN string
}

// Load reads the configuration with getenv, usually os.Getenv.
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

// FromEnv reads the configuration of the process.
func FromEnv() (Config, error) { return Load(os.Getenv) }

func or(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
