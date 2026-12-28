package memory

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type ledgerRepo struct {
	accounts     *table[string, corebank.Account]
	transactions *table[int64, corebank.Transaction]
	entries      *table[int64, []corebank.Entry]
}

// create repository
func newLedgerRepo(db *DB) *ledgerRepo {
	return &ledgerRepo{accounts: newTable[string, corebank.Account](db), transactions: newTable[int64, corebank.Transaction](db), entries: newTable[int64, []corebank.Entry](db)}
}

// create account
func (r *ledgerRepo) CreateAccount(ctx context.Context, a corebank.Account) error {
	r.accounts.put(ctx, a.No, a)
	return nil
}

// find account
func (r *ledgerRepo) Account(ctx context.Context, no string) (corebank.Account, error) {
	return r.accounts.get(ctx, no)
}

// update account
func (r *ledgerRepo) UpdateAccount(ctx context.Context, a corebank.Account) error {
	return r.accounts.update(ctx, a.No, a)
}

// list accounts
func (r *ledgerRepo) CustomerAccounts(ctx context.Context, customerID int64) ([]corebank.Account, error) {
	return r.accounts.all(ctx, func(a corebank.Account) bool { return a.CustomerID == customerID }), nil
}

// list accounts
func (r *ledgerRepo) Accounts(ctx context.Context, f corebank.AccountFilter, p store.Page) ([]corebank.Account, int, error) {
	rows, total := cut(r.accounts.all(ctx, func(a corebank.Account) bool {
		return a.CustomerID != 0 && (f.CustomerID == 0 || a.CustomerID == f.CustomerID) && (f.Status == "" || a.Status == f.Status)
	}), p)
	return rows, total, nil
}

// create transaction
func (r *ledgerRepo) CreateTransaction(ctx context.Context, t corebank.Transaction) (int64, error) {
	t.ID = r.transactions.nextID(ctx)
	r.transactions.put(ctx, t.ID, t)
	return t.ID, nil
}

// find transaction
func (r *ledgerRepo) Transaction(ctx context.Context, id int64) (corebank.Transaction, error) {
	return r.transactions.get(ctx, id)
}

// set status
func (r *ledgerRepo) SetTransactionStatus(ctx context.Context, id int64, s corebank.TransactionStatus) error {
	t, err := r.transactions.get(ctx, id)
	if err != nil {
		return err
	}
	t.Status = s
	return r.transactions.update(ctx, id, t)
}

// list transactions
func (r *ledgerRepo) Transactions(ctx context.Context, f corebank.TransactionFilter, p store.Page) ([]corebank.Transaction, int, error) {
	touched := map[int64]bool{}
	if f.AccountNo != "" {
		for _, list := range r.entries.all(ctx, nil) {
			for _, e := range list {
				touched[e.TransactionID] = touched[e.TransactionID] || e.AccountNo == f.AccountNo
			}
		}
	}
	rows, total := cut(r.transactions.newest(ctx, func(t corebank.Transaction) bool {
		return (f.AccountNo == "" || t.AccountNo == f.AccountNo || touched[t.ID]) &&
			(f.Type == "" || t.Type == f.Type) && (f.Status == "" || t.Status == f.Status) &&
			(f.From.IsZero() || !t.CreatedAt.Before(f.From)) && (f.To.IsZero() || t.CreatedAt.Before(f.To))
	}), p)
	return rows, total, nil
}

// add entries
func (r *ledgerRepo) AddEntries(ctx context.Context, entries []corebank.Entry) error {
	r.entries.put(ctx, entries[0].TransactionID, slices.Clone(entries))
	return nil
}

// list entries
func (r *ledgerRepo) Entries(ctx context.Context, ids ...int64) (out []corebank.Entry, err error) {
	for _, list := range r.entries.all(ctx, func(l []corebank.Entry) bool { return slices.Contains(ids, l[0].TransactionID) }) {
		out = append(out, list...)
	}
	return out, nil
}

type idemRepo struct{ records *table[string, idem.Record] }

// create repository
func newIdemRepo(db *DB) *idemRepo { return &idemRepo{records: newTable[string, idem.Record](db)} }

// request key
func idemKey(userID int64, key string) string { return fmt.Sprintf("%d/%s", userID, key) }

// find key
func (r *idemRepo) Find(ctx context.Context, userID int64, key string) (idem.Record, error) {
	return r.records.get(ctx, idemKey(userID, key))
}

// save key
func (r *idemRepo) Save(ctx context.Context, rec idem.Record) error {
	r.records.put(ctx, idemKey(rec.UserID, rec.Key), rec)
	return nil
}

// count payments
func (r *ledgerRepo) CountStarted(ctx context.Context, no string, since time.Time) (int, error) {
	return len(r.transactions.all(ctx, func(t corebank.Transaction) bool {
		return t.AccountNo == no && !t.CreatedAt.Before(since) && t.Status != corebank.Cancelled &&
			(t.Type == corebank.Inner || t.Type == corebank.Outer || t.Type == corebank.CardPayment)
	})), nil
}

// card spending
func (r *ledgerRepo) SpentByCard(ctx context.Context, cardID int64, since time.Time) (sum int64, err error) {
	for _, t := range r.transactions.all(ctx, func(t corebank.Transaction) bool {
		return t.CardID != nil && *t.CardID == cardID && !t.CreatedAt.Before(since) && (t.Status == corebank.Completed || t.Status == corebank.Held)
	}) {
		sum += t.Amount
	}
	return sum, nil
}
