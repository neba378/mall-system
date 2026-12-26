package api

import (
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"centurymall/internal/store"
)

func (s *server) movies(c *gin.Context) {
	movies, err := s.db.Movies(c)
	reply(c, 200, movies, err)
}

func (s *server) poster(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	kind, image, err := s.db.Poster(c, id)
	if err != nil {
		fail(c, err)
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Cache-Control", "public, max-age=31536000, immutable") // the address changes with the picture
	c.Data(200, kind, image)
}

// showtime is the page where customers pick seats.
func (s *server) showtime(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	show, err := s.db.PublicShow(c, id)
	if err != nil {
		fail(c, err)
		return
	}
	plan, err := s.db.SeatPlan(c, id, me(c).ID, false)
	reply(c, 200, gin.H{"show": show, "seats": plan}, err)
}

func checkSeats(bad invalid, seats []int64, most int) {
	slices.Sort(seats)
	if len(seats) == 0 {
		bad["seats"] = "Choose at least one seat."
	} else if len(seats) > most || len(slices.Compact(slices.Clone(seats))) != len(seats) {
		bad["seats"] = "Choose fewer seats."
	}
}

func (s *server) hold(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct{ Seats []int64 }
	if !ok || !body(c, &in) {
		return
	}
	bad := invalid{}
	checkSeats(bad, in.Seats, store.MostSeats)
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	user := me(c)
	order, err := s.db.HoldSeats(c, store.SeatRequest{Show: id, Seats: in.Seats, Customer: user.ID, Name: user.Name, Phone: user.Phone})
	reply(c, 201, order, err)
}

func (s *server) myOrders(c *gin.Context) {
	orders, err := s.db.MyOrders(c, me(c).ID)
	reply(c, 200, orders, err)
}

func (s *server) myOrder(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		order, err := s.db.MyOrder(c, me(c).ID, id)
		reply(c, 200, order, err)
	}
}

func (s *server) pay(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct{ Succeed bool }
	if !ok || !body(c, &in) {
		return
	}
	if !s.cfg.TestPayments {
		fail(c, &store.Refused{Status: 409, Code: "no_online_payment", Detail: "Online payment is not available yet. Please pay at reception."})
		return
	}
	order, err := s.db.PayOnlineTest(c, me(c).ID, id, in.Succeed)
	reply(c, 200, order, err)
}

func (s *server) reserve(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		order, err := s.db.Reserve(c, me(c).ID, id)
		reply(c, 200, order, err)
	}
}

func (s *server) giveUp(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		done(c, s.db.GiveUp(c, me(c).ID, id))
	}
}

// ---------- Reception ----------

func (s *server) workingShows(c *gin.Context) {
	shows, err := s.db.WorkingShows(c, 7)
	reply(c, 200, shows, err)
}

func (s *server) staffShow(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	show, err := s.db.Show(c, id)
	if err != nil {
		fail(c, err)
		return
	}
	plan, err := s.db.SeatPlan(c, id, 0, true)
	reply(c, 200, gin.H{"show": show, "seats": plan}, err)
}

func (s *server) sell(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct {
		Seats       []int64
		Name, Phone string
	}
	if !ok || !body(c, &in) {
		return
	}
	in.Name, in.Phone = strings.TrimSpace(in.Name), tidyPhone(in.Phone)
	if in.Name == "" {
		in.Name = "Walk-in guest"
	}
	bad := invalid{}
	checkSeats(bad, in.Seats, 40)
	checkText(bad, "name", in.Name, 80)
	if in.Phone != "" && !phoneShape.MatchString(in.Phone) {
		bad["phone"] = "Enter a phone number, such as 0911 234 567."
	}
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	order, err := s.db.SellSeats(c, store.SeatRequest{Show: id, Seats: in.Seats, Name: in.Name, Phone: in.Phone, Seller: me(c).ID})
	reply(c, 201, order, err)
}

func (s *server) findOrders(c *gin.Context) {
	q := c.Query("q")
	if utf8.RuneCountInString(q) > 80 {
		q = ""
	}
	orders, err := s.db.FindOrders(c, q)
	reply(c, 200, orders, err)
}

func (s *server) takeCash(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		order, err := s.db.TakeCash(c, me(c).ID, id)
		reply(c, 200, order, err)
	}
}

func (s *server) refund(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		order, err := s.db.Refund(c, me(c).ID, id)
		reply(c, 200, order, err)
	}
}

// ---------- The door ----------

func (s *server) doorShow(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	show, err := s.db.Show(c, id)
	if err != nil {
		fail(c, err)
		return
	}
	plan, err := s.db.SeatPlan(c, id, 0, true)
	if err != nil {
		fail(c, err)
		return
	}
	scans, err := s.db.RecentScans(c, id)
	reply(c, 200, gin.H{"show": show, "seats": plan, "scans": scans}, err)
}

// scan answers 200 for a refusal too: "do not let them in" is a normal result.
func (s *server) scan(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct{ Code string }
	if !ok || !body(c, &in) {
		return
	}
	entry, err := s.db.CheckIn(c, me(c).ID, id, in.Code)
	reply(c, 200, entry, err)
}
