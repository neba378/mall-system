package api

// These tests run against real PostgreSQL, because its locks are what is tested.
// Each test gets its own schema, so they run in parallel and never touch app data.

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"centurymall/internal/store"
)

type app struct {
	*testing.T
	handler http.Handler
	db      *store.Store
	sql     *pgx.Conn
}

func start(t *testing.T) *app {
	t.Helper()
	t.Parallel()
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	schema := "test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	link, _ := url.Parse(base)
	query := link.Query()
	query.Set("options", "-csearch_path="+schema) // Neon ignores a plain search_path
	link.RawQuery = query.Encode()

	conn, err := pgx.Connect(ctx, link.String())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	query.Set("pool_max_conns", "8")
	link.RawQuery = query.Encode()
	db, err := store.Open(ctx, link.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Close()
		_, _ = conn.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
		_ = conn.Close(ctx)
	})
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	return &app{t, New(db, Config{TestPayments: true, AuthPerMinute: 1000}), db, conn}
}

type answer struct {
	status int
	data   map[string]any
	list   []map[string]any
}

func (a *app) call(cookie, method, path string, in any) answer {
	raw, _ := json.Marshal(in)
	r := httptest.NewRequest(method, "/api"+path, bytes.NewReader(raw))
	if cookie != "" {
		r.AddCookie(&http.Cookie{Name: cookieName, Value: cookie})
	}
	w := httptest.NewRecorder()
	a.handler.ServeHTTP(w, r)
	out := answer{status: w.Code}
	if json.Unmarshal(w.Body.Bytes(), &out.data) != nil {
		_ = json.Unmarshal(w.Body.Bytes(), &out.list)
	}
	return out
}

func (a *app) person(name, role string) string {
	a.Helper()
	u, err := a.db.CreateUser(context.Background(), store.NewUser{Name: name, Email: name + "@example.test", Phone: "0911223344", Password: "pw-for-tests", Role: role})
	if err != nil {
		a.Fatal(err)
	}
	token, err := a.db.StartSession(context.Background(), u.ID)
	if err != nil {
		a.Fatal(err)
	}
	return token
}

type m = map[string]any

func (a *app) want(got, want any) {
	a.Helper()
	if fmt.Sprint(got) != fmt.Sprint(want) {
		a.Fatalf("got %v, want %v", got, want)
	}
}

// cinema is one hall of 3 rows of 4 seats, the last row VIP, with one showing.
type cinema struct {
	*app
	manager, desk, door string
	movie, hall, show   int64
	seats               []int64
}

func open(t *testing.T, in time.Duration) *cinema {
	a := start(t)
	c := &cinema{app: a, manager: a.person("manager", "manager"), desk: a.person("desk", "reception"), door: a.person("door", "door")}
	c.movie = c.id(a.call(c.manager, "POST", "/manage/movies", film()))
	c.hall = c.id(a.call(c.manager, "POST", "/manage/halls", m{"name": "Hall", "rows": 3, "per_row": 4, "aisles": []int{2}, "vip_rows": 1}))
	c.show = c.plan(time.Now().Add(in))
	for _, s := range a.call("", "GET", c.at(c.show), nil).data["seats"].([]any) {
		c.seats = append(c.seats, int64(s.(m)["id"].(float64)))
	}
	return c
}

func film() m {
	return m{"title": "Film", "synopsis": "", "genre": "Drama", "minutes": 100, "age": "All", "language": "Amharic", "art": "noir", "active": true}
}

func (c *cinema) id(made answer) int64 {
	c.Helper()
	c.want(made.status, 201)
	return int64(made.data["id"].(float64))
}

func (c *cinema) plan(start time.Time) (id int64) {
	c.Helper()
	if err := c.db.CreateShows(context.Background(), store.ShowInput{Movie: c.movie, Hall: c.hall, Starts: []time.Time{start}, PriceCents: 10000, VipCents: 20000}); err != nil {
		c.Fatal(err)
	}
	if err := c.sql.QueryRow(context.Background(), `SELECT max(id) FROM showtimes`).Scan(&id); err != nil {
		c.Fatal(err)
	}
	return id
}

