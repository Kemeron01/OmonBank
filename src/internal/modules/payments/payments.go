// Package payments is the Payments and Settlement department: transfers inside
// Omon Bank and to other banks.
package payments

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Instruction is the order of a customer to move money.
type Instruction struct {
	ID            int64                      `json:"payment_id,string"`
	From          string                     `json:"from_account_no"`
	Type          corebank.TransactionType   `json:"type"` // inner or outer
	To            string                     `json:"to_account_no"`
	BankName      string                     `json:"bank_name,omitempty"`
	Amount        int64                      `json:"amount"`
	Purpose       string                     `json:"purpose"`
	Status        corebank.TransactionStatus `json:"status"`
	TransactionID *int64                     `json:"transaction_id,string"`
	CreatedAt     time.Time                  `json:"created_at"`
	CustomerID    int64                      `json:"-"` // the owner of From
}

type Filter struct {
	CustomerID int64 // 0 means all
	Status     corebank.TransactionStatus
}

// Repository keeps payment instructions.
//
// DB: table payment_instruction. Extra columns that are not in the ERD:
// to_account_no, type, bank_name, transaction_id, created_at. CustomerID is not
// a column: take it from JOIN account ON account.account_no = from_account_no.
type Repository interface {
	CreateInstruction(ctx context.Context, i Instruction) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Instruction(ctx context.Context, id int64) (Instruction, error)
	UpdateInstruction(ctx context.Context, i Instruction) error
	// Instructions returns the newest first.
	Instructions(ctx context.Context, f Filter, p store.Page) ([]Instruction, int, error)
}

// Exchange converts money between currencies.
type Exchange interface {
	Convert(ctx context.Context, from, to string, amount int64) (out int64, rate string, err error)
}

type Service struct {
	repo     Repository
	ledger   *corebank.Service
	exchange Exchange
	tx       store.Transactor
	now      clock.Clock
}

func NewService(repo Repository, ledger *corebank.Service, exchange Exchange, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, ledger: ledger, exchange: exchange, tx: tx, now: now}
}

// Order is a request to send money.
type Order struct {
	From     string                   `json:"from_account_no"`
	Type     corebank.TransactionType `json:"type"`
	To       string                   `json:"to_account_no"`
	BankName string                   `json:"bank_name"`
	Amount   int64                    `json:"amount"`
	Purpose  string                   `json:"purpose"`
}

var outsideAccount = regexp.MustCompile(`^[A-Z0-9]{8,34}$`)

func (o *Order) validate(f httpx.Fields) {
	corebank.CheckAmount(f, o.Amount, "amount")
	o.To, o.Purpose, o.BankName = strings.TrimSpace(o.To), strings.TrimSpace(o.Purpose), strings.TrimSpace(o.BankName)
	f.Check(len([]rune(o.Purpose)) <= 200, "purpose", "Is too long.")
	switch o.Type {
	case corebank.Inner:
		f.Check(o.BankName == "", "bank_name", "Is only for a transfer to another bank.")
		f.Check(o.To != "", "to_account_no", "Is required.")
		f.Check(o.To != o.From, "to_account_no", "Must be another account.")
	case corebank.Outer:
		f.Text(&o.BankName, "bank_name", 100)
		f.Check(outsideAccount.MatchString(o.To), "to_account_no", "Must have from 8 to 34 capital letters and digits.")
	default:
		f.Check(false, "type", "Must be inner or outer.")
	}
}

// Send checks an order and moves the money, or holds it if Transaction
// Monitoring finds it suspicious.
func (s *Service) Send(ctx context.Context, customerID int64, o Order) (i Instruction, err error) {
	f := httpx.Fields{}
	o.validate(f)
	if err := f.Err(); err != nil {
		return i, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		from, err := s.ledger.Own(ctx, customerID, o.From)
		if err != nil {
			return err
		}
		i = Instruction{From: o.From, Type: o.Type, To: o.To, BankName: o.BankName, Amount: o.Amount, Purpose: o.Purpose, Status: corebank.Pending, CreatedAt: s.now(), CustomerID: customerID}
		moves, err := s.moves(ctx, i, from.Currency)
		if err != nil {
			return err
		}
		if i.ID, err = s.repo.CreateInstruction(ctx, i); err != nil {
			return err
		}
		t := corebank.Transaction{Type: i.Type, Amount: i.Amount, Currency: from.Currency, Description: i.Purpose, AccountNo: i.From, PaymentID: &i.ID}
		if t.Description == "" {
			t.Description = "Transfer"
		}
		if t, err = s.ledger.Execute(ctx, t, moves...); err != nil {
			return err
		}
		i.TransactionID, i.Status = &t.ID, t.Status
		return s.repo.UpdateInstruction(ctx, i)
	})
	return i, err
}

