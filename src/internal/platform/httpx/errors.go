// Package httpx holds the HTTP helpers that all modules share: errors, JSON,
// paging and middleware. The formats follow api/openapi.yaml.
package httpx

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Error is an error that the client may see.
type Error struct {
	Status  int               `json:"-"`
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

func BadRequest(message string) *Error {
	return &Error{Status: http.StatusBadRequest, Code: "bad_request", Message: message}
}

func Unauthorized(code, message string) *Error {
	return &Error{Status: http.StatusUnauthorized, Code: code, Message: message}
}

func Forbidden(code, message string) *Error {
	return &Error{Status: http.StatusForbidden, Code: code, Message: message}
}

func NotFound() *Error {
	return &Error{Status: http.StatusNotFound, Code: "not_found", Message: "Not found."}
}

func Conflict(code, message string) *Error {
	return &Error{Status: http.StatusConflict, Code: code, Message: message}
}

// Fields collects validation problems: field name and what is wrong with it.
type Fields map[string]string

// Check records message for field when ok is false. The first problem wins.
func (f Fields) Check(ok bool, field, message string) {
	if _, exists := f[field]; !ok && !exists {
		f[field] = message
	}
}

// Err returns nil when there are no problems.
func (f Fields) Err() error {
	if len(f) == 0 {
		return nil
	}
	return &Error{Status: http.StatusUnprocessableEntity, Code: "validation_failed", Message: "Check the form.", Fields: f}
}

// WriteError sends err to the client. Unknown errors are logged and hidden.
func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	var e *Error
	switch {
	case errors.As(err, &e):
	case errors.Is(err, store.ErrNotFound):
		e = NotFound()
	default:
		slog.ErrorContext(r.Context(), "request failed", "method", r.Method, "path", r.URL.Path, "error", err)
		e = &Error{Status: http.StatusInternalServerError, Code: "internal", Message: "Something went wrong. Try again later."}
	}
	JSON(w, e.Status, e)
}
