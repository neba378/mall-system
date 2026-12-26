package store

import (
	"context"
	"time"
)

type sampleHall struct {
	HallInput
	price, vip int64
}

var sampleHalls = []sampleHall{
	{HallInput{"Hall 1", 9, 14, []int{3, 11}, 2}, 25000, 40000},
	{HallInput{"Hall 2", 7, 10, []int{5}, 1}, 22000, 35000},
	{HallInput{"Velvet Room", 4, 6, []int{3}, 4}, 50000, 50000},
}

// Made-up movies. The last two are "coming soon": they get no showings.
var sampleMovies = []MovieInput{
	{"The Salt Road", "A caravan guide leads her last crossing of the Danakil, with a stranger who knows her name and a storm that will not turn back.", "Adventure", 128, "12+", "Amharic, English subtitles", "desert", true},
	{"Neon Merkato", "In 2089 the market never closes. A repairer of old radios picks up a voice that has been missing for sixty years.", "Science fiction", 117, "14+", "Amharic, English subtitles", "neon", true},
	{"The Golden Lantern", "Two sisters follow a floating lantern over the lake to find out where lost wishes go. A gentle animated film for everyone.", "Family", 92, "All", "Amharic", "lantern", true},
	{"Midnight on Churchill", "One street, one rainy night, and a detective who has until sunrise to prove he was somewhere else.", "Thriller", 104, "16+", "English", "noir", true},
	{"The Last Projectionist", "When the old cinema gets its closing notice, the man in the booth plays one more reel, and the whole neighbourhood is in it.", "Drama", 111, "All", "Amharic, English subtitles", "reel", true},
	{"Derby Night, Live", "The big match on the biggest screen in town, with stadium sound. Wear your colours.", "Live sport", 110, "All", "Live commentary", "stadium", true},
	{"Three Cups", "Abol, tona, baraka. Two families, one engagement, and a coffee ceremony nobody is allowed to leave before the third cup.", "Comedy", 98, "All", "Amharic, English subtitles", "coffee", true},
	{"Above Ras Dejen", "A young runner carries a letter over the highest pass in the country, in the one week the snow comes.", "Adventure", 121, "12+", "Amharic, English subtitles", "highland", true},
	{"Entoto Station", "The observatory on the hill has heard from nobody in space for thirty years. Tonight somebody answers in Amharic.", "Science fiction", 134, "12+", "Amharic, English subtitles", "orbit", true},
}

const comingSoon = 2

// FillProgramme gives a cinema the sample movies, halls and showings, but no people and no sales.
// It leaves a day alone when its hall already has showings, so it can run again to add later days.
func (s *Store) FillProgramme(ctx context.Context, days int) error {
	halls, err := s.namedOrNew(ctx, "SELECT name, id FROM halls", len(sampleHalls), func(i int) (string, func() (int64, error)) {
		return sampleHalls[i].Name, func() (int64, error) { return s.CreateHall(ctx, sampleHalls[i].HallInput) }
	})
	if err != nil {
		return err
	}
	movies, err := s.namedOrNew(ctx, "SELECT title, id FROM movies", len(sampleMovies), func(i int) (string, func() (int64, error)) {
		return sampleMovies[i].Title, func() (int64, error) { return s.CreateMovie(ctx, sampleMovies[i]) }
	})
	if err != nil {
		return err
	}
	movies = movies[:len(movies)-comingSoon]

	// Today starts within the hour, so there is always something to try. Then normal days.
	now := time.Now().In(Addis)
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, Addis)
	for h, hall := range halls {
		starts := map[int64][]time.Time{}
		for day := range days {
			date := midnight.AddDate(0, 0, day)
			var busy bool
			if err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM showtimes WHERE hall_id = $1
				AND starts_at < $2::timestamptz + interval '1 day' AND ends_at > $2)`, hall, date).Scan(&busy); err != nil {
				return err
			}
			if busy {
				continue
			}
			next := date.Add(time.Duration(11*60+h*30) * time.Minute)
			if first := now.Truncate(30 * time.Minute).Add(time.Duration(60+h*30) * time.Minute); day == 0 && first.After(next) {
				next = first
			}
			last := date.Add(21*time.Hour + 30*time.Minute)
			for n := 0; n == 0 && day == 0 || !next.After(last); n++ {
				movie := movies[(h*2+date.YearDay()+n)%len(movies)]
				starts[movie] = append(starts[movie], next)
				next = next.Add(3 * time.Hour)
			}
		}
		for movie, times := range starts {
			if err := s.CreateShows(ctx, ShowInput{movie, hall, times, sampleHalls[h].price, sampleHalls[h].vip}); err != nil {
				return err
			}
		}
	}
	return nil
}

// namedOrNew finds things by their name, and makes the ones that are missing.
func (s *Store) namedOrNew(ctx context.Context, query string, n int, item func(int) (string, func() (int64, error))) ([]int64, error) {
	rows, err := s.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	known := map[string]int64{}
	for rows.Next() {
		var name string
		var id int64
		if err := rows.Scan(&name, &id); err != nil {
			return nil, err
		}
		known[name] = id
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var ids []int64
	for i := range n {
		name, create := item(i)
		id, ok := known[name]
		if !ok {
			if id, err = create(); err != nil {
				return nil, err
			}
		}
		ids = append(ids, id)
	}
	return ids, nil
}
