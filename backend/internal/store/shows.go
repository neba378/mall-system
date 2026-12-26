package store

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// Cleaning is the time a hall needs between two movies.
const Cleaning = 20 * time.Minute

type Show struct {
	ID            int64     `json:"id"`
	MovieID       int64     `json:"movie_id"`
	Title         string    `json:"title"`
	Minutes       int       `json:"minutes"`
	Age           string    `json:"age"`
	Language      string    `json:"language"`
	Art           string    `json:"art"`
	Poster        int64     `json:"poster"`
	HallID        int64     `json:"hall_id"`
	Hall          string    `json:"hall"`
	StartsAt      time.Time `json:"starts_at"`
	EndsAt        time.Time `json:"ends_at"`
	PriceCents    int64     `json:"price_cents"`
	VipPriceCents int64     `json:"vip_price_cents"`
	Status        string    `json:"status"`
	Seats         int       `json:"seats"`
	Taken         int       `json:"taken"`      // paid, reserved or being paid for
	CheckedIn     int       `json:"checked_in"` // for staff
}

// A ticket keeps its seat while its order is paid, or not yet out of time.
// Orders that ran out are tidied up when somebody next wants the seats.
const keeps = `(o.status = 'paid' OR (o.status IN ('held', 'reserved') AND o.expires_at > now()))`

const showColumns = `st.id, st.movie_id, m.title, m.minutes, m.age, m.language, m.art, ` + posterVersion + `,
	st.hall_id, h.name, st.starts_at, st.ends_at, st.price_cents, st.vip_price_cents, st.status,
	(SELECT count(*) FROM seats WHERE hall_id = st.hall_id)::int,
	(SELECT count(*) FROM tickets t JOIN orders o ON o.id = t.order_id WHERE t.showtime_id = st.id AND t.active AND ` + keeps + `)::int,
	(SELECT count(*) FROM tickets t WHERE t.showtime_id = st.id AND t.checked_in_at IS NOT NULL)::int`

const showTables = ` FROM showtimes st JOIN movies m ON m.id = st.movie_id JOIN halls h ON h.id = st.hall_id `

func (s *Show) fields() []any {
	return []any{&s.ID, &s.MovieID, &s.Title, &s.Minutes, &s.Age, &s.Language, &s.Art, &s.Poster, &s.HallID, &s.Hall, &s.StartsAt, &s.EndsAt,
		&s.PriceCents, &s.VipPriceCents, &s.Status, &s.Seats, &s.Taken, &s.CheckedIn}
}

func (s *Store) shows(ctx context.Context, where string, args ...any) ([]Show, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+showColumns+showTables+where, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Show])
}

func (s *Store) Show(ctx context.Context, id int64) (Show, error) {
	shows, err := s.shows(ctx, `WHERE st.id = $1`, id)
	if err == nil && len(shows) == 0 {
		err = ErrNotFound
	}
	if err != nil {
		return Show{}, err
	}
	return shows[0], nil
}

// PublicShow hides showings of movies that are not on sale.
func (s *Store) PublicShow(ctx context.Context, id int64) (Show, error) {
	shows, err := s.shows(ctx, `WHERE st.id = $1 AND m.active`, id)
	if err == nil && len(shows) == 0 {
		err = ErrNotFound
	}
	if err != nil {
		return Show{}, err
	}
	shows[0].CheckedIn = 0
	return shows[0], nil
}

// WorkingShows is for reception and the doors: what is on now and in the coming days.
func (s *Store) WorkingShows(ctx context.Context, days int) ([]Show, error) {
	return s.shows(ctx, `WHERE st.ends_at > now() AND st.starts_at < now() + make_interval(days => $1) ORDER BY st.starts_at, st.id`, days)
}

// ShowsOn is one day of the schedule, on the cinema's clock.
func (s *Store) ShowsOn(ctx context.Context, day time.Time) ([]Show, error) {
	return s.shows(ctx, `WHERE st.starts_at >= $1 AND st.starts_at < $1 + interval '1 day' ORDER BY h.id, st.starts_at`, day)
}

type ShowInput struct {
	Movie, Hall          int64
	Starts               []time.Time
	PriceCents, VipCents int64
}

