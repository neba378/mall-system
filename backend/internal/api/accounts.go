package api

import (
	"errors"
	"net/http"
	"net/mail"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"centurymall/internal/store"
)

func (s *server) health(c *gin.Context) {
	reply(c, 200, gin.H{"ok": true}, s.db.Ping(c))
}

func (s *server) session(c *gin.Context) {
	var user any
	if u := me(c); u.ID != 0 {
		user = u
	}
	c.JSON(200, gin.H{"user": user, "examples": s.cfg.Examples, "test_payments": s.cfg.TestPayments})
}

func setCookie(c *gin.Context, token string, life time.Duration) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: cookieName, Value: token, Path: "/", MaxAge: int(life.Seconds()), HttpOnly: true, SameSite: http.SameSiteLaxMode,
		// The cookie of an HTTPS visit is never sent over plain HTTP.
		Secure: c.GetHeader("X-Forwarded-Proto") == "https",
	})
}

func (s *server) signIn(c *gin.Context, status int, user store.User) {
	token, err := s.db.StartSession(c, user.ID)
	if err != nil {
		fail(c, err)
		return
	}
	setCookie(c, token, store.SessionLife)
	c.JSON(status, user)
}

// ---------- Checks ----------

func checkText(bad invalid, field, value string, longest int) {
	if value == "" {
		bad[field] = "This is required."
	} else if utf8.RuneCountInString(value) > longest {
		bad[field] = "This is too long."
	}
}

func checkPassword(bad invalid, field, password string) {
	if utf8.RuneCountInString(password) < 8 {
		bad[field] = "Use at least 8 characters."
	} else if len(password) > 72 { // the most bcrypt can use
		bad[field] = "Use at most 72 characters."
	}
}

var phoneShape = regexp.MustCompile(`^\+?[0-9]{9,15}$`)

func tidyPhone(phone string) string {
	return strings.NewReplacer(" ", "", "-", "", "(", "", ")", "").Replace(phone)
}

type accountBody struct{ Name, Email, Phone, Password, Role string }

// createAccount is shared by people who register and by the manager who adds staff.
func (s *server) createAccount(c *gin.Context, in accountBody, needsPhone bool) (store.User, bool) {
	in.Name, in.Email, in.Phone = strings.TrimSpace(in.Name), strings.TrimSpace(in.Email), tidyPhone(in.Phone)
	bad := invalid{}
	checkText(bad, "name", in.Name, 80)
	if parsed, err := mail.ParseAddress(in.Email); err != nil || parsed.Address != in.Email || len(in.Email) > 254 {
		bad["email"] = "Enter a valid email address."
	}
	if (in.Phone != "" || needsPhone) && !phoneShape.MatchString(in.Phone) {
		bad["phone"] = "Enter a phone number, such as 0911 234 567."
	}
	checkPassword(bad, "password", in.Password)
	if len(bad) > 0 {
		fail(c, bad)
		return store.User{}, false
	}
	user, err := s.db.CreateUser(c, store.NewUser(in))
	if errors.Is(err, store.ErrEmailTaken) {
		err = invalid{"email": "An account with this email already exists."}
	}
	if err != nil {
		fail(c, err)
		return store.User{}, false
	}
	return user, true
}

// ---------- Everyone ----------

// register only ever makes customers. Staff accounts are made by the manager.
func (s *server) register(c *gin.Context) {
	var in accountBody
	if !body(c, &in) {
		return
	}
	in.Role = store.Customer
	if user, ok := s.createAccount(c, in, true); ok {
		s.signIn(c, 201, user)
	}
}

func (s *server) login(c *gin.Context) {
	var in struct{ Email, Password string }
	if !body(c, &in) {
		return
	}
	user, err := s.db.CheckPassword(c, strings.TrimSpace(in.Email), in.Password)
	if err != nil {
		fail(c, err)
		return
	}
	s.signIn(c, 200, user)
}

func (s *server) logout(c *gin.Context) {
	if token, err := c.Cookie(cookieName); err == nil {
		if err := s.db.EndSession(c, token); err != nil {
			fail(c, err)
			return
		}
	}
	setCookie(c, "", -time.Second)
	c.Status(204)
}

func (s *server) changePassword(c *gin.Context) {
	var in struct{ Current, Password string }
	if !body(c, &in) {
		return
	}
	bad := invalid{}
	checkPassword(bad, "password", in.Password)
	if _, err := s.db.CheckPassword(c, me(c).Email, in.Current); err != nil {
		if !errors.Is(err, store.ErrBadLogin) {
			fail(c, err)
			return
		}
		bad["current"] = "This is not your current password."
	}
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	if err := s.db.SetPassword(c, me(c).ID, in.Password); err != nil {
		fail(c, err)
		return
	}
	s.signIn(c, 200, me(c)) // a new session here; every other device is signed out
}

// ---------- Staff accounts, for the manager ----------

var staffRoles = []string{store.Manager, store.Reception, store.Door}

func (s *server) staff(c *gin.Context) {
	list, err := s.db.StaffList(c)
	reply(c, 200, list, err)
}

func (s *server) createStaff(c *gin.Context) {
	var in accountBody
	if !body(c, &in) {
		return
	}
	if !slices.Contains(staffRoles, in.Role) {
		fail(c, invalid{"role": "Choose a job."})
		return
	}
	if user, ok := s.createAccount(c, in, false); ok {
		c.JSON(201, user)
	}
}

func (s *server) updateStaff(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct {
		Role   string
		Active bool
	}
	if !ok || !body(c, &in) {
		return
	}
	if !slices.Contains(staffRoles, in.Role) {
		fail(c, invalid{"role": "Choose a job."})
		return
	}
	done(c, s.db.UpdateStaff(c, me(c).ID, id, in.Role, in.Active))
}

func (s *server) resetPassword(c *gin.Context) {
	id, ok := param(c, "id")
	var in struct{ Password string }
	if !ok || !body(c, &in) {
		return
	}
	bad := invalid{}
	checkPassword(bad, "password", in.Password)
	if len(bad) > 0 {
		fail(c, bad)
		return
	}
	if err := s.db.StaffMember(c, id); err != nil {
		fail(c, err)
		return
	}
	done(c, s.db.SetPassword(c, id, in.Password))
}

// done answers a change that has nothing to show.
func done(c *gin.Context, err error) {
	if err != nil {
		fail(c, err)
		return
	}
	c.Status(204)
}
