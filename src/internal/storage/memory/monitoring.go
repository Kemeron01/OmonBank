package memory

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/modules/monitoring"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type monitoringRepo struct {
	rules  *table[int64, monitoring.Rule]
	alerts *table[int64, monitoring.Alert]
	cases  *table[int64, monitoring.Case]
}

// create repository
func newMonitoringRepo(db *DB) *monitoringRepo {
	return &monitoringRepo{rules: newTable[int64, monitoring.Rule](db), alerts: newTable[int64, monitoring.Alert](db), cases: newTable[int64, monitoring.Case](db)}
}

// list rules
func (r *monitoringRepo) Rules(ctx context.Context) ([]monitoring.Rule, error) {
	return r.rules.all(ctx, nil), nil
}

// find rule
func (r *monitoringRepo) Rule(ctx context.Context, id int64) (monitoring.Rule, error) {
	return r.rules.get(ctx, id)
}

// create rule
func (r *monitoringRepo) CreateRule(ctx context.Context, x monitoring.Rule) (int64, error) {
	x.ID = r.rules.nextID(ctx)
	r.rules.put(ctx, x.ID, x)
	return x.ID, nil
}

// update rule
func (r *monitoringRepo) UpdateRule(ctx context.Context, x monitoring.Rule) error {
	return r.rules.update(ctx, x.ID, x)
}

// create alert
func (r *monitoringRepo) CreateAlert(ctx context.Context, a monitoring.Alert) (int64, error) {
	a.ID = r.alerts.nextID(ctx)
	r.alerts.put(ctx, a.ID, a)
	return a.ID, nil
}

// find alert
func (r *monitoringRepo) Alert(ctx context.Context, id int64) (monitoring.Alert, error) {
	return r.alerts.get(ctx, id)
}

// update alert
func (r *monitoringRepo) UpdateAlert(ctx context.Context, a monitoring.Alert) error {
	return r.alerts.update(ctx, a.ID, a)
}

// list alerts
func (r *monitoringRepo) Alerts(ctx context.Context, f monitoring.AlertFilter, p store.Page) ([]monitoring.Alert, int, error) {
	rows, total := cut(r.alerts.newest(ctx, func(a monitoring.Alert) bool {
		return (f.Level == "" || a.Level == f.Level) && (f.HasCase == nil || (a.CaseID != nil) == *f.HasCase) &&
			(f.CaseID == 0 || a.CaseID != nil && *a.CaseID == f.CaseID) && (f.TransactionID == 0 || a.TransactionID == f.TransactionID)
	}), p)
	return rows, total, nil
}

// create case
func (r *monitoringRepo) CreateCase(ctx context.Context, c monitoring.Case) (int64, error) {
	c.ID = r.cases.nextID(ctx)
	r.cases.put(ctx, c.ID, c)
	return c.ID, nil
}

// find case
func (r *monitoringRepo) Case(ctx context.Context, id int64) (monitoring.Case, error) {
	return r.cases.get(ctx, id)
}

// update case
func (r *monitoringRepo) UpdateCase(ctx context.Context, c monitoring.Case) error {
	c.Alerts = nil
	return r.cases.update(ctx, c.ID, c)
}

// list cases
func (r *monitoringRepo) Cases(ctx context.Context, st monitoring.CaseStatus, p store.Page) ([]monitoring.Case, int, error) {
	rows, total := cut(r.cases.newest(ctx, func(c monitoring.Case) bool { return st == "" || c.Status == st }), p)
	return rows, total, nil
}
