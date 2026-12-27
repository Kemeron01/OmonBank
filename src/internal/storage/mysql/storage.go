package mysql

import "github.com/Kemeron01/OmonBank/src/internal/app"

// Storage gives the application all repositories. The compiler checks here that
// no method is missing.
func (d *DB) Storage() app.Storage {
	return app.Storage{
		Ping:         d.Ping,
		Tx:           d,
		Auth:         authRepo{d},
		Customers:    customerRepo{d},
		Applications: applicationRepo{d},
		Staff:        staffRepo{d},
		Compliance:   complianceRepo{d},
		Ledger:       ledgerRepo{d},
		Treasury:     treasuryRepo{d},
		Idempotency:  idemRepo{d},
		Payments:     paymentRepo{d},
		Monitoring:   monitoringRepo{d},
		Cards:        cardRepo{d},
		Loans:        loanRepo{d},
	}
}
