package analysis

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
)

func (r *Repository) ListByHost(
	ctx context.Context,
	id int64,
	limit, offset int,
) (HistoryPage, error) {
	return r.history(ctx, id, limit, offset, true)
}

func (r *Repository) ListByAudit(
	ctx context.Context,
	id int64,
	limit, offset int,
) (HistoryPage, error) {
	return r.history(ctx, id, limit, offset, false)
}

func (r *Repository) history(
	ctx context.Context,
	id int64,
	limit, offset int,
	byHost bool,
) (HistoryPage, error) {
	page := HistoryPage{
		Items:  []HistoryItem{},
		Limit:  limit,
		Offset: offset,
	}

	parentQuery := `
		SELECT EXISTS (
			SELECT 1 FROM audits WHERE id = $1
		)
	`
	condition := "r.current_audit_id = $1"

	if byHost {
		parentQuery = `
			SELECT EXISTS (
				SELECT 1 FROM hosts WHERE id = $1
			)
		`
		condition = "a.host_id = $1"
	}

	tx, err := r.db.BeginTx(ctx, pgx.TxOptions{
		IsoLevel:   pgx.RepeatableRead,
		AccessMode: pgx.ReadOnly,
	})
	if err != nil {
		return page, err
	}
	defer tx.Rollback(ctx)

	var exists bool
	if err := tx.QueryRow(ctx, parentQuery, id).Scan(&exists); err != nil {
		return page, err
	}
	if !exists {
		return page, ErrNotFound
	}

	err = tx.QueryRow(ctx, `
		SELECT count(*)
		FROM analysis_runs r
		JOIN audits a
			ON a.id = r.current_audit_id
		WHERE `+condition,
		id,
	).Scan(&page.Total)
	if err != nil {
		return page, err
	}

	rows, err := tx.Query(ctx, `
		SELECT
			r.id,
			a.host_id,
			r.current_audit_id,
			r.baseline_audit_id,
			r.policy_id,
			r.engine_version,
			r.summary,
			r.created_at
		FROM analysis_runs r
		JOIN audits a
			ON a.id = r.current_audit_id
		WHERE `+condition+`
		ORDER BY r.created_at DESC, r.id DESC
		LIMIT $2 OFFSET $3
	`,
		id,
		limit,
		offset,
	)
	if err != nil {
		return page, err
	}
	defer rows.Close()

	for rows.Next() {
		var item HistoryItem
		var raw []byte

		if err := rows.Scan(
			&item.ID,
			&item.HostID,
			&item.CurrentID,
			&item.BaselineID,
			&item.PolicyID,
			&item.EngineVersion,
			&raw,
			&item.CreatedAt,
		); err != nil {
			return page, err
		}

		if err := json.Unmarshal(raw, &item.Summary); err != nil {
			return page, err
		}

		if item.Summary.PolicyEvaluation.Status == "" {
			item.Summary.PolicyEvaluation = PolicyEvaluation{
				Status: "not_recorded",
				Reason: "This analysis predates explicit policy evaluation status",
			}
		}

		page.Items = append(page.Items, item)
	}

	if err := rows.Err(); err != nil {
		return page, err
	}
	rows.Close()

	if err := tx.Commit(ctx); err != nil {
		return page, err
	}

	return page, nil
}
