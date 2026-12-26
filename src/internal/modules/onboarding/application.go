package onboarding

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type DocumentType string

const (
	Passport           DocumentType = "passport"
	IDCard             DocumentType = "id_card"
	CompanyCertificate DocumentType = "company_certificate"
)

// Document is identified by the customer and the number together (a weak entity).
type Document struct {
	CustomerID int64        `json:"-"`
	Number     string       `json:"document_no"`
	Type       DocumentType `json:"type"`
	ExpiryDate date.Date    `json:"expiry_date"`
}

type ApplicationStatus string

const (
	Submitted ApplicationStatus = "submitted"
	Approved  ApplicationStatus = "approved"
	Rejected  ApplicationStatus = "rejected"
)

type Application struct {
	ID          int64             `json:"application_id,string"`
	CustomerID  int64             `json:"customer_id,string"`
	Channel     string            `json:"channel"`
	SubmittedAt time.Time         `json:"submitted_at"`
	Status      ApplicationStatus `json:"status"`
}

type VerificationResult string

const (
	Passed VerificationResult = "passed"
	Failed VerificationResult = "failed"
)

// Verification is the result of data verification by an onboarding employee.
type Verification struct {
	ID            int64              `json:"verification_id,string"`
	ApplicationID int64              `json:"-"`
	Result        VerificationResult `json:"result"`
	VerifiedAt    time.Time          `json:"verified_at"`
	EmployeeID    int64              `json:"employee_id,string"`
}

var (
	ErrDocumentExists    = httpx.Conflict("document_exists", "This document is already saved.")
	ErrApplicationExists = httpx.Conflict("application_exists", "You already have an application.")
)

// ApplicationRepository keeps documents, applications and verifications.
//
// DB: tables identity_document, registration_application and verification_record.
type ApplicationRepository interface {
	// AddDocument returns ErrDocumentExists for a repeated number.
	//
	// DB: PRIMARY KEY (customer_id, document_no); MySQL error 1062 is ErrDocumentExists.
	AddDocument(ctx context.Context, d Document) error
	Documents(ctx context.Context, customerID int64) ([]Document, error)

	CreateApplication(ctx context.Context, a Application) (int64, error)
	// Application returns one application.
	//
	// DB: inside a transaction add FOR UPDATE.
	Application(ctx context.Context, id int64) (Application, error)
	UpdateApplication(ctx context.Context, a Application) error
	// CustomerApplications returns the newest first.
	CustomerApplications(ctx context.Context, customerID int64) ([]Application, error)
	// Applications returns the queue, the oldest first. An empty status means all.
	Applications(ctx context.Context, status ApplicationStatus, p store.Page) ([]Application, int, error)

	AddVerification(ctx context.Context, v Verification) (int64, error)
	// Verifications returns the oldest first.
	Verifications(ctx context.Context, applicationID int64) ([]Verification, error)
}
