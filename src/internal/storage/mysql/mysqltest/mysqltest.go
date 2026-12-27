// Package mysqltest gives each test its own empty database.
package mysqltest

import (
	"context"
	"crypto/rand"
	"database/sql"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"

	driver "github.com/go-sql-driver/mysql"

	"github.com/Kemeron01/OmonBank/src/internal/storage/mysql"
)

// Env is the variable with the address of a MySQL server for tests, for example
// root:password@tcp(127.0.0.1:3306)/. The user must be able to create databases.
const Env = "TEST_DATABASE_DSN"

// The migration creates and selects omon_bank itself. A test must never touch it.
var databaseLines = regexp.MustCompile(`(?im)^\s*(CREATE DATABASE|USE)\b[^;]*;`)

// New creates a database with all tables and drops it after the test. It
// returns nil when Env is not set.
func New(t testing.TB) *mysql.DB {
	t.Helper()
	dsn := os.Getenv(Env)
	if dsn == "" {
		return nil
	}
	cfg, err := driver.ParseDSN(dsn)
	if err != nil {
		t.Fatalf("%s: %v", Env, err)
	}
	cfg.DBName, cfg.MultiStatements = "", true
	server, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	name := "omon_test_" + strings.ToLower(rand.Text())
	if _, err := server.Exec("CREATE DATABASE " + name); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := server.Exec("DROP DATABASE " + name); err != nil {
			t.Error(err)
		}
		server.Close()
	})

	_, file, _, _ := runtime.Caller(0)
	schema, err := os.ReadFile(filepath.Join(filepath.Dir(file), "../../../../../migrations/001_init.sql"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := server.Exec("USE " + name + ";\n" + databaseLines.ReplaceAllString(string(schema), "")); err != nil {
		t.Fatalf("migrations/001_init.sql: %v", err)
	}
	cfg.DBName, cfg.MultiStatements = name, false
	db, err := mysql.Open(context.Background(), cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}
