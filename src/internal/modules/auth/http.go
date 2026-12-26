package auth

import (
	"errors"
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

const cookieName = "session"

// HTTP serves /api/auth.
type HTTP struct {
	Service *Service
	// Secure allows the cookie only over HTTPS.
	Secure bool
}

func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("POST /api/auth/register", httpx.Handler(h.register))
	mux.Handle("POST /api/auth/login", httpx.Handler(h.login))
	mux.Handle("POST /api/auth/logout", authn.SignedIn(h.logout))
	mux.Handle("GET /api/auth/session", authn.SignedIn(h.session))
}

func (h HTTP) register(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		onboarding.Profile
		Password string `json:"password"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	info, token, err := h.Service.Register(r.Context(), in.Profile, in.Password)
	return h.signedIn(w, http.StatusCreated, info, token, err)
}

func (h HTTP) login(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpx.Decode(w, r, &in); err != nil {
		return err
	}
	info, token, err := h.Service.Login(r.Context(), in.Email, in.Password)
	return h.signedIn(w, http.StatusOK, info, token, err)
}

func (h HTTP) signedIn(w http.ResponseWriter, status int, info Info, token string, err error) error {
	if err != nil {
		return err
	}
	http.SetCookie(w, h.cookie(token, int(sessionLifetime.Seconds())))
	httpx.JSON(w, status, info)
	return nil
}

func (h HTTP) logout(w http.ResponseWriter, r *http.Request) error {
	if err := h.Service.Logout(r.Context(), token(r)); err != nil {
		return err
	}
	http.SetCookie(w, h.cookie("", -1))
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h HTTP) session(w http.ResponseWriter, r *http.Request) error {
	info, err := h.Service.Current(r.Context(), token(r))
	return httpx.Respond(w, http.StatusOK, info, err)
}

func (h HTTP) cookie(value string, maxAge int) *http.Cookie {
	return &http.Cookie{Name: cookieName, Value: value, Path: "/", MaxAge: maxAge, HttpOnly: true, Secure: h.Secure, SameSite: http.SameSiteStrictMode}
}

func token(r *http.Request) string {
	if c, err := r.Cookie(cookieName); err == nil {
		return c.Value
	}
	return ""
}

// Middleware reads the session cookie and puts the user into the context.
// A request without a session goes on: the guards in authn stop it.
func (h HTTP) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if t := token(r); t != "" {
			p, err := h.Service.Identify(r.Context(), t)
			switch {
			case err == nil:
				r = r.WithContext(authn.With(r.Context(), p))
			case !errors.Is(err, store.ErrNotFound):
				httpx.WriteError(w, r, err)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}
