package mysql

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/modules/payments"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type paymentRepo struct{ *DB }

const (
	paymentColumns = `SELECT p.instruction_id, p.account_no, p.payment_type, p.to_account_no, p.bank_name, p.amount, p.purpose, p.payment_status,
		t.transaction_id, p.created_at, a.customer_id `
	paymentFrom = `FROM payment_instruction p
		JOIN account a ON a.account_no = p.account_no
		LEFT JOIN transaction t ON t.instruction_id = p.instruction_id `
)

func scanPayment(s scanner) (i payments.Instruction, err error) {
	return i, s.Scan(&i.ID, &i.From, &i.Type, &i.To, &i.BankName, &i.Amount, &i.Purpose, &i.Status, &i.TransactionID, &i.CreatedAt, &i.CustomerID)
}

func (r paymentRepo) CreateInstruction(ctx context.Context, i payments.Instruction) (int64, error) {
	return r.insert(ctx, `
		INSERT INTO payment_instruction (account_no, payment_type, to_account_no, bank_name, amount, purpose, payment_status, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		i.From, i.Type, i.To, i.BankName, i.Amount, i.Purpose, i.Status, i.CreatedAt)
}

func (r paymentRepo) Instruction(ctx context.Context, id int64) (payments.Instruction, error) {
	return one(ctx, r.DB, scanPayment, paymentColumns+paymentFrom+`WHERE p.instruction_id = ?`+lock(ctx, "p"), id)
}

// UpdateInstruction saves the status. The transaction already points to the
// instruction, so TransactionID needs no column here.
func (r paymentRepo) UpdateInstruction(ctx context.Context, i payments.Instruction) error {
	return r.update(ctx, `UPDATE payment_instruction SET payment_status = ? WHERE instruction_id = ?`, i.Status, i.ID)
}

func (r paymentRepo) Instructions(ctx context.Context, f payments.Filter, p store.Page) ([]payments.Instruction, int, error) {
	return paged(ctx, r.DB, scanPayment, paymentColumns, paymentFrom+`
		WHERE (? = 0 OR a.customer_id = ?) AND (? = '' OR p.payment_status = ?)`, `p.instruction_id DESC`, p,
		f.CustomerID, f.CustomerID, f.Status, f.Status)
}
