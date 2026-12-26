// Package idem makes repeated money requests safe. The client sends a new
// Idempotency-Key with each payment. If the network fails, the client repeats the
// request with the same key and gets the first answer: the money moves only once.
package idem

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

// Record is a saved answer.
type Record struct {
	UserID      int64
	Key         string
	RequestHash string
	Status      int
	Body        []byte
}

// Repository keeps the answers.
//
// DB: table idempotency_key with PRIMARY KEY (user_id, idem_key). It is technical
// and not in the ERD.
type Repository interface {
	// Find returns store.ErrNotFound for a new key.
	//
	// DB: two equal requests can come at the same time. Take a lock before the
	// SELECT, for example GET_LOCK, or INSERT an empty row first and let the second
	// request wait for it.
	Find(ctx context.Context, userID int64, key string) (Record, error)
	Save(ctx context.Context, r Record) error
}

type Guard struct {
	Repo Repository
	Tx   store.Transactor
}

var uuid = regexp.MustCompile(`^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$`)

// Run calls fn once for each key, in one transaction with saving the answer.
// Errors are not saved, so the client may try again with the same key.
func (g Guard) Run(w http.ResponseWriter, r *http.Request, in any, fn func(ctx context.Context) (any, error)) error {
	key := r.Header.Get("Idempotency-Key")
	if !uuid.MatchString(key) {
		return httpx.BadRequest("The header Idempotency-Key must be a UUID.")
	}
	body, err := json.Marshal(in)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(append([]byte(r.Method+" "+r.URL.Path+"\n"), body...))
	rec := Record{UserID: authn.From(r.Context()).UserID, Key: key, RequestHash: hex.EncodeToString(sum[:]), Status: http.StatusCreated}
	err = g.Tx.InTx(r.Context(), func(ctx context.Context) error {
		old, err := g.Repo.Find(ctx, rec.UserID, key)
		if err == nil {
			if old.RequestHash != rec.RequestHash {
				return httpx.Conflict("idempotency_key_reused", "This Idempotency-Key was used for another request.")
			}
			rec = old
			return nil
		}
		if !errors.Is(err, store.ErrNotFound) {
			return err
		}
		out, err := fn(ctx)
		if err != nil {
			return err
		}
		if rec.Body, err = json.Marshal(out); err != nil {
			return err
		}
		return g.Repo.Save(ctx, rec)
	})
	return httpx.Respond(w, rec.Status, json.RawMessage(rec.Body), err)
}
