package app_test

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealthAndUnknownPath(t *testing.T) {
	b := newBank(t)
	for path, want := range map[string]int{"/healthz": 200, "/api/nothing": 404} {
		rec := httptest.NewRecorder()
		b.app.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		eq(t, path, rec.Code, want)
		eq(t, "content type", rec.Header().Get("Content-Type"), "application/json; charset=utf-8")
	}
}
