// Package monitoring is the Transaction Monitoring department. It checks
// operations in real time with limits and velocity rules, holds suspicious ones
// and lets analysts investigate them.
package monitoring

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/corebank"
	"github.com/Kemeron01/OmonBank/src/internal/platform/clock"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// window is the time in which a count rule counts operations.
const window = 10 * time.Minute

type RuleType string

const (
	ByAmount RuleType = "amount" // the largest sum of one operation, in cents of USD
	ByCount  RuleType = "count"  // the largest number of operations in the window
)

type Rule struct {
	ID       int64    `json:"rule_id,string"`
	Type     RuleType `json:"type"`
	MaxValue int64    `json:"max_value"`
}

type Level string

const (
	Low    Level = "low" // only a note for the analyst, the money goes through
	Medium Level = "medium"
	High   Level = "high"
)

type Alert struct {
	ID            int64     `json:"alert_id,string"`
	TransactionID int64     `json:"transaction_id,string"`
	RuleID        int64     `json:"rule_id,string"`
	CaseID        *int64    `json:"case_id,string"`
	Level         Level     `json:"alert_level"`
	CreatedAt     time.Time `json:"created_at"`
}

type CaseStatus string

const (
	Open   CaseStatus = "open"
	Closed CaseStatus = "closed"
)

type Decision string

const (
	Release Decision = "release"
	Block   Decision = "block"
)

type Case struct {
	ID         int64      `json:"case_id,string"`
	EmployeeID int64      `json:"employee_id,string"`
	Status     CaseStatus `json:"status"`
	Decision   *Decision  `json:"decision"`
	Alerts     []Alert    `json:"alerts"`
}

type AlertFilter struct {
	Level         Level
	HasCase       *bool
	CaseID        int64
	TransactionID int64
}

// Repository keeps rules, alerts and cases.
//
// DB: tables monitoring_rule, fraud_alert and investigation_case.
type Repository interface {
	Rules(ctx context.Context) ([]Rule, error)
	Rule(ctx context.Context, id int64) (Rule, error)
	CreateRule(ctx context.Context, r Rule) (int64, error)
	UpdateRule(ctx context.Context, r Rule) error

	CreateAlert(ctx context.Context, a Alert) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Alert(ctx context.Context, id int64) (Alert, error)
	UpdateAlert(ctx context.Context, a Alert) error
	// Alerts returns the newest first.
	Alerts(ctx context.Context, f AlertFilter, p store.Page) ([]Alert, int, error)

	// Case and Cases return cases without alerts, the service adds them.
	CreateCase(ctx context.Context, c Case) (int64, error)
	// DB: inside a transaction add FOR UPDATE.
	Case(ctx context.Context, id int64) (Case, error)
	UpdateCase(ctx context.Context, c Case) error
	Cases(ctx context.Context, status CaseStatus, p store.Page) ([]Case, int, error)
}

// Settler finishes a held operation. Each module knows how to finish its own.
type Settler interface {
	Release(ctx context.Context, t corebank.Transaction) error
	Block(ctx context.Context, t corebank.Transaction) error
}

type Exchange interface {
	Convert(ctx context.Context, from, to string, amount int64) (out int64, rate string, err error)
}

type Service struct {
	repo     Repository
	ledger   *corebank.Service
	exchange Exchange
	settlers map[corebank.TransactionType]Settler
	tx       store.Transactor
	now      clock.Clock
}

func NewService(repo Repository, ledger *corebank.Service, exchange Exchange, settlers map[corebank.TransactionType]Settler, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, ledger: ledger, exchange: exchange, settlers: settlers, tx: tx, now: now}
}

// Prepare fills an empty storage with one rule of each type.
func (s *Service) Prepare(ctx context.Context) error {
	return s.tx.InTx(ctx, func(ctx context.Context) error {
		rules, err := s.repo.Rules(ctx)
		if err != nil || len(rules) > 0 {
			return err
		}
		for _, r := range []Rule{{Type: ByAmount, MaxValue: 1_000_000}, {Type: ByCount, MaxValue: 5}} {
			if _, err := s.repo.CreateRule(ctx, r); err != nil {
				return err
			}
		}
		return nil
	})
}

// Inspect implements corebank.Watcher. Every broken rule gives an alert. The
// money is held for a medium or high alert.
func (s *Service) Inspect(ctx context.Context, t corebank.Transaction) (bool, func(context.Context, int64) error, error) {
	rules, err := s.repo.Rules(ctx)
	if err != nil {
		return false, nil, err
	}
	count, err := s.ledger.CountStarted(ctx, t.AccountNo, s.now().Add(-window))
	if err != nil {
		return false, nil, err
	}
	count++ // this operation
	usd, _, err := s.exchange.Convert(ctx, t.Currency, "USD", t.Amount)
	var known *httpx.Error
	if errors.As(err, &known) {
		usd = corebank.MaxAmount // without a rate the size is unknown, so an analyst must look
	} else if err != nil {
		return false, nil, err
	}
	var alerts []Alert
	types := map[RuleType]bool{}
	for _, r := range rules {
		value := usd
		if r.Type == ByCount {
			value = int64(count)
		}
		if value <= r.MaxValue {
			continue
		}
		types[r.Type] = true
		alerts = append(alerts, Alert{RuleID: r.ID, Level: level(r, value)})
	}
	hold := false
	for i := range alerts {
		if len(types) > 1 {
			alerts[i].Level = High // too large and too often at the same time
		}
		hold = hold || alerts[i].Level != Low
	}
	report := func(ctx context.Context, id int64) error {
		for _, a := range alerts {
			a.TransactionID, a.CreatedAt = id, s.now()
			if _, err := s.repo.CreateAlert(ctx, a); err != nil {
				return err
			}
		}
		return nil
	}
	return hold, report, nil
}

