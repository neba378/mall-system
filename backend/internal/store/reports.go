package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

type Day struct {
	Day          string `json:"day"`
	Tickets      int    `json:"tickets"`
	RevenueCents int64  `json:"revenue_cents"`
}

type Summary struct {
	Days      []Day  `json:"days"` // the last seven, today last
	CashCents int64  `json:"cash_cents"`
	TestCents int64  `json:"online_test_cents"`
	RefundDue int    `json:"refund_due"`
	Today     []Show `json:"today"`
}

// Summary counts money by the day it was paid. Refunded orders do not count.
func (s *Store) Summary(ctx context.Context) (Summary, error) {
	var sum Summary
	now := time.Now().In(Addis)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, Addis)
	rows, err := s.pool.Query(ctx, `
		SELECT to_char(d.start AT TIME ZONE 'Africa/Addis_Ababa', 'YYYY-MM-DD'),
		  coalesce(sum((SELECT count(*) FROM tickets t WHERE t.order_id = o.id)), 0)::int, coalesce(sum(o.total_cents), 0)::bigint
		FROM generate_series($1::timestamptz - interval '6 days', $1::timestamptz, interval '1 day') AS d(start)
		LEFT JOIN orders o ON o.status = 'paid' AND o.paid_at >= d.start AND o.paid_at < d.start + interval '1 day'
		GROUP BY d.start ORDER BY d.start`, today)
	if err != nil {
		return sum, err
	}
	if sum.Days, err = pgx.CollectRows(rows, pgx.RowToStructByPos[Day]); err != nil {
		return sum, err
	}
	if err := s.pool.QueryRow(ctx, `SELECT coalesce(sum(total_cents) FILTER (WHERE status = 'paid' AND method = 'cash' AND paid_at >= $1), 0)::bigint,
		  coalesce(sum(total_cents) FILTER (WHERE status = 'paid' AND method = 'online_test' AND paid_at >= $1), 0)::bigint,
		  count(*) FILTER (WHERE status = 'refund_due')
		FROM orders`, today).Scan(&sum.CashCents, &sum.TestCents, &sum.RefundDue); err != nil {
		return sum, err
	}
	sum.Today, err = s.shows(ctx, `WHERE st.starts_at >= $1 AND st.starts_at < $1::timestamptz + interval '1 day' ORDER BY st.starts_at, st.id`, today)
	return sum, err
}
