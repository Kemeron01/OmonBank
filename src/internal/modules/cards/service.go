package cards

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const validYears = 3

type Service struct {
	repo   Repository
	ledger *corebank.Service
	tx     store.Transactor
	now    clock.Clock
}

func NewService(repo Repository, ledger *corebank.Service, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, ledger: ledger, tx: tx, now: now}
}

// show hides an old status of a card that has expired.
func (s *Service) show(c Card) Card {
	if c.Status != Blocked && c.ExpiryDate.Before(date.Of(s.now())) {
		c.Status = Expired
	}
	c.Limits = httpx.NonNil(c.Limits)
	return c
}

func (s *Service) Card(ctx context.Context, id int64) (Card, error) {
	c, err := s.repo.Card(ctx, id)
	return s.show(c), err
}

// Own returns a card only if it belongs to the customer.
func (s *Service) Own(ctx context.Context, customerID, id int64) (Card, error) {
	c, err := s.Card(ctx, id)
	if err == nil && c.CustomerID != customerID {
		err = store.ErrNotFound
	}
	return c, err
}

func (s *Service) Mine(ctx context.Context, customerID int64) ([]Card, error) {
	list, err := s.repo.CustomerCards(ctx, customerID)
	for i := range list {
		list[i] = s.show(list[i])
	}
	return list, err
}

// Ask saves a request for a new card or for a replacement.
func (s *Service) Ask(ctx context.Context, customerID int64, r Request) (Request, error) {
	f := httpx.Fields{}
	f.Check(httpx.In(r.Type, "new", "replacement"), "type", "Must be new or replacement.")
	f.Check(httpx.In(r.CardType, Debit, Credit), "card_type", "Must be debit or credit.")
	f.Check(httpx.In(r.Form, Physical, Virtual), "form", "Must be physical or virtual.")
	f.Check((r.Type == "replacement") == (r.Replaces != nil), "replaces_card_id", "Is required for a replacement and only for it.")
	if err := f.Err(); err != nil {
		return r, err
	}
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		a, err := s.ledger.Own(ctx, customerID, r.AccountNo)
		if err != nil {
			return err
		}
		if a.Status != corebank.Active {
			return corebank.ErrAccountNotActive
		}
		if r.Replaces != nil {
			old, err := s.Own(ctx, customerID, *r.Replaces)
			if err != nil {
				return err
			}
			f.Check(old.AccountNo == r.AccountNo, "account_no", "Must be the account of the old card.")
			if err := f.Err(); err != nil {
				return err
			}
			pending, _, err := s.repo.Requests(ctx, RequestFilter{CustomerID: customerID, Status: Pending}, store.Page{})
			if err != nil {
				return err
			}
			for _, p := range pending {
				if p.Replaces != nil && *p.Replaces == old.ID {
					return httpx.Conflict("request_exists", "You have already asked to replace this card.")
				}
			}
		}
		r.CustomerID, r.RequestedAt, r.Status, r.CardID = customerID, s.now(), Pending, nil
		r.ID, err = s.repo.CreateRequest(ctx, r)
		return err
	})
	return r, err
}

// Decide approves a request and issues an inactive card, or rejects it.
func (s *Service) Decide(ctx context.Context, id int64, approve bool) (r Request, err error) {
	digits, err := rand.Int(rand.Reader, big.NewInt(10_000))
	if err != nil {
		return r, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if r, err = s.repo.Request(ctx, id); err != nil {
			return err
		}
		if r.Status != Pending {
			return httpx.Conflict("already_decided", "This request already has a decision.")
		}
		r.Status = Rejected
		if approve {
			a, err := s.ledger.Find(ctx, r.AccountNo)
			if err != nil {
				return err
			}
			if a.Status != corebank.Active {
				return corebank.ErrAccountNotActive
			}
			today := date.Of(s.now())
			cardID, err := s.repo.CreateCard(ctx, Card{
				AccountNo: r.AccountNo, Number: fmt.Sprintf("**** **** **** %04d", digits), Type: r.CardType, Form: r.Form,
				ExpiryDate: today.AddMonths(12 * validYears), RequestID: r.ID, CustomerID: r.CustomerID, Replaces: r.Replaces,
			})
			if err != nil {
				return err
			}
			if err := s.repo.AddStatus(ctx, StatusRecord{CardID: cardID, ChangedAt: s.now(), Status: Inactive, Reason: "Issued", ByBank: true}); err != nil {
				return err
			}
			if err := s.repo.SaveLimit(ctx, cardID, Limit{Type: International, MaxAmount: 0}); err != nil {
				return err
			}
			r.Status, r.CardID = Approved, &cardID
		}
		return s.repo.UpdateRequest(ctx, r)
	})
	return r, err
}

