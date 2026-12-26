package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"centurymall/internal/store"
)

// fromSite refuses requests that did not come through our own site on Netlify. Netlify signs
// each request it passes on, so nobody can go around it and pretend to be another visitor.
func (s *server) fromSite(c *gin.Context) {
	if s.cfg.ProxySecret == "" {
		return
	}
	if !signedByNetlify(c.GetHeader("X-Nf-Sign"), s.cfg.ProxySecret, time.Now()) {
		fail(c, &store.Refused{Status: 403, Code: "not_from_site", Detail: "Please use the website."})
		return
	}
	if ip := c.GetHeader("X-Nf-Client-Connection-Ip"); ip != "" {
		c.Set("visitor", ip)
	}
}

// visitor is the address that sign-in attempts are counted for.
func visitor(c *gin.Context) string {
	if ip := c.GetString("visitor"); ip != "" {
		return ip
	}
	return c.ClientIP()
}

// signedByNetlify checks a JSON Web Signature made with HMAC SHA-256.
func signedByNetlify(token, secret string, now time.Time) bool {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return false
	}
	given, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts[0] + "." + parts[1]))
	if !hmac.Equal(given, mac.Sum(nil)) {
		return false
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return false
	}
	var claims struct {
		Issuer  string `json:"iss"`
		Expires int64  `json:"exp"`
	}
	return json.Unmarshal(payload, &claims) == nil && claims.Issuer == "netlify" && now.Unix() <= claims.Expires
}
