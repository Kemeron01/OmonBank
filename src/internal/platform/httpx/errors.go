package httpx

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type Error struct {
	Status  int               `json:"-"`
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

// error text
func (e *Error) Error() string { return e.Code + ": " + e.Message }

// bad request
func BadRequest(message string) *Error {
	return &Error{Status: http.StatusBadRequest, Code: "bad_request", Message: message}
}

// not signed
func Unauthorized(code, message string) *Error {
	return &Error{Status: http.StatusUnauthorized, Code: code, Message: message}
}

// no access
func Forbidden(code, message string) *Error {
	return &Error{Status: http.StatusForbidden, Code: code, Message: message}
}

// not found
func NotFound() *Error {
	return &Error{Status: http.StatusNotFound, Code: "not_found", Message: "Not found."}
}

// conflict error
func Conflict(code, message string) *Error {
	return &Error{Status: http.StatusConflict, Code: code, Message: message}
}

type Fields map[string]string

// check field
func (f Fields) Check(ok bool, field, message string) {
	if _, exists := f[field]; !ok && !exists {
		f[field] = message
	}
}

// field errors
func (f Fields) Err() error {
	if len(f) == 0 {
		return nil
	}
	return &Error{Status: http.StatusUnprocessableEntity, Code: "validation_failed", Message: "Check the form.", Fields: f}
}

// write error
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
