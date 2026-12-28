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

const window = 10 * time.Minute

type RuleType string

const (
	ByAmount RuleType = "amount"
	ByCount  RuleType = "count"
)

type Rule struct {
	ID       int64    `json:"rule_id,string"`
	Type     RuleType `json:"type"`
	MaxValue int64    `json:"max_value"`
}

type Level string

const (
	Low    Level = "low"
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

type Repository interface {
	Rules(ctx context.Context) ([]Rule, error)
	Rule(ctx context.Context, id int64) (Rule, error)
	CreateRule(ctx context.Context, r Rule) (int64, error)
	UpdateRule(ctx context.Context, r Rule) error

	CreateAlert(ctx context.Context, a Alert) (int64, error)
	Alert(ctx context.Context, id int64) (Alert, error)
	UpdateAlert(ctx context.Context, a Alert) error
	Alerts(ctx context.Context, f AlertFilter, p store.Page) ([]Alert, int, error)

	CreateCase(ctx context.Context, c Case) (int64, error)
	Case(ctx context.Context, id int64) (Case, error)
	UpdateCase(ctx context.Context, c Case) error
	Cases(ctx context.Context, status CaseStatus, p store.Page) ([]Case, int, error)
}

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

// create service
func NewService(repo Repository, ledger *corebank.Service, exchange Exchange, settlers map[corebank.TransactionType]Settler, tx store.Transactor, now clock.Clock) *Service {
	return &Service{repo: repo, ledger: ledger, exchange: exchange, settlers: settlers, tx: tx, now: now}
}

// create rules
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

// inspect payment
func (s *Service) Inspect(ctx context.Context, t corebank.Transaction) (bool, func(context.Context, int64) error, error) {
	rules, err := s.repo.Rules(ctx)
	if err != nil {
		return false, nil, err
	}
	count, err := s.ledger.CountStarted(ctx, t.AccountNo, s.now().Add(-window))
	if err != nil {
		return false, nil, err
	}
	count++
	usd, _, err := s.exchange.Convert(ctx, t.Currency, "USD", t.Amount)
	var known *httpx.Error
	if errors.As(err, &known) {
		usd = corebank.MaxAmount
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
			alerts[i].Level = High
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

// alert level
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

// check maximum
func checkMax(f httpx.Fields, v int64) {
	f.Check(v > 0, "max_value", "Must be greater than 0.")
	f.Check(v <= corebank.MaxAmount, "max_value", "Is too large.")
}

// add rule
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

// change rule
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

// add alerts
func (s *Service) withAlerts(ctx context.Context, c Case) (Case, error) {
	alerts, _, err := s.repo.Alerts(ctx, AlertFilter{CaseID: c.ID}, store.Page{})
	c.Alerts = httpx.NonNil(alerts)
	return c, err
}

// open case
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

// decide case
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
