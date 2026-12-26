package memory

import (
	"context"
	"slices"

	"github.com/Kemeron01/OmonBank/src/internal/modules/loans"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type loanRepo struct {
	db            *DB
	tariffs       *table[int64, loans.Tariff]
	applications  *table[int64, loans.Application]
	loans         *table[int64, loans.Loan]
	installments  *table[int64, []loans.Installment] // by loan
	covers        *table[int64, loans.Cover]
	delinquencies *table[int64, loans.Delinquency]
}

func newLoanRepo(db *DB) *loanRepo {
	return &loanRepo{db: db, tariffs: newTable[int64, loans.Tariff](db), applications: newTable[int64, loans.Application](db), loans: newTable[int64, loans.Loan](db),
		installments: newTable[int64, []loans.Installment](db), covers: newTable[int64, loans.Cover](db), delinquencies: newTable[int64, loans.Delinquency](db)}
}

func (r *loanRepo) Tariffs(ctx context.Context) ([]loans.Tariff, error) {
	return r.tariffs.all(ctx, nil), nil
}

func (r *loanRepo) Tariff(ctx context.Context, id int64) (loans.Tariff, error) {
	return r.tariffs.get(ctx, id)
}

func (r *loanRepo) CreateTariff(ctx context.Context, t loans.Tariff) (int64, error) {
	t.ID = r.tariffs.nextID(ctx)
	r.tariffs.put(ctx, t.ID, t)
	return t.ID, nil
}

func (r *loanRepo) CreateApplication(ctx context.Context, a loans.Application) (int64, error) {
	a.ID = r.applications.nextID(ctx)
	r.applications.put(ctx, a.ID, a)
	return a.ID, nil
}

func (r *loanRepo) Application(ctx context.Context, id int64) (loans.Application, error) {
	return r.applications.get(ctx, id)
}

func (r *loanRepo) UpdateApplication(ctx context.Context, a loans.Application) error {
	return r.applications.update(ctx, a.ID, a)
}

func (r *loanRepo) Applications(ctx context.Context, f loans.ApplicationFilter, p store.Page) ([]loans.Application, int, error) {
	rows, total := cut(r.applications.newest(ctx, func(a loans.Application) bool {
		return (f.CustomerID == 0 || a.CustomerID == f.CustomerID) && (f.Status == "" || a.Status == f.Status)
	}), p)
	return rows, total, nil
}

func (r *loanRepo) CreateLoan(ctx context.Context, l loans.Loan, schedule []loans.Installment) (int64, error) {
	l.ID = r.loans.nextID(ctx)
	schedule = slices.Clone(schedule)
	for i := range schedule {
		schedule[i].LoanID = l.ID
	}
	r.loans.put(ctx, l.ID, l)
	r.installments.put(ctx, l.ID, schedule)
	return l.ID, nil
}

func (r *loanRepo) Loan(ctx context.Context, id int64) (loans.Loan, error) {
	return r.loans.get(ctx, id)
}

func (r *loanRepo) SetLoanStatus(ctx context.Context, id int64, s loans.Status) error {
	l, err := r.loans.get(ctx, id)
	if err != nil {
		return err
	}
	l.Status = s
	return r.loans.update(ctx, id, l)
}

func (r *loanRepo) Loans(ctx context.Context, f loans.LoanFilter, p store.Page) ([]loans.Loan, int, error) {
	rows, total := cut(r.loans.newest(ctx, func(l loans.Loan) bool {
		return (f.CustomerID == 0 || l.CustomerID == f.CustomerID) && (f.Status == "" || l.Status == f.Status)
	}), p)
	return rows, total, nil
}

func (r *loanRepo) Installments(ctx context.Context, loanID int64) ([]loans.Installment, error) {
	list, err := r.installments.get(ctx, loanID)
	return slices.Clone(list), err
}

func (r *loanRepo) UpdateInstallment(ctx context.Context, i loans.Installment) error {
	return r.db.InTx(ctx, func(ctx context.Context) error {
		list, err := r.Installments(ctx, i.LoanID)
		if err != nil {
			return err
		}
		if i.No < 1 || i.No > len(list) {
			return store.ErrNotFound
		}
		list[i.No-1] = i
		return r.installments.update(ctx, i.LoanID, list)
	})
}

func (r *loanRepo) AddCovers(ctx context.Context, list []loans.Cover) error {
	for _, c := range list {
		r.covers.put(ctx, r.covers.nextID(ctx), c)
	}
	return nil
}

func (r *loanRepo) CreateDelinquency(ctx context.Context, d loans.Delinquency) (int64, error) {
	d.ID = r.delinquencies.nextID(ctx)
	r.delinquencies.put(ctx, d.ID, d)
	return d.ID, nil
}

func (r *loanRepo) Delinquency(ctx context.Context, id int64) (loans.Delinquency, error) {
	return r.delinquencies.get(ctx, id)
}

func (r *loanRepo) UpdateDelinquency(ctx context.Context, d loans.Delinquency) error {
	return r.delinquencies.update(ctx, d.ID, d)
}

func (r *loanRepo) OpenDelinquency(ctx context.Context, loanID int64) (loans.Delinquency, error) {
	return r.delinquencies.first(ctx, func(d loans.Delinquency) bool { return d.LoanID == loanID && d.ClosedAt == nil })
}

func (r *loanRepo) Delinquencies(ctx context.Context, stage loans.Stage, p store.Page) ([]loans.Delinquency, int, error) {
	rows, total := cut(r.delinquencies.all(ctx, func(d loans.Delinquency) bool {
		return d.ClosedAt == nil && (stage == "" || d.Stage == stage)
	}), p)
	return rows, total, nil
}
