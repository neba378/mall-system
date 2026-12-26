package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func sign(secret, issuer string, expires time.Time) string {
	b64 := base64.RawURLEncoding.EncodeToString
	text := b64([]byte(`{"alg":"HS256","typ":"JWT"}`)) + "." + b64(fmt.Appendf(nil, `{"iss":%q,"exp":%d}`, issuer, expires.Unix()))
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(text))
	return text + "." + b64(mac.Sum(nil))
}

func TestOnlyTheSiteMayCallTheAPI(t *testing.T) {
	h := New(nil, Config{ProxySecret: "right", SiteURL: "https://site.example", AuthPerMinute: 2})
	soon := time.Now().Add(time.Minute)
	call := func(signature, ip string) int {
		r := httptest.NewRequest("POST", "https://api.example/api/auth/login", nil)
		r.Header.Set("Origin", "https://site.example") // an older browser: no Sec-Fetch-Site
		r.Header.Set("X-Nf-Sign", signature)
		r.Header.Set("X-Nf-Client-Connection-Ip", ip)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Header().Get("Cache-Control") != "private, no-store" {
			t.Error("the answer may be stored")
		}
		return w.Code
	}
	for name, signature := range map[string]string{
		"nothing": "", "nonsense": "a.b.c", "other secret": sign("wrong", "netlify", soon),
		"other sender": sign("right", "someone", soon), "too old": sign("right", "netlify", time.Now().Add(-time.Minute)),
	} {
		if got := call(signature, "1.1.1.1"); got != 403 {
			t.Errorf("%s: got %d, want 403", name, got)
		}
	}
	// 400: the request got through, and only its empty form is refused. Each visitor has their own limit.
	good := sign("right", "netlify", soon)
	for i, want := range []int{400, 400, 429} {
		if got := call(good, "2.2.2.2"); got != want {
			t.Errorf("attempt %d: got %d, want %d", i+1, got, want)
		}
	}
	if got := call(good, "3.3.3.3"); got != 400 {
		t.Errorf("another visitor: got %d, want 400", got)
	}

	r := httptest.NewRequest("POST", "https://api.example/api/auth/login", nil)
	r.Header.Set("Origin", "https://evil.example")
	r.Header.Set("X-Nf-Sign", good)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Errorf("another website: got %d, want 403", w.Code)
	}
}
