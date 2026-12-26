package store

import (
	"context"
	"crypto/rand"
	"errors"
	"math/big"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	HoldTime  = 10 * time.Minute // to finish paying online
	PayBefore = 30 * time.Minute // unpaid reservations end this long before the movie
	MostSeats = 8                // for one customer at one showing

	Held      = "held"
	Reserved  = "reserved"
	Paid      = "paid"
	Expired   = "expired"
	Cancelled = "cancelled"
	RefundDue = "refund_due"
	Refunded  = "refunded"
)

type Ticket struct {
	ID          int64      `json:"id"`
	Code        string     `json:"code,omitempty"` // only once it is paid
	Row         string     `json:"row"`
	Number      int        `json:"number"`
	Vip         bool       `json:"vip"`
	PriceCents  int64      `json:"price_cents"`
	CheckedInAt *time.Time `json:"checked_in_at"`
}

type Order struct {
	ID         int64      `json:"id"`
	Ref        string     `json:"ref"`
	Status     string     `json:"status"`
	Method     string     `json:"method"`
	Name       string     `json:"name"`
	Phone      string     `json:"phone"`
	TotalCents int64      `json:"total_cents"`
	ExpiresAt  *time.Time `json:"expires_at"`
	CreatedAt  time.Time  `json:"created_at"`
	PaidAt     *time.Time `json:"paid_at"`
	Show       Show       `json:"show"`
	Tickets    []Ticket   `json:"tickets"`
}

// ---------- Codes ----------

// No 0/O or 1/I/L, so a code can be read aloud or typed at a dark entrance.
const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

func randomCode(n int) (string, error) {
	b := make([]byte, n)
	for i := range b {
		k, err := rand.Int(rand.Reader, big.NewInt(int64(len(alphabet))))
		if err != nil {
			return "", err
		}
		b[i] = alphabet[k.Int64()]
	}
	return string(b), nil
}

// ticketCode is CML-XXXX-XXXX-XXXX: about 59 random bits, not guessable at a door.
func ticketCode() (string, error) {
	c, err := randomCode(12)
	if err != nil {
		return "", err
	}
	return "CML-" + c[:4] + "-" + c[4:8] + "-" + c[8:], nil
}

func onlyCode(raw string) string {
	return strings.Map(func(r rune) rune {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			return r
		}
		return -1
	}, strings.ToUpper(raw))
}

// normaliseCode accepts lower case, spaces and missing dashes from staff who type.
func normaliseCode(raw string) string {
	clean := onlyCode(raw)
	if len(clean) == 15 {
		clean = strings.TrimPrefix(clean, "CML")
	}
	if len(clean) != 12 {
		return ""
	}
	return "CML-" + clean[:4] + "-" + clean[4:8] + "-" + clean[8:]
}

// ---------- Taking seats ----------

type SeatRequest struct {
	Show        int64
	Seats       []int64
	Customer    int64 // 0 at reception
	Name, Phone string
	Seller      int64 // the receptionist who took cash, or 0
}

// HoldSeats keeps seats for a customer for ten minutes. A new choice replaces their old one.
func (s *Store) HoldSeats(ctx context.Context, r SeatRequest) (Order, error) {
	id, err := s.takeSeats(ctx, r)
	if err != nil {
		return Order{}, err
	}
	return s.MyOrder(ctx, r.Customer, id)
}

// SellSeats is a sale at reception: the money is already on the counter.
func (s *Store) SellSeats(ctx context.Context, r SeatRequest) (Order, error) {
	id, err := s.takeSeats(ctx, r)
	if err != nil {
		return Order{}, err
	}
	return s.order(ctx, `WHERE o.id = $1`, id)
}

var errSeatGone = refuse("seat_taken", "Somebody has just taken one of these seats. Please choose again.")

