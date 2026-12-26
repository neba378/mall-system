package api

import (
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"centurymall/internal/store"
)

func (s *server) summary(c *gin.Context) {
	sum, err := s.db.Summary(c)
	reply(c, 200, sum, err)
}

// ---------- Movies ----------

func (s *server) allMovies(c *gin.Context) {
	movies, err := s.db.AllMovies(c)
	reply(c, 200, movies, err)
}

func movieBody(c *gin.Context) (in store.MovieInput, ok bool) {
	if !body(c, &in) {
		return in, false
	}
	bad := invalid{}
	for field, text := range map[string]*string{"title": &in.Title, "genre": &in.Genre, "age": &in.Age, "language": &in.Language} {
		*text = strings.TrimSpace(*text)
		checkText(bad, field, *text, 100)
	}
	in.Synopsis = strings.TrimSpace(in.Synopsis)
	if utf8.RuneCountInString(in.Synopsis) > 2000 {
		bad["synopsis"] = "This is too long."
	}
	if in.Minutes < 1 || in.Minutes > 600 {
		bad["minutes"] = "Enter the length in minutes, from 1 to 600."
	}
	if !slices.Contains([]string{"stadium", "desert", "neon", "reel", "lantern", "noir", "coffee", "highland", "orbit"}, in.Art) {
		bad["art"] = "Choose a drawn poster."
	}
	if len(bad) > 0 {
		fail(c, bad)
		return in, false
	}
	return in, true
}

func (s *server) createMovie(c *gin.Context) {
	if in, ok := movieBody(c); ok {
		id, err := s.db.CreateMovie(c, in)
		reply(c, 201, gin.H{"id": id}, err)
	}
}

func (s *server) updateMovie(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	if in, ok := movieBody(c); ok {
		reply(c, 200, gin.H{"id": id}, s.db.UpdateMovie(c, id, in))
	}
}

// setPoster takes the picture itself as the request body.
func (s *server) setPoster(c *gin.Context) {
	id, ok := param(c, "id")
	if !ok {
		return
	}
	image, err := io.ReadAll(c.Request.Body)
	var big *http.MaxBytesError
	if errors.As(err, &big) {
		fail(c, &store.Refused{Status: 413, Code: "too_big", Detail: "This picture is too big. Use one under 3 MB."})
		return
	}
	if err != nil {
		fail(c, err)
		return
	}
	kind := http.DetectContentType(image) // what it is, not what it claims to be
	if !slices.Contains([]string{"image/jpeg", "image/png", "image/webp"}, kind) {
		fail(c, &store.Refused{Status: 400, Code: "not_a_picture", Detail: "Use a JPEG, PNG or WebP picture."})
		return
	}
	done(c, s.db.SetPoster(c, id, kind, image))
}

// ---------- Halls ----------

func (s *server) halls(c *gin.Context) {
	halls, err := s.db.Halls(c)
	reply(c, 200, halls, err)
}

func (s *server) createHall(c *gin.Context) {
	var in store.HallInput
	if !body(c, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	bad := invalid{}
	checkText(bad, "name", in.Name, 60)
	if in.Rows < 1 || in.Rows > 24 {
		bad["rows"] = "Enter 1 to 24 rows."
	}
	if in.PerRow < 1 || in.PerRow > 30 {
		bad["per_row"] = "Enter 1 to 30 seats."
	}
	if in.VipRows < 0 || in.VipRows > in.Rows {
		bad["vip_rows"] = "This is more than the rows in the hall."
	}
	if len(in.Aisles) > 4 || slices.ContainsFunc(in.Aisles, func(n int) bool { return n < 1 || n >= in.PerRow }) {
		bad["aisles"] = "Use up to 4 seat numbers from inside the row."
	}
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	id, err := s.db.CreateHall(c, in)
	reply(c, 201, gin.H{"id": id}, err)
}

func (s *server) renameHall(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct{ Name string }
	if !ok || !body(c, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	bad := invalid{}
	checkText(bad, "name", in.Name, 60)
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	done(c, s.db.RenameHall(c, id, in.Name))
}

// ---------- Showtimes. Days and times are always on the cinema's clock. ----------

func (s *server) schedule(c *gin.Context) {
	day, err := time.ParseInLocation(time.DateOnly, c.Query("day"), store.Addis)
	if err != nil {
		fail(c, invalid{"day": "Choose a day."})
		return
	}
	shows, err := s.db.ShowsOn(c, day)
	reply(c, 200, shows, err)
}

func (s *server) createShows(c *gin.Context) {
	var in struct {
		MovieID    int64    `json:"movie_id"`
		HallID     int64    `json:"hall_id"`
		Day        string   `json:"day"`
		Times      []string `json:"times"`
		Days       int      `json:"days"` // repeat on this many days in a row
		PriceCents int64    `json:"price_cents"`
		VipCents   int64    `json:"vip_price_cents"`
	}
	if !body(c, &in) {
		return
	}
	bad := invalid{}
	if in.MovieID < 1 {
		bad["movie_id"] = "Choose a movie."
	}
	if in.HallID < 1 {
		bad["hall_id"] = "Choose a hall."
	}
	if in.Days < 1 || in.Days > 31 {
		bad["days"] = "Enter 1 to 31 days."
	}
	if len(in.Times) < 1 || len(in.Times) > 12 {
		bad["times"] = "Add at least one time."
	}
	for field, cents := range map[string]int64{"price_cents": in.PriceCents, "vip_price_cents": in.VipCents} {
		if cents < 0 || cents > 10_000_000 {
			bad[field] = "Enter a price from 0 to 100,000 ETB."
		}
	}
	var starts []time.Time
	if len(bad) == 0 {
		for day := range in.Days {
			for _, at := range in.Times {
				start, err := time.ParseInLocation("2006-01-02 15:04", in.Day+" "+at, store.Addis)
				if err != nil {
					bad["times"] = "Check the day and the times."
					break
				}
				start = start.AddDate(0, 0, day)
				if !start.After(time.Now()) {
					bad["times"] = "One of these times has already passed."
				}
				starts = append(starts, start)
			}
		}
	}
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	err := s.db.CreateShows(c, store.ShowInput{Movie: in.MovieID, Hall: in.HallID, Starts: starts, PriceCents: in.PriceCents, VipCents: in.VipCents})
	reply(c, 201, gin.H{"added": len(starts)}, err)
}

func (s *server) cancelShow(c *gin.Context) {
	if id, ok := param(c, "id"); ok {
		done(c, s.db.CancelShow(c, id))
	}
}
