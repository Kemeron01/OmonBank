package mysql

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/modules/compliance"
)

type complianceRepo struct{ *DB }

// list watchlists
func (r complianceRepo) Watchlists(ctx context.Context) ([]compliance.Watchlist, error) {
	return many(ctx, r.DB, func(s scanner) (l compliance.Watchlist, err error) {
		return l, s.Scan(&l.ID, &l.Name, &l.Type)
	}, `SELECT list_id, list_name, list_type FROM watchlist ORDER BY list_id`)
}

// create watchlist
func (r complianceRepo) CreateWatchlist(ctx context.Context, l compliance.Watchlist) error {
	return r.exec(ctx, `INSERT INTO watchlist (list_name, list_type) VALUES (?, ?)`, l.Name, l.Type)
}

// save screening
func (r complianceRepo) SaveScreening(ctx context.Context, s compliance.Screening) error {
	return r.exec(ctx, `
		INSERT INTO screens (employee_id, customer_id, list_id, screened_at, screening_result) VALUES (?, ?, ?, ?, ?) AS new
		ON DUPLICATE KEY UPDATE screened_at = new.screened_at, screening_result = new.screening_result`,
		s.EmployeeID, s.CustomerID, s.ListID, s.ScreenedAt, s.Result)
}

// list screenings
func (r complianceRepo) Screenings(ctx context.Context, customerID int64) ([]compliance.Screening, error) {
	return many(ctx, r.DB, func(s scanner) (x compliance.Screening, err error) {
		return x, s.Scan(&x.CustomerID, &x.ListID, &x.ListName, &x.Result, &x.ScreenedAt, &x.EmployeeID)
	}, `SELECT s.customer_id, s.list_id, w.list_name, s.screening_result, s.screened_at, s.employee_id
		FROM screens s JOIN watchlist w ON w.list_id = s.list_id
		WHERE s.customer_id = ? ORDER BY s.screened_at, s.list_id, s.employee_id`, customerID)
}

// create check
func (r complianceRepo) CreateCheck(ctx context.Context, c compliance.Check) (int64, error) {
	return r.insert(ctx, `INSERT INTO compliance_check (application_id, employee_id, check_type, check_result, checked_at) VALUES (?, ?, ?, ?, ?)`,
		c.ApplicationID, c.EmployeeID, c.Type, c.Result, c.CheckedAt)
}

// find check
func (r complianceRepo) CheckOf(ctx context.Context, applicationID int64) (compliance.Check, error) {
	return one(ctx, r.DB, func(s scanner) (c compliance.Check, err error) {
		return c, s.Scan(&c.ID, &c.ApplicationID, &c.EmployeeID, &c.Type, &c.Result, &c.CheckedAt)
	}, `SELECT check_id, application_id, employee_id, check_type, check_result, checked_at FROM compliance_check WHERE application_id = ?`, applicationID)
}