func (s *Store) takeSeats(ctx context.Context, r SeatRequest) (id int64, err error) {
	err = s.tx(ctx, func(tx pgx.Tx) error {
		show, err := lockShow(ctx, tx, r.Show)
		if err != nil {
			return err
		}
		now := time.Now()
		switch {
		case show.status != "scheduled":
			return refuse("cancelled", "This showing has been cancelled.")
		case r.Seller == 0 && !show.active:
			return ErrNotFound
		case r.Seller == 0 && !show.starts.After(now):
			return refuse("started", "This movie has started. Please ask at reception.")
		case !show.ends.After(now):
			return refuse("ended", "This showing is over.")
		}
		if err := tidy(ctx, tx, r.Show); err != nil {
			return err
		}
		if r.Seller == 0 {
			if err := cancelOrders(ctx, tx, `showtime_id = $1 AND customer_id = $2 AND status = 'held'`, r.Show, r.Customer); err != nil {
				return err
			}
			var mine int
			if err := tx.QueryRow(ctx, `SELECT count(*) FROM tickets t JOIN orders o ON o.id = t.order_id
				WHERE t.showtime_id = $1 AND t.active AND o.customer_id = $2`, r.Show, r.Customer).Scan(&mine); err != nil {
				return err
			}
			if mine+len(r.Seats) > MostSeats {
				return refuse("too_many", "You can book up to 8 seats for one showing. For a larger group, please ask at reception.")
			}
		}

		// Seats of another hall are simply not found.
		rows, err := tx.Query(ctx, `SELECT id, vip FROM seats WHERE hall_id = $1 AND id = ANY($2)`, show.hall, r.Seats)
		if err != nil {
			return err
		}
		prices := map[int64]int64{}
		var seat, total int64
		var vip bool
		if _, err := pgx.ForEachRow(rows, []any{&seat, &vip}, func() error {
			prices[seat] = show.price
			if vip {
				prices[seat] = show.vip
			}
			total += prices[seat]
			return nil
		}); err != nil {
			return err
		}
		if len(prices) != len(r.Seats) {
			return ErrNotFound
		}

		ref, err := randomCode(6)
		if err != nil {
			return err
		}
		if r.Seller == 0 {
			err = tx.QueryRow(ctx, `INSERT INTO orders (ref, showtime_id, customer_id, name, phone, status, total_cents, expires_at)
				VALUES ($1, $2, $3, $4, $5, 'held', $6, $7) RETURNING id`,
				ref, r.Show, r.Customer, r.Name, r.Phone, total, now.Add(HoldTime)).Scan(&id)
		} else {
			err = tx.QueryRow(ctx, `INSERT INTO orders (ref, showtime_id, name, phone, status, method, total_cents, paid_at, taken_by)
				VALUES ($1, $2, $3, $4, 'paid', 'cash', $5, now(), $6) RETURNING id`,
				ref, r.Show, r.Name, r.Phone, total, r.Seller).Scan(&id)
		}
		if err != nil {
			return err
		}
		for _, seat := range r.Seats {
			code, err := ticketCode()
			if err != nil {
				return err
			}
			_, err = tx.Exec(ctx, `INSERT INTO tickets (order_id, showtime_id, hall_id, seat_id, price_cents, code)
				VALUES ($1, $2, $3, $4, $5, $6)`, id, r.Show, show.hall, seat, prices[seat], code)
			if broke(err, uniqueRule) { // one_ticket_per_seat: somebody was faster
				return errSeatGone
			}
			if err != nil {
				return err
			}
		}
		return nil
	})
	return id, err
}

// tidy frees the seats of orders at this showing that ran out of time.
func tidy(ctx context.Context, tx pgx.Tx, show int64) error {
	_, err := tx.Exec(ctx, `
		WITH late AS (UPDATE orders SET status = 'expired', expires_at = NULL
		  WHERE showtime_id = $1 AND status IN ('held', 'reserved') AND expires_at <= now() RETURNING id)
		UPDATE tickets SET active = false WHERE order_id IN (SELECT id FROM late)`, show)
	return err
}

func cancelOrders(ctx context.Context, tx pgx.Tx, where string, args ...any) error {
	_, err := tx.Exec(ctx, `
		WITH gone AS (UPDATE orders SET status = 'cancelled', expires_at = NULL WHERE `+where+` RETURNING id)
		UPDATE tickets SET active = false WHERE order_id IN (SELECT id FROM gone)`, args...)
	return err
}

// ---------- After the seats are held. The order row is locked for every step. ----------

type lockedOrder struct {
	status  string
	expires *time.Time
	starts  time.Time
	ends    time.Time
}

