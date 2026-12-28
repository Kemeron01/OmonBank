package mysql

import (
	"context"
	"database/sql"
	"strings"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type customerRepo struct{ *DB }

const (
	customerColumns = `SELECT c.customer_id, c.customer_type, c.email, c.street, c.city, c.zip_code, c.customer_status, c.risk_rating,
		i.first_name, i.last_name, i.birth_date, co.company_name, co.registration_no `
	customerFrom = `FROM customer c
		LEFT JOIN individual i ON i.customer_id = c.customer_id
		LEFT JOIN corporate co ON co.customer_id = c.customer_id `
)

// read customer
func scanCustomer(s scanner) (c onboarding.Customer, err error) {
	var first, last, company, registration sql.NullString
	var born sql.NullTime
	err = s.Scan(&c.ID, &c.Type, &c.Email, &c.Address.Street, &c.Address.City, &c.Address.Zip, &c.Status, &c.RiskRating,
		&first, &last, &born, &company, &registration)
	c.FirstName, c.LastName, c.CompanyName, c.RegistrationNo = first.String, last.String, company.String, registration.String
	if born.Valid {
		d := date.Of(born.Time)
		c.BirthDate = &d
	}
	return c, err
}

// load lists
func (r customerRepo) lists(ctx context.Context, c *onboarding.Customer) (err error) {
	if c.Phones, err = many(ctx, r.DB, scanString, `SELECT phone FROM customer_phone WHERE customer_id = ? ORDER BY phone`, c.ID); err != nil {
		return err
	}
	if c.Type == onboarding.Corporate {
		c.Owners, err = many(ctx, r.DB, scanString, `SELECT owner_name FROM corporate_owner WHERE customer_id = ? ORDER BY owner_name`, c.ID)
	}
	return err
}

// save phones
func (r customerRepo) savePhones(ctx context.Context, c onboarding.Customer) error {
	for _, phone := range c.Phones {
		if err := r.exec(ctx, `INSERT INTO customer_phone (customer_id, phone) VALUES (?, ?)`, c.ID, phone); err != nil {
			return err
		}
	}
	return nil
}

// create customer
func (r customerRepo) CreateCustomer(ctx context.Context, c onboarding.Customer) (int64, error) {
	err := r.InTx(ctx, func(ctx context.Context) (err error) {
		c.ID, err = r.insert(ctx, `
			INSERT INTO customer (customer_type, email, street, city, zip_code, customer_status, risk_rating) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			c.Type, c.Email, c.Address.Street, c.Address.City, c.Address.Zip, c.Status, c.RiskRating)
		if err != nil {
			return err
		}
		if c.Type == onboarding.Individual {
			err = r.exec(ctx, `INSERT INTO individual (customer_id, first_name, last_name, birth_date) VALUES (?, ?, ?, ?)`,
				c.ID, c.FirstName, c.LastName, c.BirthDate.String())
		} else {
			err = r.exec(ctx, `INSERT INTO corporate (customer_id, company_name, registration_no) VALUES (?, ?, ?)`,
				c.ID, c.CompanyName, c.RegistrationNo)
		}
		if err != nil {
			return err
		}
		for _, owner := range c.Owners {
			if err := r.exec(ctx, `INSERT INTO corporate_owner (customer_id, owner_name) VALUES (?, ?)
				ON DUPLICATE KEY UPDATE owner_name = owner_name`, c.ID, owner); err != nil {
				return err
			}
		}
		return r.savePhones(ctx, c)
	})
	return c.ID, err
}

// find customer
func (r customerRepo) Customer(ctx context.Context, id int64) (onboarding.Customer, error) {
	c, err := one(ctx, r.DB, scanCustomer, customerColumns+customerFrom+`WHERE c.customer_id = ?`+lock(ctx, "c"), id)
	if err != nil {
		return c, err
	}
	return c, r.lists(ctx, &c)
}

// update customer
func (r customerRepo) UpdateCustomer(ctx context.Context, c onboarding.Customer) error {
	return r.InTx(ctx, func(ctx context.Context) error {
		if err := r.update(ctx, `
			UPDATE customer SET email = ?, street = ?, city = ?, zip_code = ?, customer_status = ?, risk_rating = ? WHERE customer_id = ?`,
			c.Email, c.Address.Street, c.Address.City, c.Address.Zip, c.Status, c.RiskRating, c.ID); err != nil {
			return err
		}
		if err := r.exec(ctx, `DELETE FROM customer_phone WHERE customer_id = ?`, c.ID); err != nil {
			return err
		}
		return r.savePhones(ctx, c)
	})
}

var likeEscape = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// list customers
func (r customerRepo) Customers(ctx context.Context, f onboarding.CustomerFilter, p store.Page) ([]onboarding.Customer, int, error) {
	like := "%" + likeEscape.Replace(f.Search) + "%"
	list, total, err := paged(ctx, r.DB, scanCustomer, customerColumns, customerFrom+`
		WHERE (c.email LIKE ? OR CONCAT(i.first_name, ' ', i.last_name) LIKE ? OR co.company_name LIKE ?)
		  AND (? = '' OR c.customer_status = ?) AND (? = '' OR c.risk_rating = ?)`, `c.customer_id DESC`, p,
		like, like, like, f.Status, f.Status, f.RiskRating, f.RiskRating)
	for i := range list {
		if err == nil {
			err = r.lists(ctx, &list[i])
		}
	}
	return list, total, err
}

type applicationRepo struct{ *DB }

// add document
func (r applicationRepo) AddDocument(ctx context.Context, d onboarding.Document) error {
	err := r.exec(ctx, `INSERT INTO identity_document (customer_id, document_no, document_type, expiry_date) VALUES (?, ?, ?, ?)`,
		d.CustomerID, d.Number, d.Type, d.ExpiryDate.String())
	if isError(err, errDuplicate) {
		return onboarding.ErrDocumentExists
	}
	return err
}

// list documents
func (r applicationRepo) Documents(ctx context.Context, customerID int64) ([]onboarding.Document, error) {
	return many(ctx, r.DB, func(s scanner) (d onboarding.Document, err error) {
		var expiry time.Time
		err = s.Scan(&d.CustomerID, &d.Number, &d.Type, &expiry)
		d.ExpiryDate = date.Of(expiry)
		return d, err
	}, `SELECT customer_id, document_no, document_type, expiry_date FROM identity_document WHERE customer_id = ? ORDER BY document_no`, customerID)
}

const (
	applicationColumns = `SELECT a.application_id, a.customer_id, a.channel, a.submitted_at, a.application_status `
	applicationFrom    = `FROM registration_application a `
)

// read application
func scanApplication(s scanner) (a onboarding.Application, err error) {
	return a, s.Scan(&a.ID, &a.CustomerID, &a.Channel, &a.SubmittedAt, &a.Status)
}

// create application
func (r applicationRepo) CreateApplication(ctx context.Context, a onboarding.Application) (int64, error) {
	return r.insert(ctx, `INSERT INTO registration_application (customer_id, channel, submitted_at, application_status) VALUES (?, ?, ?, ?)`,
		a.CustomerID, a.Channel, a.SubmittedAt, a.Status)
}

// find application
func (r applicationRepo) Application(ctx context.Context, id int64) (onboarding.Application, error) {
	return one(ctx, r.DB, scanApplication, applicationColumns+applicationFrom+`WHERE a.application_id = ?`+lock(ctx, "a"), id)
}

// update application
func (r applicationRepo) UpdateApplication(ctx context.Context, a onboarding.Application) error {
	return r.update(ctx, `UPDATE registration_application SET application_status = ? WHERE application_id = ?`, a.Status, a.ID)
}

// list applications
func (r applicationRepo) CustomerApplications(ctx context.Context, customerID int64) ([]onboarding.Application, error) {
	return many(ctx, r.DB, scanApplication, applicationColumns+applicationFrom+`WHERE a.customer_id = ? ORDER BY a.application_id DESC`, customerID)
}

// list applications
func (r applicationRepo) Applications(ctx context.Context, status onboarding.ApplicationStatus, p store.Page) ([]onboarding.Application, int, error) {
	return paged(ctx, r.DB, scanApplication, applicationColumns, applicationFrom+`WHERE (? = '' OR a.application_status = ?)`, `a.application_id`, p, status, status)
}

// add verification
func (r applicationRepo) AddVerification(ctx context.Context, v onboarding.Verification) (int64, error) {
	return r.insert(ctx, `INSERT INTO verification_record (application_id, employee_id, verification_result, verified_at) VALUES (?, ?, ?, ?)`,
		v.ApplicationID, v.EmployeeID, v.Result, v.VerifiedAt)
}

// list verifications
func (r applicationRepo) Verifications(ctx context.Context, applicationID int64) ([]onboarding.Verification, error) {
	return many(ctx, r.DB, func(s scanner) (v onboarding.Verification, err error) {
		return v, s.Scan(&v.ID, &v.ApplicationID, &v.EmployeeID, &v.Result, &v.VerifiedAt)
	}, `SELECT verification_id, application_id, employee_id, verification_result, verified_at
		FROM verification_record WHERE application_id = ? ORDER BY verification_id`, applicationID)
}
