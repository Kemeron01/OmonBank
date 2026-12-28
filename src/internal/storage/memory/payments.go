package memory

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/modules/payments"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type paymentRepo struct {
	instructions *table[int64, payments.Instruction]
}

// create repository
func newPaymentRepo(db *DB) *paymentRepo {
	return &paymentRepo{instructions: newTable[int64, payments.Instruction](db)}
}

// create instruction
func (r *paymentRepo) CreateInstruction(ctx context.Context, i payments.Instruction) (int64, error) {
	i.ID = r.instructions.nextID(ctx)
	r.instructions.put(ctx, i.ID, i)
	return i.ID, nil
}

// find instruction
func (r *paymentRepo) Instruction(ctx context.Context, id int64) (payments.Instruction, error) {
	return r.instructions.get(ctx, id)
}

// update instruction
func (r *paymentRepo) UpdateInstruction(ctx context.Context, i payments.Instruction) error {
	return r.instructions.update(ctx, i.ID, i)
}

// list instructions
func (r *paymentRepo) Instructions(ctx context.Context, f payments.Filter, p store.Page) ([]payments.Instruction, int, error) {
	rows, total := cut(r.instructions.newest(ctx, func(i payments.Instruction) bool {
		return (f.CustomerID == 0 || i.CustomerID == f.CustomerID) && (f.Status == "" || i.Status == f.Status)
	}), p)
	return rows, total, nil
}