// change locks an order that matches, and lets do decide what happens to it.
func (s *Store) change(ctx context.Context, order int64, customer int64, do func(pgx.Tx, lockedOrder) error) error {
	return s.tx(ctx, func(tx pgx.Tx) error {
		var o lockedOrder
		if err := tx.QueryRow(ctx, `SELECT o.status, o.expires_at, st.starts_at, st.ends_at
			FROM orders o JOIN showtimes st ON st.id = o.showtime_id
			WHERE o.id = $1 AND ($2 = 0 OR o.customer_id = $2) FOR UPDATE OF o`, order, customer).
			Scan(&o.status, &o.expires, &o.starts, &o.ends); err != nil {
			return orNotFound(err)
		}
		if o.expires != nil && !o.expires.After(time.Now()) {
			o.status = Expired
		}
		return do(tx, o)
	})
}

var errOutOfTime = refuse("expired", "The time to pay has run out and the seats are free again. Please choose your seats once more.")

func notOpen(status string) error {
	switch status {
	case Expired:
		return errOutOfTime
	case Cancelled, RefundDue, Refunded:
		return refuse("cancelled", "This booking has been cancelled.")
	}
	return refuse("not_possible", "This booking cannot be changed any more.")
}

// PayOnlineTest stands in for a payment company. Paying twice changes nothing.
func (s *Store) PayOnlineTest(ctx context.Context, customer, order int64, succeeds bool) (Order, error) {
	err := s.change(ctx, order, customer, func(tx pgx.Tx, o lockedOrder) error {
		if o.status == Paid {
			return nil
		}
		if o.status != Held && o.status != Reserved {
			return notOpen(o.status)
		}
		if !succeeds {
			return &Refused{402, "payment_failed", "The payment was declined. You were not charged, and your seats are still held."}
		}
		_, err := tx.Exec(ctx, `UPDATE orders SET status = 'paid', method = 'online_test', paid_at = now(), expires_at = NULL WHERE id = $1`, order)
		return err
	})
	if err != nil {
		return Order{}, err
	}
	return s.MyOrder(ctx, customer, order)
}

// Reserve keeps the seats until shortly before the movie, to be paid at reception.
func (s *Store) Reserve(ctx context.Context, customer, order int64) (Order, error) {
	err := s.change(ctx, order, customer, func(tx pgx.Tx, o lockedOrder) error {
		if o.status == Reserved {
			return nil
		}
		if o.status != Held {
			return notOpen(o.status)
		}
		until := o.starts.Add(-PayBefore)
		if !until.After(time.Now().Add(HoldTime)) {
			return refuse("too_late", "This movie starts soon, so please pay online now or buy at reception.")
		}
		_, err := tx.Exec(ctx, `UPDATE orders SET status = 'reserved', expires_at = $2 WHERE id = $1`, order, until)
		return err
	})
	if err != nil {
		return Order{}, err
	}
	return s.MyOrder(ctx, customer, order)
}

// GiveUp frees seats that are not paid for.
func (s *Store) GiveUp(ctx context.Context, customer, order int64) error {
	return s.change(ctx, order, customer, func(tx pgx.Tx, o lockedOrder) error {
		switch o.status {
		case Held, Reserved:
			return cancelOrders(ctx, tx, `id = $1`, order)
		case Paid:
			return refuse("already_paid", "This booking is paid. Reception can cancel it and give your money back.")
		}
		return nil
	})
}

// TakeCash is a customer paying for their reservation at reception.
func (s *Store) TakeCash(ctx context.Context, seller, order int64) (Order, error) {
	err := s.change(ctx, order, 0, func(tx pgx.Tx, o lockedOrder) error {
		if o.status != Held && o.status != Reserved {
			if o.status == Paid {
				return refuse("already_paid", "This booking is already paid.")
			}
			return notOpen(o.status)
		}
		_, err := tx.Exec(ctx, `UPDATE orders SET status = 'paid', method = 'cash', paid_at = now(), expires_at = NULL, taken_by = $2 WHERE id = $1`, order, seller)
		return err
	})
	if err != nil {
		return Order{}, err
	}
	return s.order(ctx, `WHERE o.id = $1`, order)
}

