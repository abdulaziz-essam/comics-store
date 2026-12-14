// Longbox API: catalog, accounts, orders and admin for the Longbox Comics store.
// Standard library only. Run with: go run .   (listens on :4100, override with PORT)
package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"time"
)

//go:embed seed.json
var seedJSON []byte

type App struct {
	store     *Store
	pay       PaymentProvider
	uploadDir string
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

// readJSON decodes a bounded request body and replies 400 itself on failure.
func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if r.ContentLength > 6<<20 {
		fail(w, 413, "Request too large.")
		return false
	}
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(v); err != nil {
		fail(w, 400, "Invalid request body.")
		return false
	}
	return true
}

func withMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		// Auth uses a bearer token (not cookies), so any origin may call the API.
		h.Set("Access-Control-Allow-Origin", "*")
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		h.Set("X-Content-Type-Options", "nosniff")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ensureAdmin creates the first admin account. The password comes from ADMIN_PASSWORD or is
// generated, printed once, and saved next to the database.
func ensureAdmin(s *Store, dataDir string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.db.Users {
		if u.Role == "admin" {
			return
		}
	}
	email := strings.TrimSpace(os.Getenv("ADMIN_EMAIL"))
	if email == "" {
		email = "admin@longbox.local"
	}
	password, generated := os.Getenv("ADMIN_PASSWORD"), false
	if len(password) < 8 {
		password, generated = randHex(7), true
	}
	salt := []byte(randHex(16))
	s.db.Users = append(s.db.Users, User{
		ID: randHex(8), Email: email, Name: "Shop admin", Role: "admin",
		Salt: string(salt), Hash: hashPassword(password, salt), Created: nowISO(),
		State: UserState{Cart: map[string]int{}, Wishlist: []string{}, Pull: []string{}},
	})
	if err := s.save(); err != nil {
		log.Fatal(err)
	}
	if generated {
		note := filepath.Join(dataDir, "ADMIN_PASSWORD.txt")
		_ = os.WriteFile(note, []byte("email: "+email+"\npassword: "+password+"\n"), 0o600)
		log.Printf("created admin account %s (password saved in %s)", email, note)
	} else {
		log.Printf("created admin account %s", email)
	}
}

func main() {
	var seed []Comic
	if err := json.Unmarshal(seedJSON, &seed); err != nil {
		log.Fatal(err)
	}
	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "data"
	}
	store, err := OpenStore(filepath.Join(dataDir, "db.json"), seed)
	if err != nil {
		log.Fatal(err)
	}
	ensureAdmin(store, dataDir)

	app := &App{store: store, pay: mockProvider{}, uploadDir: filepath.Join(dataDir, "uploads")}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/comics", app.listComics)
	mux.HandleFunc("POST /api/comics", app.createComic)
	mux.HandleFunc("PUT /api/comics/{id}", app.updateComic)
	mux.HandleFunc("DELETE /api/comics/{id}", app.deleteComic)
	mux.HandleFunc("POST /api/upload", app.upload)
	mux.HandleFunc("GET /uploads/{name}", app.serveUpload)

	mux.HandleFunc("POST /api/auth/register", app.register)
	mux.HandleFunc("POST /api/auth/login", app.login)
	mux.HandleFunc("POST /api/auth/logout", app.logout)
	mux.HandleFunc("GET /api/me", app.me)
	mux.HandleFunc("PUT /api/me/state", app.putState)

	mux.HandleFunc("GET /api/points", app.myPoints)
	mux.HandleFunc("POST /api/orders", app.createOrder)
	mux.HandleFunc("GET /api/orders", app.myOrders)
	mux.HandleFunc("GET /api/admin/orders", app.allOrders)
	mux.HandleFunc("PUT /api/admin/orders/{id}", app.setOrderStatus)

	port := os.Getenv("PORT")
	if port == "" {
		port = "4100"
	}
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           withMiddleware(mux),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       20 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		log.Printf("Longbox API listening on http://localhost:%s", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
