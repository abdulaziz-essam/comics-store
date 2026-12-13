package main

import (
	"crypto/pbkdf2"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"net/http"
	"net/mail"
	"strings"
	"sync"
	"time"
)

const sessionTTL = 30 * 24 * time.Hour

func hashPassword(password string, salt []byte) string {
	key, err := pbkdf2.Key(sha256.New, password, salt, 210_000, 32)
	if err != nil {
		panic(err)
	}
	return hex.EncodeToString(key)
}

func tokenKey(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// loginLimiter allows 10 attempts per IP per 15 minutes.
type limiter struct {
	mu   sync.Mutex
	hits map[string][]time.Time
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	cut := time.Now().Add(-15 * time.Minute)
	kept := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if t.After(cut) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= 10 {
		l.hits[key] = kept
		return false
	}
	l.hits[key] = append(kept, time.Now())
	return true
}

var authLimiter = &limiter{hits: map[string][]time.Time{}}

func clientIP(r *http.Request) string {
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i >= 0 {
		host = host[:i]
	}
	return host
}

type publicUser struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}

func toPublic(u *User) publicUser { return publicUser{u.ID, u.Email, u.Name, u.Role} }

func (s *Store) newSession(userID string) string {
	token := randHex(32)
	s.db.Sessions[tokenKey(token)] = Session{UserID: userID, Exp: time.Now().Add(sessionTTL).Unix()}
	return token
}

// userFrom returns a copy of the signed-in user, or nil. Safe to call without the lock held.
func (s *Store) userFrom(r *http.Request) *User {
	h := r.Header.Get("Authorization")
	token, ok := strings.CutPrefix(h, "Bearer ")
	if !ok || token == "" {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	sess, ok := s.db.Sessions[tokenKey(token)]
	if !ok || sess.Exp < time.Now().Unix() {
		return nil
	}
	for i := range s.db.Users {
		if s.db.Users[i].ID == sess.UserID {
			u := s.db.Users[i]
			return &u
		}
	}
	return nil
}

func (s *Store) findByEmail(email string) *User {
	for i := range s.db.Users {
		if strings.EqualFold(s.db.Users[i].Email, email) {
			return &s.db.Users[i]
		}
	}
	return nil
}

func validEmail(e string) bool {
	a, err := mail.ParseAddress(e)
	return err == nil && a.Address == e && len(e) <= 120
}

func (a *App) register(w http.ResponseWriter, r *http.Request) {
	if !authLimiter.allow(clientIP(r)) {
		fail(w, 429, "Too many attempts, try again later.")
		return
	}
	var in struct{ Email, Password, Name string }
	if !readJSON(w, r, &in) {
		return
	}
	in.Email = strings.TrimSpace(in.Email)
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case !validEmail(in.Email):
		fail(w, 400, "Enter a valid email address.")
		return
	case len(in.Password) < 8 || len(in.Password) > 128:
		fail(w, 400, "Password must be 8 to 128 characters.")
		return
	case in.Name == "" || len(in.Name) > 60:
		fail(w, 400, "Enter your name (up to 60 characters).")
		return
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	if a.store.findByEmail(in.Email) != nil {
		fail(w, 409, "An account with that email already exists.")
		return
	}
	salt := []byte(randHex(16))
	u := User{
		ID: randHex(8), Email: in.Email, Name: in.Name, Role: "customer",
		Salt: string(salt), Hash: hashPassword(in.Password, salt),
		Created: time.Now().UTC().Format(time.RFC3339),
		State:   UserState{Cart: map[string]int{}, Wishlist: []string{}, Pull: []string{}},
	}
	a.store.db.Users = append(a.store.db.Users, u)
	token := a.store.newSession(u.ID)
	if err := a.store.save(); err != nil {
		fail(w, 500, "Could not save.")
		return
	}
	writeJSON(w, 201, map[string]any{"token": token, "user": toPublic(&u), "state": u.State})
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	if !authLimiter.allow(clientIP(r)) {
		fail(w, 429, "Too many attempts, try again later.")
		return
	}
	var in struct{ Email, Password string }
	if !readJSON(w, r, &in) {
		return
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	u := a.store.findByEmail(strings.TrimSpace(in.Email))
	// Always hash so timing does not reveal whether the account exists.
	salt := []byte("x")
	want := ""
	if u != nil {
		salt, want = []byte(u.Salt), u.Hash
	}
	got := hashPassword(in.Password, salt)
	if u == nil || subtle.ConstantTimeCompare([]byte(got), []byte(want)) != 1 {
		fail(w, 401, "Email or password is incorrect.")
		return
	}
	token := a.store.newSession(u.ID)
	_ = a.store.save()
	writeJSON(w, 200, map[string]any{"token": token, "user": toPublic(u), "state": u.State})
}

func (a *App) logout(w http.ResponseWriter, r *http.Request) {
	if token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok {
		a.store.mu.Lock()
		delete(a.store.db.Sessions, tokenKey(token))
		_ = a.store.save()
		a.store.mu.Unlock()
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) me(w http.ResponseWriter, r *http.Request) {
	u := a.store.userFrom(r)
	if u == nil {
		fail(w, 401, "Sign in first.")
		return
	}
	writeJSON(w, 200, map[string]any{"user": toPublic(u), "state": u.State})
}

func (a *App) putState(w http.ResponseWriter, r *http.Request) {
	u := a.store.userFrom(r)
	if u == nil {
		fail(w, 401, "Sign in first.")
		return
	}
	var in UserState
	if !readJSON(w, r, &in) {
		return
	}
	if len(in.Cart) > 60 || len(in.Wishlist) > 300 || len(in.Pull) > 300 {
		fail(w, 400, "Too much data.")
		return
	}
	for k, q := range in.Cart {
		if q < 1 || q > 20 || len(k) > 80 {
			delete(in.Cart, k)
		}
	}
	if in.Cart == nil {
		in.Cart = map[string]int{}
	}
	if in.Wishlist == nil {
		in.Wishlist = []string{}
	}
	if in.Pull == nil {
		in.Pull = []string{}
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	for i := range a.store.db.Users {
		if a.store.db.Users[i].ID == u.ID {
			a.store.db.Users[i].State = in
			break
		}
	}
	if err := a.store.save(); err != nil {
		fail(w, 500, "Could not save.")
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// requireAdmin writes the error and returns nil unless the caller is an admin.
func (a *App) requireAdmin(w http.ResponseWriter, r *http.Request) *User {
	u := a.store.userFrom(r)
	switch {
	case u == nil:
		fail(w, 401, "Sign in first.")
		return nil
	case u.Role != "admin":
		fail(w, 403, "Admins only.")
		return nil
	}
	return u
}
