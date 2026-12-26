package store

import (
	"context"
	"math/rand/v2"
	"time"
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

	var halls []int64
	for _, h := range []HallInput{
		{"Hall 1", 9, 14, []int{3, 11}, 2}, {"Hall 2", 7, 10, []int{5}, 1}, {"Velvet Room", 4, 6, []int{3}, 4},
	} {
		id, err := s.CreateHall(ctx, h)
		if err != nil {
			return err
		}
		halls = append(halls, id)
	}

	var movies []int64
	for _, m := range []MovieInput{
		{"The Salt Road", "A caravan guide leads her last crossing of the Danakil, with a stranger who knows her name and a storm that will not turn back.", "Adventure", 128, "12+", "Amharic, English subtitles", "desert", true},
		{"Neon Merkato", "In 2089 the market never closes. A repairer of old radios picks up a voice that has been missing for sixty years.", "Science fiction", 117, "14+", "Amharic, English subtitles", "neon", true},
		{"The Golden Lantern", "Two sisters follow a floating lantern over the lake to find out where lost wishes go. A gentle animated film for everyone.", "Family", 92, "All", "Amharic", "lantern", true},
		{"Midnight on Churchill", "One street, one rainy night, and a detective who has until sunrise to prove he was somewhere else.", "Thriller", 104, "16+", "English", "noir", true},
		{"The Last Projectionist", "When the old cinema gets its closing notice, the man in the booth plays one more reel, and the whole neighbourhood is in it.", "Drama", 111, "All", "Amharic, English subtitles", "reel", true},
		{"Derby Night, Live", "The big match on the biggest screen in town, with stadium sound. Wear your colours.", "Live sport", 110, "All", "Live commentary", "stadium", true},
	} {
		id, err := s.CreateMovie(ctx, m)
		if err != nil {
			return err
		}
		movies = append(movies, id)
	}

	// Today starts within the hour, so there is always something to try. Then a normal week.
	now := time.Now().In(Addis)
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, Addis)
	prices := [][2]int64{{25000, 40000}, {22000, 35000}, {50000, 50000}}
	for h, hall := range halls {
		for day := range 7 {
			next := midnight.AddDate(0, 0, day).Add(time.Duration(11*60+h*30) * time.Minute)
			if first := now.Truncate(30 * time.Minute).Add(time.Duration(60+h*30) * time.Minute); day == 0 && first.After(next) {
				next = first
			}
			last := midnight.AddDate(0, 0, day).Add(21*time.Hour + 30*time.Minute)
			for n := 0; n == 0 && day == 0 || !next.After(last); n++ {
				if n == 0 && day > 0 && next.After(last) {
					break
				}
				movie := movies[(h*2+day+n)%len(movies)]
				if err := s.CreateShows(ctx, ShowInput{movie, hall, []time.Time{next}, prices[h][0], prices[h][1]}); err != nil {
					return err
				}
				next = next.Add(3 * time.Hour)
			}
		}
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
