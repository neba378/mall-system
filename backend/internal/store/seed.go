package store

import (
	"context"
	"math/rand/v2"
)

// SeedPassword belongs to the example accounts only. SEED_DATA=0 leaves all of this out.
const SeedPassword = "century-demo"

// Seed fills an empty database, through the same rules real people go through.
func (s *Store) Seed(ctx context.Context) error {
	var filled bool
	if err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users)`).Scan(&filled); err != nil || filled {
		return err
	}
	people := map[string]User{}
	for _, p := range [][4]string{
		{"manager", "Selamawit Haile", "0911000001", Manager},
		{"reception", "Selam Bekele", "0911000002", Reception},
		{"door", "Abel Girma", "0911000003", Door},
		{"customer", "Hana Tesfaye", "0911000004", Customer},
		{"customer2", "Dawit Alemu", "0911000005", Customer},
	} {
		u, err := s.CreateUser(ctx, NewUser{p[1], p[0] + "@centurymall.test", p[2], SeedPassword, p[3]})
		if err != nil {
			return err
		}
		people[p[0]] = u
	}

	if err := s.FillProgramme(ctx, 7); err != nil {
		return err
	}
	return s.seedSales(ctx, people)
}

func (s *Store) seedSales(ctx context.Context, people map[string]User) error {
	shows, err := s.WorkingShows(ctx, 7)
	if err != nil {
		return err
	}
	names := []string{"Meron", "Yonas", "Bethlehem", "Kaleb", "Liya", "Natnael", "Rahel", "Samuel", "Tsion", "Biruk"}
	r := rand.New(rand.NewPCG(7, 11))
	for i, show := range shows {
		plan, err := s.SeatPlan(ctx, show.ID, 0, true)
		if err != nil {
			return err
		}
		var entries []string
		for range int(float64(len(plan)) * (0.08 + r.Float64()*0.16)) {
			at, group := r.IntN(len(plan)), 1+r.IntN(3)
			var seats []int64
			for k := at; k < min(at+group, len(plan)) && plan[k].Row == plan[at].Row && plan[k].State == SeatFree; k++ {
				seats = append(seats, plan[k].ID)
				plan[k].State = SeatSold
			}
			if len(seats) == 0 {
				continue
			}
			order, err := s.SellSeats(ctx, SeatRequest{Show: show.ID, Seats: seats, Name: names[r.IntN(len(names))], Seller: people["reception"].ID})
			if err != nil {
				return err
			}
			for _, t := range order.Tickets {
				entries = append(entries, t.Code)
			}
		}
		if i == 0 { // the first showing already has some guests inside
			for _, code := range entries[:len(entries)/3] {
				if _, err := s.CheckIn(ctx, people["door"].ID, show.ID, code); err != nil {
					return err
				}
			}
		}
		// One paid booking and one that still has to be paid at reception.
		book := map[int]string{0: "customer", 3: "customer2"}[i]
		if book == "" {
			continue
		}
		var free []int64
		for _, seat := range plan {
			if seat.State == SeatFree && len(free) < 2 {
				free = append(free, seat.ID)
			}
		}
		who := people[book]
		order, err := s.HoldSeats(ctx, SeatRequest{Show: show.ID, Seats: free, Customer: who.ID, Name: who.Name, Phone: who.Phone})
		if err != nil {
			return err
		}
		if book == "customer" {
			_, err = s.PayOnlineTest(ctx, who.ID, order.ID, true)
		} else {
			_, err = s.Reserve(ctx, who.ID, order.ID)
		}
		if err != nil {
			return err
		}
	}
	// Sales at the counter are spread over the past week, so the weekly chart has something to show.
	_, err = s.pool.Exec(ctx, `UPDATE orders SET created_at = created_at - (id % 7) * interval '1 day', paid_at = paid_at - (id % 7) * interval '1 day'
		WHERE method = 'cash' AND status = 'paid'`)
	return err
}
