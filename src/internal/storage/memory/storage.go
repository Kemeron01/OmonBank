package memory

import "github.com/Kemeron01/OmonBank/src/internal/app"

// New returns an empty storage.
func New() app.Storage {
	db := newDB()
	return app.Storage{
		Tx:           db,
		Auth:         newAuthRepo(db),
		Customers:    newCustomerRepo(db),
		Applications: newApplicationRepo(db),
		Compliance:   newComplianceRepo(db),
		Ledger:       newLedgerRepo(db),
		Treasury:     newTreasuryRepo(db),
		Idempotency:  newIdemRepo(db),
		Payments:     newPaymentRepo(db),
		Monitoring:   newMonitoringRepo(db),
		Cards:        newCardRepo(db),
		Loans:        newLoanRepo(db),
		Staff:        newStaffRepo(db),
	}
}
