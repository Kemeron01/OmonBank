package memory

import (
	"context"
	"fmt"

	"github.com/Kemeron01/OmonBank/src/internal/modules/compliance"
)

type complianceRepo struct {
	lists      *table[int64, compliance.Watchlist]
	screenings *table[string, compliance.Screening]
	checks     *table[int64, compliance.Check]
}

// create repository
func newComplianceRepo(db *DB) *complianceRepo {
	return &complianceRepo{lists: newTable[int64, compliance.Watchlist](db), screenings: newTable[string, compliance.Screening](db), checks: newTable[int64, compliance.Check](db)}
}

// list watchlists
func (r *complianceRepo) Watchlists(ctx context.Context) ([]compliance.Watchlist, error) {
	return r.lists.all(ctx, nil), nil
}

// create watchlist
func (r *complianceRepo) CreateWatchlist(ctx context.Context, l compliance.Watchlist) error {
	l.ID = r.lists.nextID(ctx)
	r.lists.put(ctx, l.ID, l)
	return nil
}

// save screening
func (r *complianceRepo) SaveScreening(ctx context.Context, s compliance.Screening) error {
	r.screenings.put(ctx, fmt.Sprintf("%d/%d/%d", s.EmployeeID, s.CustomerID, s.ListID), s)
	return nil
}

// list screenings
func (r *complianceRepo) Screenings(ctx context.Context, customerID int64) ([]compliance.Screening, error) {
	return r.screenings.all(ctx, func(s compliance.Screening) bool { return s.CustomerID == customerID }), nil
}

// create check
func (r *complianceRepo) CreateCheck(ctx context.Context, c compliance.Check) (int64, error) {
	c.ID = r.checks.nextID(ctx)
	r.checks.put(ctx, c.ID, c)
	return c.ID, nil
}

// find check
func (r *complianceRepo) CheckOf(ctx context.Context, applicationID int64) (compliance.Check, error) {
	return r.checks.first(ctx, func(c compliance.Check) bool { return c.ApplicationID == applicationID })
}
