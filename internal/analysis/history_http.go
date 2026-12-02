package analysis

import (
	"net/http"
	"strconv"

	"web-api/internal/api/response"
)

func historyPagination(
	w http.ResponseWriter,
	r *http.Request,
) (int, int, bool) {
	limit, offset := 20, 0
	query := r.URL.Query()
	var err error

	if query.Has("limit") {
		limit, err = strconv.Atoi(query.Get("limit"))
		if err != nil || limit < 1 || limit > 200 {
			response.Error(
				w,
				http.StatusBadRequest,
				"limit must be 1..200",
			)
			return 0, 0, false
		}
	}

	if query.Has("offset") {
		offset, err = strconv.Atoi(query.Get("offset"))
		if err != nil || offset < 0 || offset > 10000000 {
			response.Error(
				w,
				http.StatusBadRequest,
				"offset must be 0..10000000",
			)
			return 0, 0, false
		}
	}

	return limit, offset, true
}

func (h *handler) listByHost(
	w http.ResponseWriter,
	r *http.Request,
) {
	h.history(w, r, true)
}

func (h *handler) listByAudit(
	w http.ResponseWriter,
	r *http.Request,
) {
	h.history(w, r, false)
}

func (h *handler) history(
	w http.ResponseWriter,
	r *http.Request,
	byHost bool,
) {
	id, ok := requestID(w, r)
	if !ok {
		return
	}

	limit, offset, ok := historyPagination(w, r)
	if !ok {
		return
	}

	var page HistoryPage
	var err error

	if byHost {
		page, err = h.service.ListByHost(r.Context(), id, limit, offset)
	} else {
		page, err = h.service.ListByAudit(r.Context(), id, limit, offset)
	}

	if err != nil {
		failure(w, err)
		return
	}

	response.JSON(w, http.StatusOK, page)
}
