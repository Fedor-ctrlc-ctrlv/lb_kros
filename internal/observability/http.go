package observability

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"web-api/internal/api/response"
)

type requestIDKey struct{}

func RequestID(ctx context.Context) string {
	value, _ := ctx.Value(requestIDKey{}).(string)
	return value
}

type responseWriter struct {
	http.ResponseWriter
	status int
}

func (w *responseWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func (w *responseWriter) WriteHeader(status int) {
	if status >= 100 && status < 200 {
		w.ResponseWriter.WriteHeader(status)
		return
	}

	if w.status != 0 {
		return
	}

	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

func (w *responseWriter) Write(p []byte) (int, error) {
	if w.status == 0 {
		w.WriteHeader(http.StatusOK)
	}

	return w.ResponseWriter.Write(p)
}

func HTTP(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()

		var random [16]byte
		if _, err := rand.Read(random[:]); err != nil {
			response.Error(
				w,
				http.StatusInternalServerError,
				"request id unavailable",
			)
			return
		}

		id := hex.EncodeToString(random[:])
		w.Header().Set("X-Request-ID", id)

		r = r.WithContext(
			context.WithValue(r.Context(), requestIDKey{}, id),
		)

		recorder := &responseWriter{ResponseWriter: w}

		defer func() {
			panicked := false

			if value := recover(); value != nil {
				panicked = true

				logger.Error(
					"HTTP handler panic",
					"source", "backend",
					"event", "http_panic",
					"request_id", id,
					"error_type", fmt.Sprintf("%T", value),
				)

				if recorder.status == 0 {
					response.Error(
						recorder,
						http.StatusInternalServerError,
						"internal server error",
					)
				}
			}

			// Не создаём HTTP-записи для доставки самих логов.
			if r.URL.Path == "/api/v1/client-logs" {
				return
			}

			status := recorder.status
			if status == 0 {
				status = http.StatusOK
			}

			level := slog.LevelInfo
			if status >= 500 || panicked {
				level = slog.LevelError
			} else if status >= 400 {
				level = slog.LevelWarn
			}

			logger.Log(
				r.Context(),
				level,
				"HTTP request",
				"source", "backend",
				"event", "http_request",
				"request_id", id,
				"method", r.Method,
				"path", r.URL.Path,
				"status", status,
				"duration_ms",
				float64(time.Since(started).Microseconds())/1000,
			)
		}()

		next.ServeHTTP(recorder, r)
	})
}
