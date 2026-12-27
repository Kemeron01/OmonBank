package onboarding

import (
	"context"
	"regexp"
	"strings"

	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Logins changes the email that the customer signs in with.
type Logins interface {
	ChangeEmail(ctx context.Context, userID int64, email string) error
}

type Service struct {
	customers    CustomerRepository
	applications ApplicationRepository
	logins       Logins
	tx           store.Transactor
	now          clock.Clock
}

func NewService(customers CustomerRepository, applications ApplicationRepository, logins Logins, tx store.Transactor, now clock.Clock) *Service {
	return &Service{customers: customers, applications: applications, logins: logins, tx: tx, now: now}
}

func (s *Service) today() date.Date { return date.Of(s.now()) }

// Contacts holds the new contacts of a customer. A nil field stays as it was.
type Contacts struct {
	Email   *string   `json:"email"`
	Phones  *[]string `json:"phones"`
	Address *Address  `json:"address"`
}

// ChangeContacts updates the contacts and, with the email, the login.
func (s *Service) ChangeContacts(ctx context.Context, userID, customerID int64, in Contacts) (c Customer, err error) {
	f := httpx.Fields{}
	if in.Email != nil {
		f.Email(in.Email, "email")
	}
	if in.Phones != nil {
		f.Phones(*in.Phones, "phones")
	}
	if in.Address != nil {
		in.Address.Validate(f)
	}
	if err := f.Err(); err != nil {
		return c, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if c, err = s.customers.Customer(ctx, customerID); err != nil {
			return err
		}
		if in.Email != nil && *in.Email != c.Email {
			if err := s.logins.ChangeEmail(ctx, userID, *in.Email); err != nil {
				return err
			}
			c.Email = *in.Email
		}
		if in.Phones != nil {
			c.Phones = *in.Phones
		}
		if in.Address != nil {
			c.Address = *in.Address
		}
		return s.customers.UpdateCustomer(ctx, c)
	})
	return c, err
}

// Verify saves the result of data verification. Only an open application can be verified.
func (s *Service) Verify(ctx context.Context, applicationID, employeeID int64, result VerificationResult) (v Verification, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(result, Passed, Failed), "result", "Must be passed or failed.")
	if err := f.Err(); err != nil {
		return v, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		a, err := s.applications.Application(ctx, applicationID)
		if err != nil {
			return err
		}
		if a.Status != Submitted {
			return httpx.Conflict("application_closed", "This application already has a decision.")
		}
		v = Verification{ApplicationID: applicationID, Result: result, VerifiedAt: s.now(), EmployeeID: employeeID}
		v.ID, err = s.applications.AddVerification(ctx, v)
		return err
	})
	return v, err
}

var documentNo = regexp.MustCompile(`^[A-Z0-9-]{4,30}$`)

// AddDocument saves a document that fits the type of the customer.
func (s *Service) AddDocument(ctx context.Context, customerID int64, d Document) (Document, error) {
	c, err := s.customers.Customer(ctx, customerID)
	if err != nil {
		return d, err
	}
	d.CustomerID = customerID
	d.Number = strings.ToUpper(strings.TrimSpace(d.Number))
	f := httpx.Fields{}
	f.Check(documentNo.MatchString(d.Number), "document_no", "Must have from 4 to 30 letters and digits.")
	if c.Type == Corporate {
		f.Check(d.Type == CompanyCertificate, "type", "A company needs a company_certificate.")
	} else {
		f.Check(httpx.In(d.Type, Passport, IDCard), "type", "Must be a passport or an id_card.")
	}
	f.Check(d.ExpiryDate.After(s.today()), "expiry_date", "The document has expired.")
	if err := f.Err(); err != nil {
		return d, err
	}
	return d, s.applications.AddDocument(ctx, d)
}

// Submit sends the data of a customer to the bank for checking. A rejected
// customer may try again.
func (s *Service) Submit(ctx context.Context, customerID int64, channel string) (a Application, err error) {
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		c, err := s.customers.Customer(ctx, customerID)
		if err != nil {
			return err
		}
		if c.Status == CustomerBlocked {
			return httpx.Forbidden("customer_blocked", "Please contact the bank.")
		}
		mine, err := s.applications.CustomerApplications(ctx, customerID)
		if err != nil {
			return err
		}
		for _, old := range mine {
			if old.Status != Rejected {
				return ErrApplicationExists
			}
		}
		docs, err := s.applications.Documents(ctx, customerID)
		if err != nil {
			return err
		}
		valid := false
		for _, d := range docs {
			valid = valid || d.ExpiryDate.After(s.today())
		}
		if !valid {
			return httpx.Conflict("documents_required", "Add a valid identity document first.")
		}
		if c.Status != CustomerPending {
			c.Status = CustomerPending
			if err := s.customers.UpdateCustomer(ctx, c); err != nil {
				return err
			}
		}
		a = Application{CustomerID: customerID, Channel: channel, SubmittedAt: s.now(), Status: Submitted}
		a.ID, err = s.applications.CreateApplication(ctx, a)
		return err
	})
	return a, err
}
