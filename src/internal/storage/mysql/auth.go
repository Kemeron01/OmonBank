package mysql

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/auth"
	"github.com/Kemeron01/OmonBank/src/internal/platform/idem"
)

type authRepo struct{ *DB }

// email error
func emailTaken(err error) error {
	if isError(err, errDuplicate) {
		return auth.ErrEmailTaken
	}
	return err
}

// create user
func (r authRepo) CreateUser(ctx context.Context, u auth.User) (int64, error) {
	id, err := r.insert(ctx, `INSERT INTO user_account (email, password_hash, customer_id, employee_id) VALUES (?, ?, ?, ?)`,
		u.Email, u.PasswordHash, u.CustomerID, u.EmployeeID)
	return id, emailTaken(err)
}

const selectUser = `SELECT user_id, email, password_hash, customer_id, employee_id FROM user_account `

// read user
func scanUser(s scanner) (u auth.User, err error) {
	return u, s.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.CustomerID, &u.EmployeeID)
}

// find user
func (r authRepo) UserByEmail(ctx context.Context, email string) (auth.User, error) {
	return one(ctx, r.DB, scanUser, selectUser+`WHERE email = ?`, email)
}

// find user
func (r authRepo) User(ctx context.Context, id int64) (auth.User, error) {
	return one(ctx, r.DB, scanUser, selectUser+`WHERE user_id = ?`, id)
}

// find user
func (r authRepo) UserByEmployee(ctx context.Context, id int64) (auth.User, error) {
	return one(ctx, r.DB, scanUser, selectUser+`WHERE employee_id = ?`, id)
}

// change email
func (r authRepo) ChangeEmail(ctx context.Context, userID int64, email string) error {
	return emailTaken(r.update(ctx, `UPDATE user_account SET email = ? WHERE user_id = ?`, email, userID))
}

// create session
func (r authRepo) CreateSession(ctx context.Context, s auth.Session) error {
	return r.exec(ctx, `INSERT INTO session (token_hash, user_id, expires_at) VALUES (?, ?, ?)`, s.TokenHash, s.UserID, s.ExpiresAt)
}

// find session
func (r authRepo) Session(ctx context.Context, hash string) (auth.Session, error) {
	return one(ctx, r.DB, func(s scanner) (x auth.Session, err error) {
		return x, s.Scan(&x.TokenHash, &x.UserID, &x.ExpiresAt)
	}, `SELECT token_hash, user_id, expires_at FROM session WHERE token_hash = ?`, hash)
}

// delete session
func (r authRepo) DeleteSession(ctx context.Context, hash string) error {
	return r.exec(ctx, `DELETE FROM session WHERE token_hash = ?`, hash)
}

// delete sessions
func (r authRepo) DeleteExpiredSessions(ctx context.Context, now time.Time) error {
	return r.exec(ctx, `DELETE FROM session WHERE expires_at <= ?`, now)
}

type idemRepo struct{ *DB }

// find key
func (r idemRepo) Find(ctx context.Context, userID int64, key string) (idem.Record, error) {
	if _, err := value[int64](ctx, r.DB, `SELECT u.user_id FROM user_account u WHERE u.user_id = ?`+lock(ctx, "u"), userID); err != nil {
		return idem.Record{}, err
	}
	return one(ctx, r.DB, func(s scanner) (x idem.Record, err error) {
		return x, s.Scan(&x.UserID, &x.Key, &x.RequestHash, &x.Status, &x.Body)
	}, `SELECT user_id, request_key, request_hash, response_status, response_body FROM idempotency_key WHERE user_id = ? AND request_key = ?`, userID, key)
}

// save key
func (r idemRepo) Save(ctx context.Context, x idem.Record) error {
	return r.exec(ctx, `INSERT INTO idempotency_key (user_id, request_key, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, ?)`,
		x.UserID, x.Key, x.RequestHash, x.Status, x.Body)
}