// Refund gives the money back and frees the seats, as long as nobody has gone in.
func (s *Store) Refund(ctx context.Context, seller, order int64) (Order, error) {
	err := s.change(ctx, order, 0, func(tx pgx.Tx, o lockedOrder) error {
		if o.status != Paid && o.status != RefundDue {
			return refuse("not_paid", "There is no payment to give back for this booking.")
		}
		var used bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM tickets WHERE order_id = $1 AND checked_in_at IS NOT NULL)`, order).Scan(&used); err != nil {
			return err
		}
		if used {
			return refuse("already_used", "A guest from this booking is already inside.")
		}
		if _, err := tx.Exec(ctx, `UPDATE orders SET status = 'refunded', refunded_at = now(), refunded_by = $2 WHERE id = $1`, order, seller); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `UPDATE tickets SET active = false WHERE order_id = $1`, order)
		return err
	})
	if err != nil {
		return Order{}, err
	}
	return s.order(ctx, `WHERE o.id = $1`, order)
}

// ---------- Reading orders ----------

func (s *Store) MyOrder(ctx context.Context, customer, id int64) (Order, error) {
	return s.order(ctx, `WHERE o.id = $1 AND o.customer_id = $2`, id, customer)
}

func (s *Store) MyOrders(ctx context.Context, customer int64) ([]Order, error) {
	return s.orders(ctx, `WHERE o.customer_id = $1 AND o.status NOT IN ('cancelled', 'expired')
		AND (o.expires_at IS NULL OR o.expires_at > now()) ORDER BY st.starts_at DESC, o.id DESC LIMIT 100`, customer)
}

// FindOrders helps reception: by booking number, ticket code, phone or name.
func (s *Store) FindOrders(ctx context.Context, q string) ([]Order, error) {
	q = strings.TrimSpace(q)
	if q == "" { // nothing typed: what is waiting for reception
		return s.orders(ctx, `WHERE o.status = 'refund_due' OR (o.status = 'reserved' AND o.expires_at > now())
			ORDER BY o.status = 'refund_due' DESC, st.starts_at, o.id LIMIT 50`)
	}
	like := "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q) + "%"
	return s.orders(ctx, `WHERE o.status <> 'held' AND (o.ref = $1 OR o.name ILIKE $2 OR o.phone LIKE $2
		OR EXISTS (SELECT 1 FROM tickets t WHERE t.order_id = o.id AND t.code = $3))
		ORDER BY o.id DESC LIMIT 30`, onlyCode(q), like, normaliseCode(q))
}

func (s *Store) order(ctx context.Context, where string, args ...any) (Order, error) {
	orders, err := s.orders(ctx, where, args...)
	if err != nil {
		return Order{}, err
	}
	if len(orders) == 0 {
		return Order{}, ErrNotFound
	}
	return orders[0], nil
}

func (s *Store) orders(ctx context.Context, where string, args ...any) ([]Order, error) {
	rows, err := s.pool.Query(ctx, `SELECT o.id, o.ref,
		  CASE WHEN o.expires_at <= now() THEN 'expired' ELSE o.status END,
		  o.method, o.name, o.phone, o.total_cents, o.expires_at, o.created_at, o.paid_at, `+showColumns+`
		FROM orders o JOIN showtimes st ON st.id = o.showtime_id JOIN movies m ON m.id = st.movie_id JOIN halls h ON h.id = st.hall_id `+where, args...)
	if err != nil {
		return nil, err
	}
	orders, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Order, error) {
		o := Order{Tickets: []Ticket{}}
		err := row.Scan(append([]any{&o.ID, &o.Ref, &o.Status, &o.Method, &o.Name, &o.Phone, &o.TotalCents, &o.ExpiresAt, &o.CreatedAt, &o.PaidAt},
			o.Show.fields()...)...)
		o.Show.CheckedIn = 0
		return o, err
	})
	if err != nil || len(orders) == 0 {
		return orders, err
	}
	at := map[int64]int{}
	ids := make([]int64, len(orders))
	for i, o := range orders {
		at[o.ID], ids[i] = i, o.ID
	}
	rows, err = s.pool.Query(ctx, `SELECT t.order_id, t.id, t.code, s.row_label, s.number, s.vip, t.price_cents, t.checked_in_at
		FROM tickets t JOIN seats s ON s.id = t.seat_id WHERE t.order_id = ANY($1) ORDER BY s.y, s.x`, ids)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var order int64
		var t Ticket
		if err := rows.Scan(&order, &t.ID, &t.Code, &t.Row, &t.Number, &t.Vip, &t.PriceCents, &t.CheckedInAt); err != nil {
			return nil, err
		}
		o := &orders[at[order]]
		if o.Status != Paid {
			t.Code = "" // a code that would not open the door only causes trouble there
		}
		o.Tickets = append(o.Tickets, t)
	}
	return orders, rows.Err()
}

func noRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }
