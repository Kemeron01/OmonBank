package mysql

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/modules/monitoring"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type monitoringRepo struct{ *DB }

const selectRule = `SELECT r.rule_id, r.rule_type, r.max_value FROM monitoring_rule r `

// read rule
func scanRule(s scanner) (x monitoring.Rule, err error) {
	return x, s.Scan(&x.ID, &x.Type, &x.MaxValue)
}

// list rules
func (r monitoringRepo) Rules(ctx context.Context) ([]monitoring.Rule, error) {
	return many(ctx, r.DB, scanRule, selectRule+`ORDER BY r.rule_id`)
}

// find rule
func (r monitoringRepo) Rule(ctx context.Context, id int64) (monitoring.Rule, error) {
	return one(ctx, r.DB, scanRule, selectRule+`WHERE r.rule_id = ?`+lock(ctx, "r"), id)
}

// create rule
func (r monitoringRepo) CreateRule(ctx context.Context, x monitoring.Rule) (int64, error) {
	return r.insert(ctx, `INSERT INTO monitoring_rule (rule_type, max_value) VALUES (?, ?)`, x.Type, x.MaxValue)
}

// update rule
func (r monitoringRepo) UpdateRule(ctx context.Context, x monitoring.Rule) error {
	return r.update(ctx, `UPDATE monitoring_rule SET max_value = ? WHERE rule_id = ?`, x.MaxValue, x.ID)
}

const alertColumns = `SELECT f.alert_id, f.transaction_id, f.rule_id, f.case_id, f.alert_level, f.created_at `

// read alert
func scanAlert(s scanner) (a monitoring.Alert, err error) {
	return a, s.Scan(&a.ID, &a.TransactionID, &a.RuleID, &a.CaseID, &a.Level, &a.CreatedAt)
}

// create alert
func (r monitoringRepo) CreateAlert(ctx context.Context, a monitoring.Alert) (int64, error) {
	return r.insert(ctx, `INSERT INTO fraud_alert (transaction_id, rule_id, case_id, alert_level, created_at) VALUES (?, ?, ?, ?, ?)`,
		a.TransactionID, a.RuleID, a.CaseID, a.Level, a.CreatedAt)
}

// find alert
func (r monitoringRepo) Alert(ctx context.Context, id int64) (monitoring.Alert, error) {
	return one(ctx, r.DB, scanAlert, alertColumns+`FROM fraud_alert f WHERE f.alert_id = ?`+lock(ctx, "f"), id)
}

// update alert
func (r monitoringRepo) UpdateAlert(ctx context.Context, a monitoring.Alert) error {
	return r.update(ctx, `UPDATE fraud_alert SET case_id = ? WHERE alert_id = ?`, a.CaseID, a.ID)
}

// list alerts
func (r monitoringRepo) Alerts(ctx context.Context, f monitoring.AlertFilter, p store.Page) ([]monitoring.Alert, int, error) {
	from := `FROM fraud_alert f WHERE (? = '' OR f.alert_level = ?) AND (? = 0 OR f.case_id = ?) AND (? = 0 OR f.transaction_id = ?)`
	if f.HasCase != nil && *f.HasCase {
		from += ` AND f.case_id IS NOT NULL`
	} else if f.HasCase != nil {
		from += ` AND f.case_id IS NULL`
	}
	return paged(ctx, r.DB, scanAlert, alertColumns, from, `f.alert_id DESC`, p, f.Level, f.Level, f.CaseID, f.CaseID, f.TransactionID, f.TransactionID)
}

const caseColumns = `SELECT c.case_id, c.employee_id, c.case_status, c.case_decision `

// read case
func scanCase(s scanner) (c monitoring.Case, err error) {
	return c, s.Scan(&c.ID, &c.EmployeeID, &c.Status, &c.Decision)
}

// create case
func (r monitoringRepo) CreateCase(ctx context.Context, c monitoring.Case) (int64, error) {
	return r.insert(ctx, `INSERT INTO investigation_case (employee_id, case_status, case_decision) VALUES (?, ?, ?)`, c.EmployeeID, c.Status, c.Decision)
}

// find case
func (r monitoringRepo) Case(ctx context.Context, id int64) (monitoring.Case, error) {
	return one(ctx, r.DB, scanCase, caseColumns+`FROM investigation_case c WHERE c.case_id = ?`+lock(ctx, "c"), id)
}

// update case
func (r monitoringRepo) UpdateCase(ctx context.Context, c monitoring.Case) error {
	return r.update(ctx, `UPDATE investigation_case SET case_status = ?, case_decision = ? WHERE case_id = ?`, c.Status, c.Decision, c.ID)
}

// list cases
func (r monitoringRepo) Cases(ctx context.Context, status monitoring.CaseStatus, p store.Page) ([]monitoring.Case, int, error) {
	return paged(ctx, r.DB, scanCase, caseColumns, `FROM investigation_case c WHERE (? = '' OR c.case_status = ?)`, `c.case_id DESC`, p, status, status)
}