func (c *cinema) at(show int64) string { return fmt.Sprintf("/showtimes/%d", show) }

func (c *cinema) hold(who string, seats ...int64) answer {
	return c.call(who, "POST", c.at(c.show)+"/hold", m{"seats": seats})
}

func (c *cinema) order(o answer, step string) string {
	return fmt.Sprintf("/orders/%v/%s", o.data["id"], step)
}

// buy holds and pays, and returns the ticket codes.
func (c *cinema) buy(who string, seats ...int64) (answer, []string) {
	c.Helper()
	held := c.hold(who, seats...)
	c.want(held.status, 201)
	paid := c.call(who, "POST", c.order(held, "pay"), m{"succeed": true})
	c.want(paid.status, 200)
	return paid, codes(paid)
}

func codes(o answer) (out []string) {
	for _, t := range o.data["tickets"].([]any) {
		code, _ := t.(m)["code"].(string)
		out = append(out, code)
	}
	return out
}

func (c *cinema) scan(code string) answer {
	return c.call(c.door, "POST", "/door"+c.at(c.show)+"/scan", m{"code": code})
}

func (c *cinema) state(who, prefix string, seat int64) any {
	for _, s := range c.call(who, "GET", prefix+c.at(c.show), nil).data["seats"].([]any) {
		if int64(s.(m)["id"].(float64)) == seat {
			return s.(m)["state"]
		}
	}
	return nil
}

func (c *cinema) run(sql string, args ...any) {
	c.Helper()
	if _, err := c.sql.Exec(context.Background(), sql, args...); err != nil {
		c.Fatal(err)
	}
}

// together runs do n times at the same moment and counts the statuses.
func together(n int, do func(i int) int) map[int]int {
	var wg sync.WaitGroup
	var mu sync.Mutex
	out, gate := map[int]int{}, make(chan struct{})
	for i := range n {
		wg.Go(func() {
			<-gate
			status := do(i)
			mu.Lock()
			out[status]++
			mu.Unlock()
		})
	}
	close(gate)
	wg.Wait()
	return out
}

// ---------- Seats are never sold twice ----------

func TestManyPeopleWantTheSameSeat(t *testing.T) {
	c := open(t, 24*time.Hour)
	people := make([]string, 20)
	for i := range people {
		people[i] = c.person(fmt.Sprint("p", i), "customer")
	}
	got := together(20, func(i int) int { return c.hold(people[i], c.seats[0], c.seats[1+i%3]).status })
	c.want(got[201], 1)
	c.want(got[409], 19)
	var n int
	_ = c.sql.QueryRow(context.Background(), `SELECT count(*) FROM tickets WHERE active`).Scan(&n)
	c.want(n, 2) // all of the winner's seats, and none of the others'
}

func TestReceptionAndOnlineRace(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana := c.person("hana", "customer")
	got := together(10, func(i int) int {
		if i%2 == 0 {
			return c.hold(hana, c.seats[5]).status
		}
		return c.call(c.desk, "POST", "/desk"+c.at(c.show)+"/sell", m{"seats": []int64{c.seats[5]}}).status
	})
	var n int
	_ = c.sql.QueryRow(context.Background(), `SELECT count(*) FROM tickets WHERE active`).Scan(&n)
	c.want(n, 1)
	c.want(got[500], 0)
}

func TestPostgresItselfRefusesASecondTicket(t *testing.T) {
	c := open(t, 24*time.Hour)
	c.buy(c.person("hana", "customer"), c.seats[0])
	_, err := c.sql.Exec(context.Background(), `INSERT INTO tickets (order_id, showtime_id, hall_id, seat_id, price_cents, code)
		SELECT order_id, showtime_id, hall_id, seat_id, 0, 'copy' FROM tickets`)
	c.want(err != nil && strings.Contains(err.Error(), "one_ticket_per_seat"), true)
}

