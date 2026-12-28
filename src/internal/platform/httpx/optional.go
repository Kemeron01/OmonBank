package httpx

import (
	"bytes"
	"encoding/json"
)

type Optional[T any] struct {
	Set   bool
	Value *T
}

// read json
func (o *Optional[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if bytes.Equal(b, []byte("null")) {
		return nil
	}
	return json.Unmarshal(b, &o.Value)
}