// Change is an action with a card.
type Change struct {
	Action string `json:"action"`
	Reason string `json:"reason"`
}

var errStatus = httpx.Conflict("invalid_card_status", "This is not possible with the current status of the card.")

// ChangeStatus activates, freezes, unfreezes or blocks a card. customerID is 0
// when an employee does it. A customer cannot unfreeze a card that the bank froze.
func (s *Service) ChangeStatus(ctx context.Context, customerID, id int64, ch Change) (c Card, err error) {
	ch.Reason = strings.TrimSpace(ch.Reason)
	f := httpx.Fields{}
	f.Check(httpx.In(ch.Action, "activate", "freeze", "unfreeze", "block"), "action", "Must be activate, freeze, unfreeze or block.")
	f.Check(ch.Action != "block" || ch.Reason != "", "reason", "Is required for block.")
	f.Check(len([]rune(ch.Reason)) <= 200, "reason", "Is too long.")
	if err := f.Err(); err != nil {
		return c, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if customerID == 0 {
			c, err = s.Card(ctx, id)
		} else {
			c, err = s.Own(ctx, customerID, id)
		}
		if err != nil {
			return err
		}
		var next Status
		switch {
		case ch.Action == "activate" && c.Status == Inactive:
			next = Active
		case ch.Action == "freeze" && c.Status == Active:
			next = Frozen
		case ch.Action == "unfreeze" && c.Status == Frozen:
			next = Active
		case ch.Action == "block" && c.Status != Blocked:
			next = Blocked
		default:
			return errStatus
		}
		if ch.Action == "unfreeze" && customerID != 0 {
			history, err := s.repo.Statuses(ctx, id)
			if err != nil {
				return err
			}
			if history[len(history)-1].ByBank {
				return httpx.Conflict("frozen_by_bank", "The bank has frozen this card. Please contact the bank.")
			}
		}
		if err := s.setStatus(ctx, id, next, ch.Reason, customerID == 0); err != nil {
			return err
		}
		// The old card works until the customer activates the new one.
		if ch.Action == "activate" && c.Replaces != nil {
			old, err := s.repo.Card(ctx, *c.Replaces)
			if err != nil {
				return err
			}
			if old.Status != Blocked {
				if err := s.setStatus(ctx, old.ID, Blocked, "Replaced", true); err != nil {
					return err
				}
			}
		}
		c, err = s.Card(ctx, id)
		return err
	})
	return c, err
}

func (s *Service) setStatus(ctx context.Context, id int64, st Status, reason string, byBank bool) error {
	history, err := s.repo.Statuses(ctx, id)
	if err != nil {
		return err
	}
	at := s.now()
	if last := history[len(history)-1].ChangedAt; !at.After(last) {
		at = last.Add(time.Millisecond) // the time is a part of the key
	}
	return s.repo.AddStatus(ctx, StatusRecord{CardID: id, ChangedAt: at, Status: st, Reason: reason, ByBank: byBank})
}

func (s *Service) History(ctx context.Context, customerID, id int64) ([]StatusRecord, error) {
	if _, err := s.Own(ctx, customerID, id); err != nil {
		return nil, err
	}
	return s.repo.Statuses(ctx, id)
}

