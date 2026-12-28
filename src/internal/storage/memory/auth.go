package memory

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/auth"
)

type authRepo struct {
	db       *DB
	users    *table[int64, auth.User]
	sessions *table[string, auth.Session]
}

// create repository
func newAuthRepo(db *DB) *authRepo {
	return &authRepo{db: db, users: newTable[int64, auth.User](db), sessions: newTable[string, auth.Session](db)}
}

// create user
func (r *authRepo) CreateUser(ctx context.Context, u auth.User) (int64, error) {
	err := r.db.InTx(ctx, func(ctx context.Context) error {
		if _, err := r.UserByEmail(ctx, u.Email); err == nil {
			return auth.ErrEmailTaken
		}
		u.ID = r.users.nextID(ctx)
		r.users.put(ctx, u.ID, u)
		return nil
	})
	return u.ID, err
}

// find user
func (r *authRepo) UserByEmail(ctx context.Context, email string) (auth.User, error) {
	return r.users.first(ctx, func(u auth.User) bool { return u.Email == email })
}

// find user
func (r *authRepo) User(ctx context.Context, id int64) (auth.User, error) {
	return r.users.get(ctx, id)
}

// find user
func (r *authRepo) UserByEmployee(ctx context.Context, id int64) (auth.User, error) {
	return r.users.first(ctx, func(u auth.User) bool { return u.EmployeeID != nil && *u.EmployeeID == id })
}

// change email
func (r *authRepo) ChangeEmail(ctx context.Context, userID int64, email string) error {
	return r.db.InTx(ctx, func(ctx context.Context) error {
		if other, err := r.UserByEmail(ctx, email); err == nil && other.ID != userID {
			return auth.ErrEmailTaken
		}
		u, err := r.users.get(ctx, userID)
		if err != nil {
			return err
		}
		u.Email = email
		return r.users.update(ctx, userID, u)
	})
}

// create session
func (r *authRepo) CreateSession(ctx context.Context, s auth.Session) error {
	r.sessions.put(ctx, s.TokenHash, s)
	return nil
}

// find session
func (r *authRepo) Session(ctx context.Context, hash string) (auth.Session, error) {
	return r.sessions.get(ctx, hash)
}

// delete session
func (r *authRepo) DeleteSession(ctx context.Context, hash string) error {
	r.sessions.delete(ctx, hash)
	return nil
}

// delete sessions
func (r *authRepo) DeleteExpiredSessions(ctx context.Context, now time.Time) error {
	for _, s := range r.sessions.all(ctx, func(s auth.Session) bool { return !s.ExpiresAt.After(now) }) {
		r.sessions.delete(ctx, s.TokenHash)
	}
	return nil
}