func TestHoldRunsOut(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana, dawit := c.person("hana", "customer"), c.person("dawit", "customer")
	held := c.hold(hana, c.seats[0])
	c.want(codes(held)[0], "") // no code before payment
	c.want(c.state(hana, "", c.seats[0]), "mine")
	c.want(c.state(dawit, "", c.seats[0]), "taken")
	c.want(c.state(c.desk, "/desk", c.seats[0]), "reserved")
	c.want(c.hold(dawit, c.seats[0]).data["code"], "seat_taken")

	c.run(`UPDATE orders SET expires_at = now() - interval '1 second'`)
	c.want(c.state(dawit, "", c.seats[0]), "free")
	c.want(c.call(hana, "POST", c.order(held, "pay"), m{"succeed": true}).data["code"], "expired")
	c.want(c.hold(dawit, c.seats[0]).status, 201)
	c.want(c.call(hana, "POST", c.order(held, "pay"), m{"succeed": true}).data["code"], "expired")
}

func TestPayingAndRunningOutAtTheSameMoment(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana, dawit := c.person("hana", "customer"), c.person("dawit", "customer")
	held := c.hold(hana, c.seats[0])
	c.run(`UPDATE orders SET expires_at = now() + interval '30 milliseconds'`)
	together(12, func(i int) int {
		time.Sleep(time.Duration(i*5) * time.Millisecond)
		if i%2 == 0 {
			return c.call(hana, "POST", c.order(held, "pay"), m{"succeed": true}).status
		}
		return c.hold(dawit, c.seats[0]).status
	})
	var n int
	_ = c.sql.QueryRow(context.Background(), `SELECT count(*) FROM tickets WHERE active`).Scan(&n)
	c.want(n, 1)
}

func TestNewChoiceReplacesTheOldHold(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana := c.person("hana", "customer")
	c.hold(hana, c.seats[0], c.seats[1])
	c.want(c.hold(hana, c.seats[1], c.seats[2]).status, 201)
	c.want(c.state("", "", c.seats[0]), "free")
	c.want(c.hold(hana, c.seats[:9]...).status, 400)
	c.buy(hana, c.seats[:5]...)
	c.want(c.hold(hana, c.seats[5:9]...).data["code"], "too_many")
}

func TestSeatsOfAnotherHall(t *testing.T) {
	c := open(t, 24*time.Hour)
	c.call(c.manager, "POST", "/manage/halls", m{"name": "Other", "rows": 1, "per_row": 1})
	var other int64
	_ = c.sql.QueryRow(context.Background(), `SELECT max(id) FROM seats`).Scan(&other)
	c.want(c.hold(c.person("hana", "customer"), c.seats[0], other).status, 404)
	c.want(c.state("", "", c.seats[0]), "free")
}

// ---------- Paying ----------

func TestPaying(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana := c.person("hana", "customer")
	held := c.hold(hana, c.seats[0], c.seats[11])
	c.want(held.data["total_cents"], 30000) // one normal, one VIP
	c.want(c.call(hana, "POST", c.order(held, "pay"), m{"succeed": false}).status, 402)
	first := c.call(hana, "POST", c.order(held, "pay"), m{"succeed": true})
	again := c.call(hana, "POST", c.order(held, "pay"), m{"succeed": true})
	c.want(first.data["status"], "paid")
	c.want(codes(again), codes(first))
	c.want(c.call(hana, "POST", c.order(held, "cancel"), nil).data["code"], "already_paid")
}

