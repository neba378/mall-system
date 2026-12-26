package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const (
	Customer  = "customer"
	Manager   = "manager"
	Reception = "reception"
	Door      = "door"

	SessionLife = 14 * 24 * time.Hour
)

type User struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Email  string `json:"email"`
	Phone  string `json:"phone"`
	Role   string `json:"role"`
	Active bool   `json:"active"`
}

type NewUser struct{ Name, Email, Phone, Password, Role string }

var (
	ErrEmailTaken = errors.New("an account with this email already exists")
	ErrBadLogin   = &Refused{400, "bad_login", "The email or password is not right."}

	// Compared when the email is unknown, so both kinds of failure take as long.
	decoyHash, _ = bcrypt.GenerateFromPassword([]byte("no such account"), bcrypt.DefaultCost)
)

const userColumns = `id, name, email, phone, role, active`

func (s *Store) CreateUser(ctx context.Context, n NewUser) (User, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(n.Password), bcrypt.DefaultCost)
	if err != nil {
		return User{}, err
	}
	rows, err := s.pool.Query(ctx, `INSERT INTO users (name, email, phone, role, password_hash)
		VALUES ($1, $2, $3, $4, $5) RETURNING `+userColumns, n.Name, strings.ToLower(n.Email), n.Phone, n.Role, string(hash))
	if err != nil {
		return User{}, err
	}
	u, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[User])
	if broke(err, uniqueRule) {
		return User{}, ErrEmailTaken
	}
	return u, err
}

func (s *Store) CheckPassword(ctx context.Context, email, password string) (User, error) {
	var u User
	var hash string
	err := s.pool.QueryRow(ctx, `SELECT `+userColumns+`, password_hash FROM users WHERE email = $1`, strings.ToLower(email)).
		Scan(&u.ID, &u.Name, &u.Email, &u.Phone, &u.Role, &u.Active, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		_ = bcrypt.CompareHashAndPassword(decoyHash, []byte(password))
		return User{}, ErrBadLogin
	}
	if err != nil {
		return User{}, err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return User{}, ErrBadLogin
	}
	if !u.Active {
		return User{}, &Refused{403, "account_off", "This account has been switched off. Please ask the manager."}
	}
	return u, nil
}

// SetPassword also signs the account out everywhere.
func (s *Store) SetPassword(ctx context.Context, user int64, password string) error {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `UPDATE users SET password_hash = $2 WHERE id = $1`, user, string(hash)); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, user)
		return err
	})
}

// StaffList is everyone who works at the cinema.
func (s *Store) StaffList(ctx context.Context) ([]User, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+userColumns+` FROM users WHERE role <> 'customer' ORDER BY active DESC, role, name`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[User])
}

// UpdateStaff changes a staff account. An account that is switched off is signed out at once.
func (s *Store) UpdateStaff(ctx context.Context, manager, id int64, role string, active bool) error {
	if manager == id {
		return refuse("own_account", "You cannot change your own role or switch yourself off.")
	}
	return s.tx(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE users SET role = $2, active = $3 WHERE id = $1 AND role <> 'customer'`, id, role, active)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return ErrNotFound
		}
		if !active {
			_, err = tx.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, id)
		}
		return err
	})
}

func (s *Store) StaffMember(ctx context.Context, id int64) error {
	var found bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE id = $1 AND role <> 'customer')`, id).Scan(&found)
	if err == nil && !found {
		return ErrNotFound
	}
	return err
}

// HasManager is false only before the first manager account exists.
func (s *Store) HasManager(ctx context.Context) (found bool, err error) {
	err = s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE role = 'manager')`).Scan(&found)
	return found, err
}

// ---------- Sessions ----------

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func (s *Store) StartSession(ctx context.Context, userID int64) (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	if _, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE expires_at < now()`); err != nil {
		return "", err
	}
	_, err := s.pool.Exec(ctx, `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
		hashToken(token), userID, time.Now().Add(SessionLife))
	return token, err
}

func (s *Store) SessionUser(ctx context.Context, token string) (User, error) {
	rows, err := s.pool.Query(ctx, `SELECT u.id, u.name, u.email, u.phone, u.role, u.active
		FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`, hashToken(token))
	if err != nil {
		return User{}, err
	}
	u, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[User])
	return u, orNotFound(err)
}

func (s *Store) EndSession(ctx context.Context, token string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, hashToken(token))
	return err
}