// CreateShows plans all the showings, or none of them.
func (s *Store) CreateShows(ctx context.Context, in ShowInput) error {
	return s.tx(ctx, func(tx pgx.Tx) error {
		var minutes int
		if err := tx.QueryRow(ctx, `SELECT minutes FROM movies WHERE id = $1`, in.Movie).Scan(&minutes); err != nil {
			return orNotFound(err)
		}
		var hall bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM halls WHERE id = $1)`, in.Hall).Scan(&hall); err != nil {
			return err
		} else if !hall {
			return ErrNotFound
		}
		// All in one trip to the database, which may be far away.
		var batch pgx.Batch
		for _, start := range in.Starts {
			batch.Queue(`INSERT INTO showtimes (movie_id, hall_id, starts_at, ends_at, price_cents, vip_price_cents)
				VALUES ($1, $2, $3, $4, $5, $6)`,
				in.Movie, in.Hall, start, start.Add(time.Duration(minutes)*time.Minute+Cleaning), in.PriceCents, in.VipCents)
		}
		results := tx.SendBatch(ctx, &batch)
		defer results.Close()
		for _, start := range in.Starts {
			_, err := results.Exec()
			if broke(err, overlapRule) {
				return refuse("hall_busy", fmt.Sprintf("This hall is already in use on %s. Nothing was added.", start.In(Addis).Format("Mon 2 Jan at 15:04")))
			}
			if err != nil {
				return err
			}
		}
		return results.Close()
	})
}

// CancelShow stops sales and entry. Paid orders wait at reception for their refund.
func (s *Store) CancelShow(ctx context.Context, id int64) error {
	return s.tx(ctx, func(tx pgx.Tx) error {
		show, err := lockShow(ctx, tx, id)
		if err != nil {
			return err
		}
		if show.status == "cancelled" {
			return nil
		}
		var used bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM tickets WHERE showtime_id = $1 AND checked_in_at IS NOT NULL)`, id).Scan(&used); err != nil {
			return err
		}
		if used {
			return refuse("already_started", "Guests are already inside, so this showing cannot be cancelled.")
		}
		_, err = tx.Exec(ctx, `UPDATE showtimes SET status = 'cancelled' WHERE id = $1`, id)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `UPDATE orders SET status = CASE WHEN status = 'paid' THEN 'refund_due' ELSE 'cancelled' END, expires_at = NULL
			WHERE showtime_id = $1 AND status IN ('held', 'reserved', 'paid')`, id)
		return err
	})
}

// ---------- The seat plan ----------

// What a seat looks like. Customers see free, taken and mine; staff see the rest.
const (
	SeatFree     = "free"
	SeatTaken    = "taken"
	SeatMine     = "mine"
	SeatReserved = "reserved" // kept, but not paid for yet
	SeatSold     = "sold"
	SeatIn       = "in" // the guest is sitting there
)

type SeatNow struct {
	Seat
	State string `json:"state"`
	Guest string `json:"guest,omitempty"` // for staff
}

func (s *Store) SeatPlan(ctx context.Context, show, viewer int64, staff bool) ([]SeatNow, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT s.id, s.row_label, s.number, s.x, s.y, s.vip,
		  coalesce(k.status, ''), coalesce(k.customer_id, 0), coalesce(k.name, ''), k.checked_in_at IS NOT NULL
		FROM showtimes st JOIN seats s ON s.hall_id = st.hall_id
		LEFT JOIN LATERAL (
		  SELECT o.status, o.customer_id, o.name, t.checked_in_at FROM tickets t JOIN orders o ON o.id = t.order_id
		  WHERE t.showtime_id = st.id AND t.seat_id = s.id AND t.active AND `+keeps+`) k ON true
		WHERE st.id = $1 ORDER BY s.y, s.x`, show)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (SeatNow, error) {
		var seat SeatNow
		var status, name string
		var owner int64
		var in bool
		err := row.Scan(&seat.ID, &seat.Row, &seat.Number, &seat.X, &seat.Y, &seat.Vip, &status, &owner, &name, &in)
		switch {
		case status == "":
			seat.State = SeatFree
		case !staff && viewer != 0 && owner == viewer:
			seat.State = SeatMine
		case !staff:
			seat.State = SeatTaken
		case in:
			seat.State = SeatIn
		case status == "paid":
			seat.State = SeatSold
		default:
			seat.State = SeatReserved
		}
		if staff {
			seat.Guest = name
		}
		return seat, err
	})
}

type lockedShow struct {
	hall         int64
	starts, ends time.Time
	price, vip   int64
	status       string
	active       bool
}

// lockShow makes everyone who wants seats at one showing take turns.
func lockShow(ctx context.Context, tx pgx.Tx, id int64) (lockedShow, error) {
	var l lockedShow
	err := tx.QueryRow(ctx, `SELECT st.hall_id, st.starts_at, st.ends_at, st.price_cents, st.vip_price_cents, st.status, m.active
		FROM showtimes st JOIN movies m ON m.id = st.movie_id WHERE st.id = $1 FOR NO KEY UPDATE OF st`, id).
		Scan(&l.hall, &l.starts, &l.ends, &l.price, &l.vip, &l.status, &l.active)
	return l, orNotFound(err)
}
