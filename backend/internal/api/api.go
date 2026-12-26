// Package api turns HTTP requests into calls to the store.
package api

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"centurymall/internal/store"
)

type Config struct {
	Examples      bool // the seeded accounts exist, so the sign-in page may offer them
	TestPayments  bool // the pretend online payment is switched on
	AuthPerMinute int  // sign-in and sign-up attempts per address

	// When Netlify serves the site and passes /api on to us:
	ProxySecret string // only requests signed with this secret are answered
	SiteURL     string // the address people see, such as https://example.netlify.app
}

type server struct {
	db  *store.Store
	cfg Config
}

const cookieName = "century_mall"

func New(db *store.Store, cfg Config) http.Handler {
	s := &server{db, cfg}
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	// Only our own nginx, on a private Docker address, may say who the client is.
	_ = r.SetTrustedProxies([]string{"10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"})

	r.GET("/api/health", s.health) // the host checks this one directly, without a signature
	g := r.Group("/api", neverStore, s.fromSite, limitBody, s.loadUser)
	slow := limitRate(cfg.AuthPerMinute)
	g.GET("/session", s.session)
	g.POST("/auth/register", slow, s.register)
	g.POST("/auth/login", slow, s.login)
	g.POST("/auth/logout", s.logout)
	g.POST("/auth/password", slow, only(store.Customer, store.Manager, store.Reception, store.Door), s.changePassword)

	g.GET("/movies", s.movies)
	g.GET("/movies/:id/poster", s.poster)
	g.GET("/showtimes/:id", s.showtime)

	customer := g.Group("", only(store.Customer))
	customer.POST("/showtimes/:id/hold", s.hold)
	customer.GET("/orders", s.myOrders)
	customer.GET("/orders/:id", s.myOrder)
	customer.POST("/orders/:id/pay", s.pay)
	customer.POST("/orders/:id/reserve", s.reserve)
	customer.POST("/orders/:id/cancel", s.giveUp)

	// Reception and the manager. A manager can stand in for anyone.
	desk := g.Group("/desk", only(store.Reception, store.Manager))
	desk.GET("/showtimes", s.workingShows)
	desk.GET("/showtimes/:id", s.staffShow)
	desk.POST("/showtimes/:id/sell", s.sell)
	desk.GET("/orders", s.findOrders)
	desk.POST("/orders/:id/pay", s.takeCash)
	desk.POST("/orders/:id/refund", s.refund)

	door := g.Group("/door", only(store.Door, store.Manager))
	door.GET("/showtimes", s.workingShows)
	door.GET("/showtimes/:id", s.doorShow)
	door.POST("/showtimes/:id/scan", s.scan)

	manage := g.Group("/manage", only(store.Manager))
	manage.GET("/summary", s.summary)
	manage.GET("/movies", s.allMovies)
	manage.POST("/movies", s.createMovie)
	manage.PUT("/movies/:id", s.updateMovie)
	manage.PUT("/movies/:id/poster", s.setPoster)
	manage.GET("/halls", s.halls)
	manage.POST("/halls", s.createHall)
	manage.PUT("/halls/:id", s.renameHall)
	manage.GET("/showtimes", s.schedule)
	manage.POST("/showtimes", s.createShows)
	manage.POST("/showtimes/:id/cancel", s.cancelShow)
	manage.GET("/staff", s.staff)
	manage.POST("/staff", s.createStaff)
	manage.PUT("/staff/:id", s.updateStaff)
	manage.POST("/staff/:id/password", s.resetPassword)

	r.NoRoute(func(c *gin.Context) { fail(c, store.ErrNotFound) })

	// Refuses writes that another website makes a visitor's browser send (CSRF).
	guard := http.NewCrossOriginProtection()
	if cfg.SiteURL != "" {
		if err := guard.AddTrustedOrigin(strings.TrimRight(cfg.SiteURL, "/")); err != nil {
			log.Printf("SITE_URL is not a web address: %v", err)
		}
	}
	return guard.Handler(r)
}

// ---------- Errors: every one looks like {code, detail, fields?} ----------

type invalid map[string]string

func (invalid) Error() string { return "Please fix the highlighted fields." }

func fail(c *gin.Context, err error) {
	var no *store.Refused
	var bad invalid
	switch {
	case errors.As(err, &no):
		c.AbortWithStatusJSON(no.Status, gin.H{"code": no.Code, "detail": no.Detail})
	case errors.As(err, &bad):
		c.AbortWithStatusJSON(400, gin.H{"code": "invalid", "detail": bad.Error(), "fields": bad})
	default:
		log.Printf("%s %s: %v", c.Request.Method, c.Request.URL.Path, err)
		c.AbortWithStatusJSON(500, gin.H{"code": "server_error", "detail": "Something went wrong on our side. Please try again."})
	}
}

// reply sends the value, or the error if there is one.
func reply(c *gin.Context, status int, value any, err error) {
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(status, value)
}

func body(c *gin.Context, into any) bool {
	if err := c.ShouldBindJSON(into); err != nil {
		fail(c, &store.Refused{Status: 400, Code: "bad_request", Detail: "The request could not be read."})
		return false
	}
	return true
}

func param(c *gin.Context, name string) (int64, bool) {
	id, err := strconv.ParseInt(c.Param(name), 10, 64)
	if err != nil || id < 1 {
		fail(c, store.ErrNotFound)
		return 0, false
	}
	return id, true
}

// ---------- Middleware ----------

// neverStore keeps answers about people out of every cache on the way. Posters say otherwise themselves.
func neverStore(c *gin.Context) { c.Header("Cache-Control", "private, no-store") }

const biggestPoster = 3 << 20

func limitBody(c *gin.Context) {
	size := int64(64 << 10)
	if c.FullPath() == "/api/manage/movies/:id/poster" {
		size = biggestPoster
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, size)
}

func (s *server) loadUser(c *gin.Context) {
	token, err := c.Cookie(cookieName)
	if err != nil || token == "" {
		return
	}
	user, err := s.db.SessionUser(c, token)
	if err == nil {
		c.Set("user", user)
	} else if !errors.Is(err, store.ErrNotFound) {
		fail(c, err)
	}
}

func me(c *gin.Context) store.User {
	user, _ := c.Get("user")
	u, _ := user.(store.User)
	return u
}

func only(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user := me(c)
		if user.ID == 0 {
			fail(c, &store.Refused{Status: 401, Code: "sign_in", Detail: "Please sign in first."})
			return
		}
		for _, r := range roles {
			if user.Role == r {
				return
			}
		}
		fail(c, &store.Refused{Status: 403, Code: "wrong_role", Detail: "Your account cannot do this."})
	}
}

// limitRate counts attempts per address in memory, which is enough for one server.
func limitRate(perMinute int) gin.HandlerFunc {
	var mu sync.Mutex
	seen, minute := map[string]int{}, int64(0)
	return func(c *gin.Context) {
		mu.Lock()
		if now := time.Now().Unix() / 60; now != minute {
			minute = now
			clear(seen)
		}
		who := visitor(c)
		seen[who]++
		tooMany := seen[who] > perMinute
		mu.Unlock()
		if tooMany {
			fail(c, &store.Refused{Status: 429, Code: "slow_down", Detail: "Too many attempts. Please wait a minute."})
		}
	}
}