func level(r Rule, value int64) Level {
	switch {
	case r.Type == ByAmount && value-r.MaxValue <= r.MaxValue/2:
		return Low
	case value/3 < r.MaxValue:
		return Medium
	default:
		return High
	}
}

func checkMax(f httpx.Fields, v int64) {
	f.Check(v > 0, "max_value", "Must be greater than 0.")
	f.Check(v <= corebank.MaxAmount, "max_value", "Is too large.")
}

func (s *Service) AddRule(ctx context.Context, r Rule) (Rule, error) {
	f := httpx.Fields{}
	f.Check(httpx.In(r.Type, ByAmount, ByCount), "type", "Must be amount or count.")
	checkMax(f, r.MaxValue)
	err := f.Err()
	if err == nil {
		r.ID, err = s.repo.CreateRule(ctx, r)
	}
	return r, err
}

func (s *Service) ChangeRule(ctx context.Context, id, maxValue int64) (r Rule, err error) {
	f := httpx.Fields{}
	checkMax(f, maxValue)
	if err := f.Err(); err != nil {
		return r, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if r, err = s.repo.Rule(ctx, id); err != nil {
			return err
		}
		r.MaxValue = maxValue
		return s.repo.UpdateRule(ctx, r)
	})
	return r, err
}

func (s *Service) withAlerts(ctx context.Context, c Case) (Case, error) {
	alerts, _, err := s.repo.Alerts(ctx, AlertFilter{CaseID: c.ID}, store.Page{})
	c.Alerts = httpx.NonNil(alerts)
	return c, err
}

// OpenCase starts an investigation. Other free alerts of the same operations join
// the case, so one operation is never decided in two places.
func (s *Service) OpenCase(ctx context.Context, employeeID int64, alertIDs []int64) (c Case, err error) {
	f := httpx.Fields{}
	f.Check(len(alertIDs) >= 1 && len(alertIDs) <= 100, "alert_ids", "Must have from 1 to 100 alerts.")
	if err := f.Err(); err != nil {
		return c, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		c = Case{EmployeeID: employeeID, Status: Open}
		if c.ID, err = s.repo.CreateCase(ctx, c); err != nil {
			return err
		}
		slices.Sort(alertIDs)
		var operations []int64
		for _, id := range slices.Compact(alertIDs) {
			a, err := s.repo.Alert(ctx, id)
			if err != nil {
				return err
			}
			if a.CaseID != nil {
				return httpx.Conflict("alert_has_case", fmt.Sprintf("Alert %d already belongs to case %d.", a.ID, *a.CaseID))
			}
			operations = append(operations, a.TransactionID)
		}
		slices.Sort(operations)
		for _, id := range slices.Compact(operations) {
			free := false
			related, _, err := s.repo.Alerts(ctx, AlertFilter{TransactionID: id, HasCase: &free}, store.Page{})
			if err != nil {
				return err
			}
			for _, a := range related {
				a.CaseID = &c.ID
				if err := s.repo.UpdateAlert(ctx, a); err != nil {
					return err
				}
			}
		}
		c, err = s.withAlerts(ctx, c)
		return err
	})
	return c, err
}

// Decide closes a case. release sends the held money, block returns it to the
// owner. Operations that are already finished stay as they are.
func (s *Service) Decide(ctx context.Context, id int64, d Decision) (c Case, err error) {
	f := httpx.Fields{}
	f.Check(httpx.In(d, Release, Block), "decision", "Must be release or block.")
	if err := f.Err(); err != nil {
		return c, err
	}
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		if c, err = s.repo.Case(ctx, id); err != nil {
			return err
		}
		if c.Status != Open {
			return httpx.Conflict("case_closed", "This case already has a decision.")
		}
		if c, err = s.withAlerts(ctx, c); err != nil {
			return err
		}
		done := map[int64]bool{}
		for _, a := range c.Alerts {
			if done[a.TransactionID] {
				continue
			}
			done[a.TransactionID] = true
			t, err := s.ledger.Transaction(ctx, a.TransactionID)
			if err != nil {
				return err
			}
			if t.Status != corebank.Held {
				continue
			}
			settler, ok := s.settlers[t.Type]
			if !ok {
				return fmt.Errorf("nobody can finish a held %s", t.Type)
			}
			if d == Release {
				err = settler.Release(ctx, t)
			} else {
				err = settler.Block(ctx, t)
			}
			if err != nil {
				return err
			}
		}
		c.Status, c.Decision = Closed, &d
		return s.repo.UpdateCase(ctx, c)
	})
	return c, err
}
