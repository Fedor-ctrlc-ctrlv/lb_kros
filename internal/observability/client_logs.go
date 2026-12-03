package observability

import (
	"encoding/json"
	"io"
	"log/slog"
	"math"
	"mime"
	"net/http"
	"regexp"
	"sync"
	"time"

	"web-api/internal/api/response"
)

type clientEvent struct {
	Event      string    `json:"event"`
	Level      string    `json:"level"`
	Page       string    `json:"page"`
	ClientTime time.Time `json:"client_time"`

	Path       string  `json:"path,omitempty"`
	Method     string  `json:"method,omitempty"`
	Status     int     `json:"status,omitempty"`
	DurationMS float64 `json:"duration_ms,omitempty"`
	RequestID  string  `json:"request_id,omitempty"`
	ErrorType  string  `json:"error_type,omitempty"`
}

var safePath = regexp.MustCompile(`^/[a-zA-Z0-9/_-]*$`)
var safeID = regexp.MustCompile(`^[a-f0-9]{32}$`)
var safeErrorType = regexp.MustCompile(`^[a-zA-Z0-9_.-]{1,80}$`)

func ClientLogs(logger *slog.Logger) http.HandlerFunc {
	var mu sync.Mutex
	window := time.Now()
	count := 0

	messages := map[string]string{
		"app_started":     "Frontend started",
		"api_action":      "Frontend API action",
		"api_error":       "Frontend API error",
		"unhandled_error": "Unhandled frontend error",
	}

	return func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()

		if time.Since(window) >= time.Minute {
			window = time.Now()
			count = 0
		}

		count++
		allowed := count <= 120

		mu.Unlock()

		if !allowed {
			w.Header().Set("Retry-After", "60")

			response.Error(
				w,
				http.StatusTooManyRequests,
				"client log rate exceeded",
			)
			return
		}

		contentType, _, err := mime.ParseMediaType(
			r.Header.Get("Content-Type"),
		)
		if err != nil || contentType != "application/json" {
			response.Error(
				w,
				http.StatusUnsupportedMediaType,
				"application/json required",
			)
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8192)

		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var event clientEvent
		if err := decoder.Decode(&event); err != nil {
			response.Error(
				w,
				http.StatusBadRequest,
				"invalid client log",
			)
			return
		}

		var extra any
		if decoder.Decode(&extra) != io.EOF {
			response.Error(
				w,
				http.StatusBadRequest,
				"expected one JSON object",
			)
			return
		}

		message, exists := messages[event.Event]

		level := slog.LevelInfo

		switch event.Level {
		case "INFO":
		case "WARN":
			level = slog.LevelWarn
		case "ERROR":
			level = slog.LevelError
		default:
			exists = false
		}

		if !exists ||
			event.ClientTime.IsZero() ||
			len(event.Page) > 160 ||
			!safePath.MatchString(event.Page) ||
			len(event.Path) > 240 ||
			(event.Path != "" && !safePath.MatchString(event.Path)) ||
			(event.RequestID != "" && !safeID.MatchString(event.RequestID)) ||
			(event.ErrorType != "" && !safeErrorType.MatchString(event.ErrorType)) ||
			event.Status < 0 ||
			event.Status > 599 ||
			math.IsNaN(event.DurationMS) ||
			math.IsInf(event.DurationMS, 0) ||
			event.DurationMS < 0 ||
			event.DurationMS > 86400000 {
			response.Error(
				w,
				http.StatusBadRequest,
				"invalid client log fields",
			)
			return
		}

		switch event.Method {
		case "", "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS":
		default:
			response.Error(
				w,
				http.StatusBadRequest,
				"invalid method",
			)
			return
		}

		logger.Log(
			r.Context(),
			level,
			message,
			"source", "frontend",
			"event", event.Event,
			"client_reported", true,
			"client_time", event.ClientTime.UTC(),
			"page", event.Page,
			"path", event.Path,
			"method", event.Method,
			"status", event.Status,
			"duration_ms", event.DurationMS,
			"request_id", event.RequestID,
			"error_type", event.ErrorType,
		)

		w.WriteHeader(http.StatusNoContent)
	}
}
