package treasury

import (
	"net/http"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/httpx"
)

type HTTP struct{ Service *Service }

func (h HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("GET /api/currencies", authn.SignedIn(h.currencies))
}

func (h HTTP) currencies(w http.ResponseWriter, r *http.Request) error {
	list, err := h.Service.Currencies(r.Context())
	return httpx.Respond(w, http.StatusOK, httpx.NonNil(list), err)
}