func TestReserveAndPayAtReception(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana := c.person("hana", "customer")
	held := c.hold(hana, c.seats[0])
	reserved := c.call(hana, "POST", c.order(held, "reserve"), nil)
	c.want(reserved.data["status"], "reserved")
	c.want(codes(reserved)[0], "")

	found := c.call(c.desk, "GET", "/desk/orders?q="+strings.ToLower(fmt.Sprint(held.data["ref"])), nil)
	c.want(len(found.list), 1)
	paid := c.call(c.desk, "POST", "/desk"+c.order(held, "pay"), nil)
	c.want(paid.data["status"], "paid")
	c.want(c.scan(codes(paid)[0]).data["result"], "admitted")
	c.want(c.call(c.desk, "POST", "/desk"+c.order(held, "pay"), nil).status, 409)
}

func TestReserveIsRefusedJustBeforeTheMovie(t *testing.T) {
	c := open(t, 35*time.Minute)
	hana := c.person("hana", "customer")
	c.want(c.call(hana, "POST", c.order(c.hold(hana, c.seats[0]), "reserve"), nil).data["code"], "too_late")
}

func TestStartedMovie(t *testing.T) {
	c := open(t, -10*time.Minute)
	c.want(c.hold(c.person("hana", "customer"), c.seats[0]).data["code"], "started")
	// Reception may still let latecomers in.
	c.want(c.call(c.desk, "POST", "/desk"+c.at(c.show)+"/sell", m{"seats": c.seats[:1]}).status, 201)
}

// ---------- The door ----------

func TestTicketWorksOnce(t *testing.T) {
	c := open(t, time.Hour)
	_, code := c.buy(c.person("hana", "customer"), c.seats[0])
	got := map[string]int{}
	var mu sync.Mutex
	together(12, func(int) int {
		out := c.scan(strings.ToLower(strings.ReplaceAll(code[0], "-", " ")))
		mu.Lock()
		got[fmt.Sprint(out.data["result"])]++
		mu.Unlock()
		return out.status
	})
	c.want(got["admitted"], 1)
	c.want(got["already_used"], 11)
	c.want(c.state(c.door, "/door", c.seats[0]), "in") // the seat now shows as taken
	c.want(c.state("", "", c.seats[0]), "taken")
}

func TestRefusalsAtTheDoor(t *testing.T) {
	c := open(t, time.Hour)
	hana := c.person("hana", "customer")
	_, code := c.buy(hana, c.seats[0])
	first := c.show
	c.show = c.plan(time.Now().Add(9 * time.Hour))
	wrong := c.scan(code[0])
	c.want(wrong.data["result"], "wrong_show")
	c.want(wrong.data["guest"], nil)
	c.want(c.state(c.door, "/door", c.seats[0]), "free")
	c.want(c.scan("CML-AAAA-BBBB-CCCC").data["result"], "not_found")
	c.want(c.scan("hello").data["result"], "not_found")

	held := c.hold(hana, c.seats[1])
	var unpaid string
	_ = c.sql.QueryRow(context.Background(), `SELECT code FROM tickets WHERE order_id = $1`, held.data["id"]).Scan(&unpaid)
	c.want(c.scan(unpaid).data["result"], "not_paid")
	c.show = first
	c.want(c.scan(code[0]).data["result"], "admitted")
}

func TestRefund(t *testing.T) {
	c := open(t, time.Hour)
	hana := c.person("hana", "customer")
	order, code := c.buy(hana, c.seats[0])
	c.want(c.call(c.desk, "POST", "/desk"+c.order(order, "refund"), nil).data["status"], "refunded")
	c.want(c.scan(code[0]).data["result"], "not_valid")
	c.want(c.state("", "", c.seats[0]), "free")

	order, code = c.buy(hana, c.seats[0])
	c.scan(code[0])
	c.want(c.call(c.desk, "POST", "/desk"+c.order(order, "refund"), nil).data["code"], "already_used")
}

func TestRefundAndScanAtTheSameMoment(t *testing.T) {
	c := open(t, time.Hour)
	order, code := c.buy(c.person("hana", "customer"), c.seats[0])
	together(8, func(i int) int {
		if i%2 == 0 {
			return c.scan(code[0]).status
		}
		return c.call(c.desk, "POST", "/desk"+c.order(order, "refund"), nil).status
	})
	var both int
	_ = c.sql.QueryRow(context.Background(), `SELECT count(*) FROM tickets t JOIN orders o ON o.id = t.order_id
		WHERE t.checked_in_at IS NOT NULL AND o.status = 'refunded'`).Scan(&both)
	c.want(both, 0)
}

