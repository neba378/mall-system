package store

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

type Scan struct {
	ID        int64     `json:"id"`
	Code      string    `json:"code"`
	Result    string    `json:"result"`
	Seat      string    `json:"seat"`
	CreatedAt time.Time `json:"created_at"`
}

const (
	Admitted    = "admitted"
	AlreadyUsed = "already_used"
	WrongShow   = "wrong_show"
	NotPaid     = "not_paid"
	NotValid    = "not_valid" // cancelled or refunded
	UnknownCode = "not_found"
)

// Entry is the answer to "may this person come in, and where do they sit?".
type Entry struct {
	Admitted bool       `json:"admitted"`
	Result   string     `json:"result"`
	Code     string     `json:"code"`
	Guest    string     `json:"guest,omitempty"`
	Seat     string     `json:"seat,omitempty"`
	SeatID   int64      `json:"seat_id,omitempty"`
	Vip      bool       `json:"vip"`
	UsedAt   *time.Time `json:"used_at,omitempty"`
	// Where a ticket really belongs, when it was shown at the wrong door.
	Other *struct {
		Title    string    `json:"title"`
		Hall     string    `json:"hall"`
		StartsAt time.Time `json:"starts_at"`
	} `json:"other,omitempty"`
}

func (s *Store) RecentScans(ctx context.Context, show int64) ([]Scan, error) {
	rows, err := s.pool.Query(ctx, `SELECT id, code, result, seat, created_at FROM scans WHERE showtime_id = $1 ORDER BY id DESC LIMIT 20`, show)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Scan])
}

// CheckIn decides whether one guest gets in, marks the seat as taken, and records the attempt.
func (s *Store) CheckIn(ctx context.Context, staff, show int64, rawCode string) (Entry, error) {
	if _, err := s.Show(ctx, show); err != nil {
		return Entry{}, err
	}
	var entry Entry
	err := s.tx(ctx, func(tx pgx.Tx) (err error) {
		if entry, err = decide(ctx, tx, staff, show, rawCode); err != nil {
			return err
		}
		entry.Admitted = entry.Result == Admitted
		_, err = tx.Exec(ctx, `INSERT INTO scans (showtime_id, staff_id, code, result, seat) VALUES ($1, $2, $3, $4, $5)`,
			show, staff, entry.Code, entry.Result, entry.Seat)
		return err
	})
	return entry, err
}

func decide(ctx context.Context, tx pgx.Tx, staff, show int64, rawCode string) (Entry, error) {
	entry := Entry{Code: normaliseCode(rawCode), Result: UnknownCode}
	if entry.Code == "" {
		entry.Code = "unreadable code"
		return entry, nil
	}
	// The order row is locked first. Two doors that scan together, or a refund
	// at the same moment, take turns here, and the second sees what the first did.
	var order int64
	var status string
	err := tx.QueryRow(ctx, `SELECT id, CASE WHEN expires_at <= now() THEN 'expired' ELSE status END FROM orders
		WHERE id = (SELECT order_id FROM tickets WHERE code = $1) FOR UPDATE`, entry.Code).Scan(&order, &status)
	if noRows(err) {
		return entry, nil
	}
	if err != nil {
		return entry, err
	}
	var ticket, ticketShow int64
	var active, vip bool
	var row, title, hall, guest string
	var number int
	var starts time.Time
	var seat int64
	if err := tx.QueryRow(ctx, `SELECT t.id, t.showtime_id, t.active, t.checked_in_at, s.id, s.row_label, s.number, s.vip, o.name, m.title, h.name, st.starts_at
		FROM tickets t JOIN orders o ON o.id = t.order_id JOIN seats s ON s.id = t.seat_id
		JOIN showtimes st ON st.id = t.showtime_id JOIN movies m ON m.id = st.movie_id JOIN halls h ON h.id = st.hall_id
		WHERE t.code = $1`, entry.Code).
		Scan(&ticket, &ticketShow, &active, &entry.UsedAt, &seat, &row, &number, &vip, &guest, &title, &hall, &starts); err != nil {
		return entry, err
	}
	switch {
	case status == Held || status == Reserved:
		entry.Result = NotPaid
	case status != Paid || !active:
		entry.Result = NotValid
	case ticketShow != show:
		entry.Result = WrongShow
	case entry.UsedAt != nil:
		entry.Result = AlreadyUsed
	default:
		entry.Result = Admitted
	}
	if ticketShow != show {
		entry.UsedAt = nil
		entry.Other = &struct {
			Title    string    `json:"title"`
			Hall     string    `json:"hall"`
			StartsAt time.Time `json:"starts_at"`
		}{title, hall, starts}
		return entry, nil
	}
	entry.Seat, entry.SeatID, entry.Vip, entry.Guest = fmt.Sprintf("%s%d", row, number), seat, vip, guest
	if entry.Result == Admitted {
		_, err = tx.Exec(ctx, `UPDATE tickets SET checked_in_at = now(), checked_in_by = $2 WHERE id = $1`, ticket, staff)
	}
	return entry, err
}
