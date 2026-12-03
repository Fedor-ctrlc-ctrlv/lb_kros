package observability

import (
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type dailyWriter struct {
	mu   sync.Mutex
	dir  string
	day  string
	file *os.File
}

func (w *dailyWriter) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()

	day := time.Now().UTC().Format("2006-01-02")

	if w.file == nil || day != w.day {
		file, err := os.OpenFile(
			filepath.Join(w.dir, "app-"+day+".jsonl"),
			os.O_CREATE|os.O_APPEND|os.O_WRONLY,
			0640,
		)
		if err != nil {
			return 0, err
		}

		if w.file != nil {
			_ = w.file.Close()
		}

		w.file = file
		w.day = day
	}

	return w.file.Write(p)
}

func (w *dailyWriter) Close() error {
	w.mu.Lock()
	defer w.mu.Unlock()

	if w.file != nil {
		return w.file.Close()
	}

	return nil
}

func NewLogger(dir string) (*slog.Logger, io.Closer, error) {
	if err := os.MkdirAll(dir, 0750); err != nil {
		return nil, nil, err
	}

	writer := &dailyWriter{dir: dir}

	if _, err := writer.Write(nil); err != nil {
		return nil, nil, err
	}

	handler := slog.NewJSONHandler(
		io.MultiWriter(os.Stdout, writer),
		&slog.HandlerOptions{
			ReplaceAttr: func(groups []string, attr slog.Attr) slog.Attr {
				if len(groups) == 0 {
					switch attr.Key {
					case slog.TimeKey:
						attr.Key = "@timestamp"
					case slog.MessageKey:
						attr.Key = "message"
					}
				}

				return attr
			},
		},
	)

	logger := slog.New(handler).With(
		"service", "linux-audit",
	)

	slog.SetDefault(logger.With("source", "backend"))

	return logger, writer, nil
}
