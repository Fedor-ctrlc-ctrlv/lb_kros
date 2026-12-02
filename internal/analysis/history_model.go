package analysis

import "time"

type HistoryItem struct {
	ID            int64     `json:"id"`
	HostID        int64     `json:"host_id"`
	CurrentID     int64     `json:"current_audit_id"`
	BaselineID    int64     `json:"baseline_audit_id"`
	PolicyID      *int64    `json:"policy_id"`
	EngineVersion string    `json:"engine_version"`
	Summary       Summary   `json:"summary"`
	CreatedAt     time.Time `json:"created_at"`
}

type HistoryPage struct {
	Items  []HistoryItem `json:"items"`
	Total  int64         `json:"total"`
	Limit  int           `json:"limit"`
	Offset int           `json:"offset"`
}
