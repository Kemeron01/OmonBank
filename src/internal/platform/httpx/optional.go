package httpx

import (
	"bytes"
	"encoding/json"
)

// Optional tells an absent field from null in a PATCH request.
type Optional[T any] struct {
	Set   bool
	Value *T // nil when the client sent null
}

func (o *Optional[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if bytes.Equal(b, []byte("null")) {
		return nil
	}
	return json.Unmarshal(b, &o.Value)
}