// SetLimit changes one limit. It is in the currency of the account.
func (s *Service) SetLimit(ctx context.Context, customerID, id int64, l Limit) (Limit, error) {
	f := httpx.Fields{}
	f.Check(httpx.In(l.Type, Daily, Monthly, Online, International, ATM), "limit_type", "Has an unknown value.")
	f.Check(l.MaxAmount >= 0, "max_amount", "Must be 0 or more.")
	f.Check(l.MaxAmount <= corebank.MaxAmount, "max_amount", "Is too large.")
	if err := f.Err(); err != nil {
		return l, err
	}
	return l, s.tx.InTx(ctx, func(ctx context.Context) error {
		c, err := s.Own(ctx, customerID, id)
		if err != nil {
			return err
		}
		if c.Status == Blocked || c.Status == Expired {
			return errStatus
		}
		return s.repo.SaveLimit(ctx, id, l)
	})
}

// Pay takes money for a purchase in a shop. The card network is simulated.
func (s *Service) Pay(ctx context.Context, id, amount int64, shop string, online bool) (t corebank.Transaction, err error) {
	f := httpx.Fields{}
	corebank.CheckAmount(f, amount, "amount")
	f.Text(&shop, "shop", 100)
	if err := f.Err(); err != nil {
		return t, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		c, err := s.Card(ctx, id)
		if err != nil {
			return err
		}
		if c.Status != Active {
			return httpx.Conflict("card_not_active", "The card is not active.")
		}
		if err := s.checkLimits(ctx, c, amount, online); err != nil {
			return err
		}
		a, err := s.ledger.Find(ctx, c.AccountNo)
		if err != nil {
			return err
		}
		t = corebank.Transaction{Type: corebank.CardPayment, Amount: amount, Currency: a.Currency, Description: shop, AccountNo: a.No, CardID: &c.ID}
		move, err := s.move(ctx, t)
		if err != nil {
			return err
		}
		t, err = s.ledger.Execute(ctx, t, move)
		return err
	})
	return t, err
}

func (s *Service) checkLimits(ctx context.Context, c Card, amount int64, online bool) error {
	y, m, d := s.now().Date()
	for _, l := range c.Limits {
		var spent int64
		var err error
		switch {
		case l.Type == Daily:
			spent, err = s.ledger.SpentByCard(ctx, c.ID, time.Date(y, m, d, 0, 0, 0, 0, time.UTC))
		case l.Type == Monthly:
			spent, err = s.ledger.SpentByCard(ctx, c.ID, time.Date(y, m, 1, 0, 0, 0, 0, time.UTC))
		case l.Type == Online && online:
		default:
			continue
		}
		if err != nil {
			return err
		}
		if spent+amount > l.MaxAmount {
			return httpx.Conflict("limit_exceeded", fmt.Sprintf("The %s limit of the card does not allow this payment.", l.Type))
		}
	}
	return nil
}

func (s *Service) move(ctx context.Context, t corebank.Transaction) (corebank.Move, error) {
	clearing, err := s.ledger.Internal(ctx, corebank.CardClearing, t.Currency)
	return corebank.Move{From: t.AccountNo, To: clearing, Amount: t.Amount}, err
}

// Release finishes a held card payment. It does not go through if the card was
// blocked in the meantime.
func (s *Service) Release(ctx context.Context, t corebank.Transaction) error {
	c, err := s.Card(ctx, *t.CardID)
	if err != nil {
		return err
	}
	if c.Status == Blocked {
		return httpx.Conflict("card_not_active", "The card is blocked, so this payment can only be blocked.")
	}
	move, err := s.move(ctx, t)
	if err != nil {
		return err
	}
	return s.ledger.Complete(ctx, t.ID, move)
}

// Block returns the money of a held card payment.
func (s *Service) Block(ctx context.Context, t corebank.Transaction) error {
	return s.ledger.Cancel(ctx, t.ID)
}
