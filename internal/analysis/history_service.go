package analysis

import (
	"context"
	"fmt"
)

func validateHistoryRequest(id int64, limit, offset int) error {
	if id <= 0 {
		return fmt.Errorf("%w: id must be positive", ErrInvalid)
	}
	if limit < 1 || limit > 200 {
		return fmt.Errorf("%w: limit must be 1..200", ErrInvalid)
	}
	if offset < 0 || offset > 10000000 {
		return fmt.Errorf("%w: offset must be 0..10000000", ErrInvalid)
	}
	return nil
}

func (s *Service) ListByHost(
	ctx context.Context,
	id int64,
	limit, offset int,
) (HistoryPage, error) {
	if err := validateHistoryRequest(id, limit, offset); err != nil {
		return HistoryPage{}, err
	}

	return s.repo.ListByHost(ctx, id, limit, offset)
}

func (s *Service) ListByAudit(
	ctx context.Context,
	id int64,
	limit, offset int,
) (HistoryPage, error) {
	if err := validateHistoryRequest(id, limit, offset); err != nil {
		return HistoryPage{}, err
	}

	return s.repo.ListByAudit(ctx, id, limit, offset)
}
