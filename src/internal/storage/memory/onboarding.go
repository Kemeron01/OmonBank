package memory

import (
	"context"
	"fmt"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type applicationRepo struct {
	db            *DB
	documents     *table[string, onboarding.Document]
	applications  *table[int64, onboarding.Application]
	verifications *table[int64, onboarding.Verification]
}

// create repository
func newApplicationRepo(db *DB) *applicationRepo {
	return &applicationRepo{db: db, documents: newTable[string, onboarding.Document](db),
		applications: newTable[int64, onboarding.Application](db), verifications: newTable[int64, onboarding.Verification](db)}
}

// add document
func (r *applicationRepo) AddDocument(ctx context.Context, d onboarding.Document) error {
	return r.db.InTx(ctx, func(ctx context.Context) error {
		k := fmt.Sprintf("%020d/%s", d.CustomerID, d.Number)
		if _, err := r.documents.get(ctx, k); err == nil {
			return onboarding.ErrDocumentExists
		}
		r.documents.put(ctx, k, d)
		return nil
	})
}

// list documents
func (r *applicationRepo) Documents(ctx context.Context, customerID int64) ([]onboarding.Document, error) {
	return r.documents.all(ctx, func(d onboarding.Document) bool { return d.CustomerID == customerID }), nil
}

// create application
func (r *applicationRepo) CreateApplication(ctx context.Context, a onboarding.Application) (int64, error) {
	a.ID = r.applications.nextID(ctx)
	r.applications.put(ctx, a.ID, a)
	return a.ID, nil
}

// find application
func (r *applicationRepo) Application(ctx context.Context, id int64) (onboarding.Application, error) {
	return r.applications.get(ctx, id)
}

// update application
func (r *applicationRepo) UpdateApplication(ctx context.Context, a onboarding.Application) error {
	return r.applications.update(ctx, a.ID, a)
}

// list applications
func (r *applicationRepo) CustomerApplications(ctx context.Context, customerID int64) ([]onboarding.Application, error) {
	return r.applications.newest(ctx, func(a onboarding.Application) bool { return a.CustomerID == customerID }), nil
}

// list applications
func (r *applicationRepo) Applications(ctx context.Context, st onboarding.ApplicationStatus, p store.Page) ([]onboarding.Application, int, error) {
	rows, total := cut(r.applications.all(ctx, func(a onboarding.Application) bool { return st == "" || a.Status == st }), p)
	return rows, total, nil
}

// add verification
func (r *applicationRepo) AddVerification(ctx context.Context, v onboarding.Verification) (int64, error) {
	v.ID = r.verifications.nextID(ctx)
	r.verifications.put(ctx, v.ID, v)
	return v.ID, nil
}

// list verifications
func (r *applicationRepo) Verifications(ctx context.Context, applicationID int64) ([]onboarding.Verification, error) {
	return r.verifications.all(ctx, func(v onboarding.Verification) bool { return v.ApplicationID == applicationID }), nil
}