// receiver finds the account of an inner transfer.
func (s *Service) receiver(ctx context.Context, no string) (corebank.Account, error) {
	a, err := s.ledger.Find(ctx, no)
	if errors.Is(err, store.ErrNotFound) {
		err = httpx.Fields{"to_account_no": "There is no such account."}.Err()
	}
	if err == nil && a.Status != corebank.Active {
		err = httpx.Conflict("receiver_not_active", "The receiver cannot get money now.")
	}
	return a, err
}

// moves plans the ledger entries of a transfer.
func (s *Service) moves(ctx context.Context, i Instruction, currency string) ([]corebank.Move, error) {
	if i.Type == corebank.Outer {
		// The External Payment Network is simulated: the money goes to the
		// clearing account of the bank.
		clearing, err := s.ledger.Internal(ctx, corebank.Clearing, currency)
		return []corebank.Move{{From: i.From, To: clearing, Amount: i.Amount}}, err
	}
	to, err := s.receiver(ctx, i.To)
	if err != nil {
		return nil, err
	}
	if to.Currency == currency {
		return []corebank.Move{{From: i.From, To: i.To, Amount: i.Amount}}, nil
	}
	out, _, err := s.convert(ctx, currency, to.Currency, i.Amount)
	if err != nil {
		return nil, err
	}
	bought, err := s.ledger.Internal(ctx, corebank.Exchange, currency)
	if err != nil {
		return nil, err
	}
	sold, err := s.ledger.Internal(ctx, corebank.Exchange, to.Currency)
	return []corebank.Move{{From: i.From, To: bought, Amount: i.Amount}, {From: sold, To: i.To, Amount: out}}, err
}

func (s *Service) convert(ctx context.Context, from, to string, amount int64) (int64, string, error) {
	out, rate, err := s.exchange.Convert(ctx, from, to, amount)
	if err != nil {
		return 0, "", err
	}
	f := httpx.Fields{}
	f.Check(out > 0, "amount", "Is too small for this exchange.")
	f.Check(out <= corebank.MaxAmount, "amount", "Is too large.")
	return out, rate, f.Err()
}

// Quote shows how much the receiver of an inner transfer gets.
type Quote struct {
	Amount           int64   `json:"amount"`
	Currency         string  `json:"currency_code"`
	ReceiverAmount   int64   `json:"receiver_amount"`
	ReceiverCurrency string  `json:"receiver_currency_code"`
	Rate             *string `json:"rate"`
}

func (s *Service) Preview(ctx context.Context, customerID int64, fromNo, toNo string, amount int64) (q Quote, err error) {
	f := httpx.Fields{}
	corebank.CheckAmount(f, amount, "amount")
	f.Check(fromNo != toNo, "to_account_no", "Must be another account.")
	if err := f.Err(); err != nil {
		return q, err
	}
	from, err := s.ledger.Own(ctx, customerID, fromNo)
	if err != nil {
		return q, err
	}
	to, err := s.receiver(ctx, toNo)
	if err != nil {
		return q, err
	}
	out, rate, err := s.convert(ctx, from.Currency, to.Currency, amount)
	q = Quote{Amount: amount, Currency: from.Currency, ReceiverAmount: out, ReceiverCurrency: to.Currency}
	if rate != "" {
		q.Rate = &rate
	}
	return q, err
}

// Own returns a payment only if it belongs to the customer.
func (s *Service) Own(ctx context.Context, customerID, id int64) (Instruction, error) {
	i, err := s.repo.Instruction(ctx, id)
	if err == nil && i.CustomerID != customerID {
		err = store.ErrNotFound
	}
	return i, err
}

// Cancel stops a payment that is still on hold.
func (s *Service) Cancel(ctx context.Context, customerID, id int64) (i Instruction, err error) {
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if i, err = s.Own(ctx, customerID, id); err != nil {
			return err
		}
		switch i.Status {
		case corebank.Cancelled:
			return nil
		case corebank.Held:
			i.Status = corebank.Cancelled
			if err := s.ledger.Cancel(ctx, *i.TransactionID); err != nil {
				return err
			}
			return s.repo.UpdateInstruction(ctx, i)
		default:
			return corebank.ErrNotHeld
		}
	})
	return i, err
}

// Release sends a held payment after the decision of an analyst. An exchange
// uses the rate of this moment.
func (s *Service) Release(ctx context.Context, t corebank.Transaction) error {
	i, err := s.repo.Instruction(ctx, *t.PaymentID)
	if err != nil {
		return err
	}
	moves, err := s.moves(ctx, i, t.Currency)
	if err != nil {
		return err
	}
	if err := s.ledger.Complete(ctx, t.ID, moves...); err != nil {
		return err
	}
	i.Status = corebank.Completed
	return s.repo.UpdateInstruction(ctx, i)
}

// Block cancels a held payment after the decision of an analyst.
func (s *Service) Block(ctx context.Context, t corebank.Transaction) error {
	i, err := s.repo.Instruction(ctx, *t.PaymentID)
	if err != nil {
		return err
	}
	if err := s.ledger.Cancel(ctx, t.ID); err != nil {
		return err
	}
	i.Status = corebank.Cancelled
	return s.repo.UpdateInstruction(ctx, i)
}
