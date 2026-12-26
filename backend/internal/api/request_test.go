package api

import (
	"net/http/httptest"
	"testing"
)

// These need no database: the requests are refused before it is asked anything.

func attempt(t *testing.T, cfg Config, headers map[string]string) int {
	t.Helper()
	return attempts(t, cfg, headers)[0]
}

func attempts(t *testing.T, cfg Config, each ...map[string]string) (codes []int) {
	t.Helper()
	h := New(nil, cfg)
	for _, headers := range each {
		r := httptest.NewRequest("POST", "https://mall.example/api/auth/login", nil)
		for k, v := range headers {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		codes = append(codes, w.Code)
	}
	return codes
}

func TestAnotherWebsiteCannotWrite(t *testing.T) {
	cfg := Config{AuthPerMinute: 9}
	// 400: the request got through, and only its empty form is refused.
	if got := attempt(t, cfg, map[string]string{"Origin": "https://mall.example"}); got != 400 {
		t.Errorf("our own site: got %d, want 400", got)
	}
	if got := attempt(t, cfg, map[string]string{"Origin": "https://evil.example"}); got != 403 {
		t.Errorf("another website: got %d, want 403", got)
	}
}

func TestEachVisitorHasTheirOwnLimit(t *testing.T) {
	const header = "X-Vercel-Forwarded-For"
	one, two := map[string]string{header: "2.2.2.2"}, map[string]string{header: "3.3.3.3"}

	got := attempts(t, Config{AuthPerMinute: 2, OnVercel: true}, one, one, one, two)
	if want := [4]int{400, 400, 429, 400}; [4]int(got) != want {
		t.Errorf("on Vercel: got %v, want %v", got, want)
	}
	// Elsewhere anybody can write this header, so it must not give a new limit.
	got = attempts(t, Config{AuthPerMinute: 2}, one, one, two)
	if want := [3]int{400, 400, 429}; [3]int(got) != want {
		t.Errorf("not on Vercel: got %v, want %v", got, want)
	}
}
