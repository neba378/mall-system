package store

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// ---------- Movies ----------

type MovieInput struct {
	Title    string `json:"title"`
	Synopsis string `json:"synopsis"`
	Genre    string `json:"genre"`
	Minutes  int    `json:"minutes"`
	Age      string `json:"age"`
	Language string `json:"language"`
	Art      string `json:"art"`
	Active   bool   `json:"active"`
}

type Movie struct {
	ID int64 `json:"id"`
	MovieInput
	// Changes when a new picture is uploaded; 0 means the drawn poster is used.
	Poster    int64  `json:"poster"`
	Showtimes []Show `json:"showtimes" db:"-"`
}

const posterVersion = `coalesce((SELECT extract(epoch FROM p.updated_at)::bigint FROM posters p WHERE p.movie_id = m.id), 0)`

const movieColumns = `m.id, m.title, m.synopsis, m.genre, m.minutes, m.age, m.language, m.art, m.active, ` + posterVersion

func scanMovie(row pgx.CollectableRow) (Movie, error) {
	m := Movie{Showtimes: []Show{}}
	return m, row.Scan(&m.ID, &m.Title, &m.Synopsis, &m.Genre, &m.Minutes, &m.Age, &m.Language, &m.Art, &m.Active, &m.Poster)
}

// Movies returns what the public sees: movies on sale with their next showings.
func (s *Store) Movies(ctx context.Context) ([]Movie, error) {
	movies, err := s.movies(ctx, `WHERE m.active ORDER BY m.id`)
	if err != nil {
		return nil, err
	}
	shows, err := s.shows(ctx, `WHERE m.active AND st.status = 'scheduled' AND st.starts_at > now()
		AND st.starts_at < now() + interval '21 days' ORDER BY st.starts_at, st.id`)
	if err != nil {
		return nil, err
	}
	at := map[int64]int{}
	for i, m := range movies {
		at[m.ID] = i
	}
	for _, show := range shows {
		if i, ok := at[show.MovieID]; ok {
			show.CheckedIn = 0
			movies[i].Showtimes = append(movies[i].Showtimes, show)
		}
	}
	return movies, nil
}

func (s *Store) AllMovies(ctx context.Context) ([]Movie, error) {
	return s.movies(ctx, `ORDER BY m.active DESC, m.id DESC`)
}

func (s *Store) movies(ctx context.Context, where string, args ...any) ([]Movie, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+movieColumns+` FROM movies m `+where, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanMovie)
}

func (s *Store) CreateMovie(ctx context.Context, in MovieInput) (id int64, err error) {
	err = s.pool.QueryRow(ctx, `INSERT INTO movies (title, synopsis, genre, minutes, age, language, art, active)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
		in.Title, in.Synopsis, in.Genre, in.Minutes, in.Age, in.Language, in.Art, in.Active).Scan(&id)
	return id, err
}

// UpdateMovie leaves showings that are already planned at their own length.
func (s *Store) UpdateMovie(ctx context.Context, id int64, in MovieInput) error {
	tag, err := s.pool.Exec(ctx, `UPDATE movies SET title = $2, synopsis = $3, genre = $4, minutes = $5, age = $6,
		language = $7, art = $8, active = $9 WHERE id = $1`,
		id, in.Title, in.Synopsis, in.Genre, in.Minutes, in.Age, in.Language, in.Art, in.Active)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

func (s *Store) SetPoster(ctx context.Context, movie int64, kind string, image []byte) error {
	tag, err := s.pool.Exec(ctx, `INSERT INTO posters (movie_id, kind, image) SELECT id, $2, $3 FROM movies WHERE id = $1
		ON CONFLICT (movie_id) DO UPDATE SET kind = $2, image = $3, updated_at = now()`, movie, kind, image)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

func (s *Store) Poster(ctx context.Context, movie int64) (kind string, image []byte, err error) {
	err = s.pool.QueryRow(ctx, `SELECT kind, image FROM posters WHERE movie_id = $1`, movie).Scan(&kind, &image)
	return kind, image, orNotFound(err)
}

// ---------- Halls ----------

// Rows are never called I or O, which look like numbers.
const rowNames = "ABCDEFGHJKLMNPQRSTUVWXYZ"

// HallInput describes a plain rectangular hall. Row A is nearest to the screen.
type HallInput struct {
	Name    string `json:"name"`
	Rows    int    `json:"rows"`
	PerRow  int    `json:"per_row"`
	Aisles  []int  `json:"aisles"` // a walkway after these seat numbers
	VipRows int    `json:"vip_rows"`
}

type Hall struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Seats []Seat `json:"seats"`
}

type Seat struct {
	ID     int64  `json:"id"`
	Row    string `json:"row"`
	Number int    `json:"number"`
	X      int    `json:"x"`
	Y      int    `json:"y"`
	Vip    bool   `json:"vip"`
}

func (s *Store) Halls(ctx context.Context) ([]Hall, error) {
	rows, err := s.pool.Query(ctx, `SELECT h.id, h.name, s.id, s.row_label, s.number, s.x, s.y, s.vip
		FROM halls h JOIN seats s ON s.hall_id = h.id ORDER BY h.id, s.y, s.x`)
	if err != nil {
		return nil, err
	}
	halls := []Hall{}
	var h Hall
	var seat Seat
	_, err = pgx.ForEachRow(rows, []any{&h.ID, &h.Name, &seat.ID, &seat.Row, &seat.Number, &seat.X, &seat.Y, &seat.Vip}, func() error {
		if len(halls) == 0 || halls[len(halls)-1].ID != h.ID {
			halls = append(halls, Hall{h.ID, h.Name, nil})
		}
		last := &halls[len(halls)-1]
		last.Seats = append(last.Seats, seat)
		return nil
	})
	return halls, err
}

func (s *Store) CreateHall(ctx context.Context, in HallInput) (id int64, err error) {
	aisle := map[int]bool{}
	for _, n := range in.Aisles {
		aisle[n] = true
	}
	err = s.tx(ctx, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `INSERT INTO halls (name) VALUES ($1) RETURNING id`, in.Name).Scan(&id); err != nil {
			return err
		}
		var seats [][]any
		for row := range in.Rows {
			x := 0
			for n := 1; n <= in.PerRow; n++ {
				seats = append(seats, []any{id, rowNames[row : row+1], n, x, row, row >= in.Rows-in.VipRows})
				x++
				if aisle[n] {
					x++
				}
			}
		}
		_, err := tx.CopyFrom(ctx, pgx.Identifier{"seats"}, []string{"hall_id", "row_label", "number", "x", "y", "vip"}, pgx.CopyFromRows(seats))
		return err
	})
	if broke(err, uniqueRule) {
		return 0, refuse("name_taken", "There is already a hall with this name.")
	}
	return id, err
}

func (s *Store) RenameHall(ctx context.Context, id int64, name string) error {
	tag, err := s.pool.Exec(ctx, `UPDATE halls SET name = $2 WHERE id = $1`, id, name)
	if broke(err, uniqueRule) {
		return refuse("name_taken", "There is already a hall with this name.")
	}
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}