func TestCancelledShowing(t *testing.T) {
	c := open(t, time.Hour)
	hana := c.person("hana", "customer")
	order, code := c.buy(hana, c.seats[0])
	c.hold(hana, c.seats[1])
	c.want(c.call(c.manager, "POST", "/manage"+c.at(c.show)+"/cancel", nil).status, 204)
	c.want(c.scan(code[0]).data["result"], "not_valid")
	c.want(c.hold(hana, c.seats[2]).data["code"], "cancelled")
	c.want(c.call(hana, "GET", c.order(order, "")[:len(c.order(order, ""))-1], nil).data["status"], "refund_due")
	c.want(len(c.call(c.desk, "GET", "/desk/orders", nil).list), 1)
	c.want(c.call(c.desk, "POST", "/desk"+c.order(order, "refund"), nil).data["status"], "refunded")
}

// ---------- The schedule ----------

func TestHallShowsOneMovieAtATime(t *testing.T) {
	c := open(t, 24*time.Hour)
	day := time.Now().In(store.Addis).AddDate(0, 0, 5).Format(time.DateOnly)
	add := func(times ...string) answer {
		return c.call(c.manager, "POST", "/manage/showtimes", m{"movie_id": c.movie, "hall_id": c.hall, "day": day,
			"times": times, "days": 2, "price_cents": 1, "vip_price_cents": 2})
	}
	c.want(add("10:00", "12:00").data["added"], 4) // 100 minutes and 20 for cleaning
	c.want(add("20:00", "13:59").data["code"], "hall_busy")
	c.want(len(c.call(c.manager, "GET", "/manage/showtimes?day="+day, nil).list), 2) // 20:00 was not added either
	c.want(add("25:00").status, 400)
}

// ---------- People see and change only what they may ----------

func TestRoles(t *testing.T) {
	c := open(t, 24*time.Hour)
	hana, dawit := c.person("hana", "customer"), c.person("dawit", "customer")
	order, _ := c.buy(hana, c.seats[0])
	who := map[string]string{"": "", "customer": hana, "reception": c.desk, "door": c.door, "manager": c.manager}
	for _, r := range []struct {
		method, path string
		allowed      string
	}{
		{"GET", "/orders", "customer"},
		{"POST", c.at(c.show) + "/hold", "customer"},
		{"GET", "/desk/showtimes", "reception manager"},
		{"GET", "/desk/orders", "reception manager"},
		{"POST", "/desk" + c.at(c.show) + "/sell", "reception manager"},
		{"POST", "/desk/orders/999/refund", "reception manager"},
		{"GET", "/door/showtimes", "door manager"},
		{"POST", "/door" + c.at(c.show) + "/scan", "door manager"},
		{"GET", "/manage/summary", "manager"},
		{"POST", "/manage/movies", "manager"},
		{"PUT", "/manage/movies/1/poster", "manager"},
		{"POST", "/manage/showtimes", "manager"},
		{"POST", "/manage/showtimes/999/cancel", "manager"},
		{"GET", "/manage/staff", "manager"},
		{"POST", "/manage/staff", "manager"},
		{"PUT", "/manage/staff/1", "manager"},
		{"POST", "/manage/staff/999/password", "manager"},
	} {
		for role, cookie := range who {
			got := c.call(cookie, r.method, r.path, nil).status
			denied := got == 401 || got == 403
			if allowed := role != "" && strings.Contains(r.allowed, role); allowed == denied {
				t.Errorf("%s %s as %q: %d", r.method, r.path, role, got)
			}
		}
	}
	// Somebody else's booking looks as if it did not exist.
	path := fmt.Sprintf("/orders/%v", order.data["id"])
	c.want(c.call(hana, "GET", path, nil).status, 200)
	c.want(c.call(dawit, "GET", path, nil).status, 404)
	c.want(c.call(dawit, "POST", path+"/cancel", nil).status, 404)
	// The public plan names nobody.
	for _, s := range c.call("", "GET", c.at(c.show), nil).data["seats"].([]any) {
		c.want(s.(m)["guest"], nil)
	}
}

