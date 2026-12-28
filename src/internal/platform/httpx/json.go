package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strconv"

	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const maxBody = 1 << 20

type Handler func(w http.ResponseWriter, r *http.Request) error

// handle request
func (h Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		WriteError(w, r, err)
	}
}

// write json
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("write response", "error", err)
	}
}

// send answer
func Respond(w http.ResponseWriter, status int, v any, err error) error {
	if err != nil {
		return err
	}
	JSON(w, status, v)
	return nil
}

// read json
func Decode(w http.ResponseWriter, r *http.Request, v any) error {
	if mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); mt != "application/json" {
		return BadRequest("Content-Type must be application/json.")
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	d.DisallowUnknownFields()
	if err := d.Decode(v); err != nil {
		var te *json.UnmarshalTypeError
		if errors.As(err, &te) && te.Field != "" {
			return Fields{te.Field: "Has a wrong type."}.Err()
		}
		return BadRequest("The request could not be read: " + err.Error())
	}
	if _, err := d.Token(); !errors.Is(err, io.EOF) {
		return BadRequest("The request must contain one JSON object.")
	}
	return nil
}

// read id
func ID(r *http.Request, name string) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue(name), 10, 64)
	if err != nil || id <= 0 {
		return 0, NotFound()
	}
	return id, nil
}

type List[T any] struct {
	Items []T `json:"items"`
	Total int `json:"total"`
}

// create list
func NewList[T any](items []T, total int) List[T] {
	return List[T]{Items: NonNil(items), Total: total}
}

// empty list
func NonNil[T any](items []T) []T {
	if items == nil {
		return []T{}
	}
	return items
}

// read page
func Page(r *http.Request, f Fields) store.Page {
	p := store.Page{Limit: 20}
	q := r.URL.Query()
	if s := q.Get("limit"); s != "" {
		n, err := strconv.Atoi(s)
		f.Check(err == nil && n >= 1 && n <= 100, "limit", "Must be from 1 to 100.")
		p.Limit = n
	}
	if s := q.Get("offset"); s != "" {
		n, err := strconv.Atoi(s)
		f.Check(err == nil && n >= 0, "offset", "Must be 0 or more.")
		p.Offset = n
	}
	return p
}

// read option
func Enum[T ~string](r *http.Request, f Fields, name string, allowed ...T) T {
	v := T(r.URL.Query().Get(name))
	f.Check(v == "" || In(v, allowed...), name, "Has an unknown value.")
	return v
}

// read id
func QueryID(r *http.Request, f Fields, name string) int64 {
	s := r.URL.Query().Get(name)
	if s == "" {
		return 0
	}
	id, err := strconv.ParseInt(s, 10, 64)
	f.Check(err == nil && id > 0, name, "Must be a number.")
	return id
}

// check option
func In[T comparable](v T, allowed ...T) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

// read decision
func Decision(w http.ResponseWriter, r *http.Request) (approve bool, err error) {
	var in struct {
		Decision string `json:"decision"`
	}
	if err := Decode(w, r, &in); err != nil {
		return false, err
	}
	f := Fields{}
	f.Check(In(in.Decision, "approved", "rejected"), "decision", "Must be approved or rejected.")
	return in.Decision == "approved", f.Err()
}
