package store

import (
	"context"
	"errors"
)

var ErrNotFound = errors.New("not found")

type Page struct {
	Limit  int
	Offset int
}

type Transactor interface {
	InTx(ctx context.Context, fn func(ctx context.Context) error) error
}
