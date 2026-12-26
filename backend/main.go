package main

import (
	"cmp"
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"centurymall/internal/api"
	"centurymall/internal/store"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context) error {
	db, err := store.Open(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()
	if err := db.Migrate(ctx); err != nil {
		return err
	}
	if len(os.Args) > 1 && os.Args[1] == "programme" { // sample movies and two weeks of showings, then stop
		return db.FillProgramme(ctx, 14)
	}
	seed := os.Getenv("SEED_DATA") == "1"
	if seed {
		if err := db.Seed(ctx); err != nil {
			return err
		}
	}
	if err := firstManager(ctx, db); err != nil {
		return err
	}

	port := cmp.Or(os.Getenv("PORT"), "8000")
	server := &http.Server{
		Addr: ":" + port,
		Handler: api.New(db, api.Config{
			Examples:      seed,
			TestPayments:  os.Getenv("TEST_PAYMENTS") == "1",
			AuthPerMinute: 30,
			OnVercel:      os.Getenv("VERCEL") == "1",
		}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second, // a poster over a slow phone connection
		WriteTimeout:      30 * time.Second,
	}
	go func() {
		<-ctx.Done()
		// Let sales that have already started finish.
		wait, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		_ = server.Shutdown(wait)
	}()
	log.Println("Century Mall API is listening on :" + port)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

// firstManager creates the account that creates all the others, when there is none yet.
func firstManager(ctx context.Context, db *store.Store) error {
	email, password := os.Getenv("MANAGER_EMAIL"), os.Getenv("MANAGER_PASSWORD")
	if found, err := db.HasManager(ctx); err != nil || found {
		return err
	}
	if email == "" || len(password) < 10 {
		return errors.New("there is no manager yet: set MANAGER_EMAIL and MANAGER_PASSWORD (10 characters or more)")
	}
	_, err := db.CreateUser(ctx, store.NewUser{Name: "Manager", Email: email, Password: password, Role: store.Manager})
	if found, _ := db.HasManager(ctx); found {
		return nil // also when another server, starting at the same moment, was first
	}
	return err
}
