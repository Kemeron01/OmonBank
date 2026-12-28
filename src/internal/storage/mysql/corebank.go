package mysql

import (
	"context"
	"database/sql"
	"strings"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type ledgerRepo struct{ *DB }

// create account
func (r ledgerRepo) CreateAccount(ctx context.Context, a corebank.Account) error {
	query := `INSERT INTO account (account_no, customer_id, currency_code, account_type, current_balance, hold_balance, account_status, opened_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
	if a.Type == corebank.Internal {
		query += ` ON DUPLICATE KEY UPDATE account_no = account.account_no`
	}
	return r.exec(ctx, query, a.No, null(a.CustomerID), a.Currency, a.Type, a.Current, a.Hold, a.Status, a.OpenedAt)
}

const accountColumns = `SELECT a.account_no, a.customer_id, a.currency_code, a.account_type, a.current_balance, a.hold_balance, a.account_status, a.opened_at `

// read account
func scanAccount(s scanner) (a corebank.Account, err error) {
	var customer sql.NullInt64
	err = s.Scan(&a.No, &customer, &a.Currency, &a.Type, &a.Current, &a.Hold, &a.Status, &a.OpenedAt)
	a.CustomerID = customer.Int64
	return a, err
}

// find account
func (r ledgerRepo) Account(ctx context.Context, no string) (corebank.Account, error) {
	return one(ctx, r.DB, scanAccount, accountColumns+`FROM account a WHERE a.account_no = ?`+lock(ctx, "a"), no)
}

// update account
func (r ledgerRepo) UpdateAccount(ctx context.Context, a corebank.Account) error {
	return r.update(ctx, `UPDATE account SET current_balance = ?, hold_balance = ?, account_status = ? WHERE account_no = ?`, a.Current, a.Hold, a.Status, a.No)
}

// list accounts
func (r ledgerRepo) CustomerAccounts(ctx context.Context, customerID int64) ([]corebank.Account, error) {
	return many(ctx, r.DB, scanAccount, accountColumns+`FROM account a WHERE a.customer_id = ? ORDER BY a.account_no`, customerID)
}

// list accounts
func (r ledgerRepo) Accounts(ctx context.Context, f corebank.AccountFilter, p store.Page) ([]corebank.Account, int, error) {
	return paged(ctx, r.DB, scanAccount, accountColumns, `FROM account a
		WHERE a.customer_id IS NOT NULL AND (? = 0 OR a.customer_id = ?) AND (? = '' OR a.account_status = ?)`, `a.account_no`, p,
		f.CustomerID, f.CustomerID, f.Status, f.Status)
}

const (
	transactionColumns = `SELECT t.transaction_id, t.transaction_type, t.amount, a.currency_code, t.transaction_status, t.description, t.created_at, t.card_id, t.instruction_id, t.account_no `
	transactionFrom    = `FROM transaction t JOIN account a ON a.account_no = t.account_no `
)

// read transaction
func scanTransaction(s scanner) (t corebank.Transaction, err error) {
	return t, s.Scan(&t.ID, &t.Type, &t.Amount, &t.Currency, &t.Status, &t.Description, &t.CreatedAt, &t.CardID, &t.PaymentID, &t.AccountNo)
}

// create transaction
func (r ledgerRepo) CreateTransaction(ctx context.Context, t corebank.Transaction) (int64, error) {
	return r.insert(ctx, `
		INSERT INTO transaction (account_no, instruction_id, card_id, transaction_type, amount, transaction_status, description, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		t.AccountNo, t.PaymentID, t.CardID, t.Type, t.Amount, t.Status, t.Description, t.CreatedAt)
}

// find transaction
func (r ledgerRepo) Transaction(ctx context.Context, id int64) (corebank.Transaction, error) {
	return one(ctx, r.DB, scanTransaction, transactionColumns+transactionFrom+`WHERE t.transaction_id = ?`+lock(ctx, "t"), id)
}

// set status
func (r ledgerRepo) SetTransactionStatus(ctx context.Context, id int64, s corebank.TransactionStatus) error {
	return r.update(ctx, `UPDATE transaction SET transaction_status = ? WHERE transaction_id = ?`, s, id)
}

// list transactions
func (r ledgerRepo) Transactions(ctx context.Context, f corebank.TransactionFilter, p store.Page) ([]corebank.Transaction, int, error) {
	where := []string{"TRUE"}
	var args []any
	add := func(on bool, condition string, values ...any) {
		if on {
			where = append(where, condition)
			args = append(args, values...)
		}
	}
	add(f.AccountNo != "", `(t.account_no = ? OR EXISTS (
		SELECT 1 FROM ledger_entry l WHERE l.transaction_id = t.transaction_id AND l.account_no = ?))`, f.AccountNo, f.AccountNo)
	add(f.Type != "", `t.transaction_type = ?`, f.Type)
	add(f.Status != "", `t.transaction_status = ?`, f.Status)
	add(!f.From.IsZero(), `t.created_at >= ?`, f.From)
	add(!f.To.IsZero(), `t.created_at < ?`, f.To)
	return paged(ctx, r.DB, scanTransaction, transactionColumns, transactionFrom+`WHERE `+strings.Join(where, " AND "), `t.transaction_id DESC`, p, args...)
}

// count payments
func (r ledgerRepo) CountStarted(ctx context.Context, accountNo string, since time.Time) (int, error) {
	return value[int](ctx, r.DB, `
		SELECT COUNT(*) FROM transaction
		WHERE account_no = ? AND created_at >= ? AND transaction_status <> ? AND transaction_type IN (?, ?, ?)`,
		accountNo, since, corebank.Cancelled, corebank.Inner, corebank.Outer, corebank.CardPayment)
}

// card spending
func (r ledgerRepo) SpentByCard(ctx context.Context, cardID int64, since time.Time) (int64, error) {
	return value[int64](ctx, r.DB, `
		SELECT COALESCE(SUM(amount), 0) FROM transaction
		WHERE card_id = ? AND created_at >= ? AND transaction_status IN (?, ?)`,
		cardID, since, corebank.Completed, corebank.Held)
}

// add entries
func (r ledgerRepo) AddEntries(ctx context.Context, entries []corebank.Entry) error {
	for _, e := range entries {
		if err := r.exec(ctx, `INSERT INTO ledger_entry (transaction_id, entry_no, account_no, entry_side, amount) VALUES (?, ?, ?, ?, ?)`,
			e.TransactionID, e.No, e.AccountNo, e.Side, e.Amount); err != nil {
			return err
		}
	}
	return nil
}

// list entries
func (r ledgerRepo) Entries(ctx context.Context, ids ...int64) ([]corebank.Entry, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	return many(ctx, r.DB, func(s scanner) (e corebank.Entry, err error) {
		return e, s.Scan(&e.TransactionID, &e.No, &e.AccountNo, &e.Side, &e.Amount)
	}, `SELECT transaction_id, entry_no, account_no, entry_side, amount FROM ledger_entry
		WHERE transaction_id IN (?`+strings.Repeat(", ?", len(ids)-1)+`) ORDER BY transaction_id, entry_no`, args...)
}
