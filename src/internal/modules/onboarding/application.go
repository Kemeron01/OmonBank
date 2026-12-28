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

type ApplicationRepository interface {
	AddDocument(ctx context.Context, d Document) error
	Documents(ctx context.Context, customerID int64) ([]Document, error)

	CreateApplication(ctx context.Context, a Application) (int64, error)
	Application(ctx context.Context, id int64) (Application, error)
	UpdateApplication(ctx context.Context, a Application) error
	CustomerApplications(ctx context.Context, customerID int64) ([]Application, error)
	Applications(ctx context.Context, status ApplicationStatus, p store.Page) ([]Application, int, error)

	AddVerification(ctx context.Context, v Verification) (int64, error)
	Verifications(ctx context.Context, applicationID int64) ([]Verification, error)
}
