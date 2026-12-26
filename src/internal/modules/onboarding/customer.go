// Package onboarding is the Customer Onboarding department: it registers
// individual and corporate customers, keeps their data and documents, and sends
// verified applications to Compliance.
package onboarding

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type CustomerType string

const (
	Individual CustomerType = "individual"
	Corporate  CustomerType = "corporate"
)

type CustomerStatus string

const (
	CustomerPending  CustomerStatus = "pending"
	CustomerActive   CustomerStatus = "active"
	CustomerRejected CustomerStatus = "rejected"
	CustomerBlocked  CustomerStatus = "blocked"
)

type RiskRating string

const (
	RiskLow    RiskRating = "low"
	RiskMedium RiskRating = "medium"
	RiskHigh   RiskRating = "high"
)

type Address struct {
	Street string `json:"street"`
	City   string `json:"city"`
	Zip    string `json:"zip"`
}

// Profile is the part of a customer that is known at registration.
// The customer is a supertype: a person has a name, a company has owners.
type Profile struct {
	Type    CustomerType `json:"type"`
	Email   string       `json:"email"`
	Phones  []string     `json:"phones"`
	Address Address      `json:"address"`

	FirstName string     `json:"first_name,omitempty"`
	LastName  string     `json:"last_name,omitempty"`
	BirthDate *date.Date `json:"birth_date,omitempty"`

	CompanyName    string   `json:"company_name,omitempty"`
	RegistrationNo string   `json:"registration_no,omitempty"`
	Owners         []string `json:"owners,omitempty"`
}

type Customer struct {
	ID int64 `json:"customer_id,string"`
	Profile
	Status     CustomerStatus `json:"status"`
	RiskRating *RiskRating    `json:"-"` // for staff only, see CustomerForStaff
}

// DisplayName is the name to show in the header of the application.
func (c Customer) DisplayName() string {
	if c.Type == Corporate {
		return c.CompanyName
	}
	return c.FirstName + " " + c.LastName
}

// Validate cleans the profile and checks it against the type of the customer.
func (p *Profile) Validate(f httpx.Fields, today date.Date) {
	f.Email(&p.Email, "email")
	f.Phones(p.Phones, "phones")
	p.Address.Validate(f)
	switch p.Type {
	case Individual:
		f.Text(&p.FirstName, "first_name", 100)
		f.Text(&p.LastName, "last_name", 100)
		f.Check(p.BirthDate != nil && p.BirthDate.Before(today), "birth_date", "Must be a date in the past.")
		f.Check(p.CompanyName == "", "company_name", "Is only for a corporate customer.")
		f.Check(p.RegistrationNo == "", "registration_no", "Is only for a corporate customer.")
		f.Check(len(p.Owners) == 0, "owners", "Is only for a corporate customer.")
	case Corporate:
		f.Text(&p.CompanyName, "company_name", 200)
		f.Text(&p.RegistrationNo, "registration_no", 50)
		f.Check(len(p.Owners) >= 1 && len(p.Owners) <= 20, "owners", "Must have from 1 to 20 owners.")
		for i := range p.Owners {
			f.Text(&p.Owners[i], "owners", 200)
		}
		f.Check(p.FirstName == "", "first_name", "Is only for an individual customer.")
		f.Check(p.LastName == "", "last_name", "Is only for an individual customer.")
		f.Check(p.BirthDate == nil, "birth_date", "Is only for an individual customer.")
	default:
		f.Check(false, "type", "Must be individual or corporate.")
	}
}

func (a *Address) Validate(f httpx.Fields) {
	f.Text(&a.Street, "address.street", 200)
	f.Text(&a.City, "address.city", 100)
	f.Text(&a.Zip, "address.zip", 20)
}

// CustomerFilter selects customers for the staff. Empty fields are ignored.
type CustomerFilter struct {
	Search     string // a part of a name, company name or email
	Status     CustomerStatus
	RiskRating RiskRating
}

// CustomerRepository keeps customers.
//
// DB: tables customer, individual, corporate, customer_phone and corporate_owner.
type CustomerRepository interface {
	// CreateCustomer saves a new customer and returns the new id.
	//
	// DB: INSERT into customer, then into individual or corporate, then the phones
	// and owners. All in the transaction from ctx.
	CreateCustomer(ctx context.Context, c Customer) (int64, error)

	// Customer returns one customer with phones and owners.
	//
	// DB: inside a transaction add FOR UPDATE, because the caller changes the row.
	Customer(ctx context.Context, id int64) (Customer, error)

	// UpdateCustomer replaces the data of a customer.
	//
	// DB: phones are easiest to update with DELETE and INSERT.
	UpdateCustomer(ctx context.Context, c Customer) error

	// Customers returns one page and the total.
	//
	// DB: escape % and _ in Search before you use it in LIKE.
	Customers(ctx context.Context, f CustomerFilter, p store.Page) ([]Customer, int, error)
}