func TestRegisteringMakesACustomerOnly(t *testing.T) {
	c := open(t, time.Hour)
	in := m{"name": "Eve", "email": "Eve@example.test", "phone": "0911 22 33 44", "password": "long enough", "role": "manager"}
	made := c.call("", "POST", "/auth/register", in)
	c.want(made.status, 201)
	c.want(made.data["role"], "customer")
	c.want(made.data["phone"], "0911223344")
	c.want(c.call("", "POST", "/auth/register", in).data["fields"].(m)["email"] != nil, true)
	in["phone"], in["password"], in["email"] = "call me", "short", "no"
	c.want(len(c.call("", "POST", "/auth/register", in).data["fields"].(m)), 3)
}

func TestStaffAccounts(t *testing.T) {
	c := open(t, time.Hour)
	made := c.call(c.manager, "POST", "/manage/staff", m{"name": "New", "email": "new@example.test", "password": "first password", "role": "door"})
	id := c.id(made)
	c.want(c.call("", "POST", "/auth/login", m{"email": "new@example.test", "password": "first password"}).status, 200)
	token, _ := c.db.StartSession(context.Background(), id)
	c.want(c.call(token, "GET", "/door/showtimes", nil).status, 200)
	path := fmt.Sprintf("/manage/staff/%d", id)
	c.want(c.call(c.manager, "PUT", path, m{"role": "door", "active": false}).status, 204)
	c.want(c.call(token, "GET", "/door/showtimes", nil).status, 401) // signed out at once
	c.want(c.call("", "POST", "/auth/login", m{"email": "new@example.test", "password": "first password"}).data["code"], "account_off")
	c.want(c.call(c.manager, "POST", path+"/password", m{"password": "second password"}).status, 204)
	c.want(c.call(c.manager, "POST", "/manage/staff", m{"name": "x", "email": "x@example.test", "password": "long enough", "role": "customer"}).status, 400)
}

func TestPosterMustBeAPicture(t *testing.T) {
	c := open(t, time.Hour)
	send := func(raw []byte) int {
		r := httptest.NewRequest("PUT", fmt.Sprintf("/api/manage/movies/%d/poster", c.movie), bytes.NewReader(raw))
		r.AddCookie(&http.Cookie{Name: cookieName, Value: c.manager})
		w := httptest.NewRecorder()
		c.handler.ServeHTTP(w, r)
		return w.Code
	}
	c.want(send([]byte("<svg onload=alert(1)>")), 400)
	c.want(send(append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 100)...)), 204)
	c.want(send(append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 4<<20)...)), 413)
	c.want(c.call("", "GET", "/movies", nil).list[0]["poster"] != float64(0), true)
}

func TestSeedAndSummary(t *testing.T) {
	a := start(t)
	ctx := context.Background()
	for range 2 { // the second time changes nothing
		if err := a.db.Seed(ctx); err != nil {
			t.Fatal(err)
		}
	}
	for _, role := range []string{"manager", "reception", "door", "customer"} {
		u, err := a.db.CheckPassword(ctx, role+"@centurymall.test", store.SeedPassword)
		if err != nil {
			t.Fatal(err)
		}
		a.want(u.Role, role)
	}
	sum, err := a.db.Summary(ctx)
	if err != nil {
		t.Fatal(err)
	}
	a.want(len(sum.Days), 7)
	a.want(sum.Days[6].RevenueCents > 0, true)
	a.want(sum.Days[6].RevenueCents, sum.CashCents+sum.TestCents)
}
