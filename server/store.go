package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type Tier struct {
	Grade string  `json:"grade"`
	Price float64 `json:"price"`
}

type Comic struct {
	ID        string   `json:"id"`
	Publisher string   `json:"publisher"`
	Title     string   `json:"title"`
	Subtitle  string   `json:"subtitle"`
	Issue     int      `json:"issue"`
	Price     float64  `json:"price"`
	Stock     int      `json:"stock"`
	Palette   []string `json:"palette"`
	Style     int      `json:"style"`
	Release   string   `json:"release"`
	Blurb     string   `json:"blurb"`
	Featured  bool     `json:"featured"`
	Rare      bool     `json:"rare,omitempty"`
	Bagged    bool     `json:"bagged,omitempty"`
	Tiers     []Tier   `json:"tiers,omitempty"`
	Image     string   `json:"image,omitempty"`
}

type UserState struct {
	Cart     map[string]int `json:"cart"`
	Wishlist []string       `json:"wishlist"`
	Pull     []string       `json:"pull"`
}

type User struct {
	ID      string    `json:"id"`
	Email   string    `json:"email"`
	Name    string    `json:"name"`
	Role    string    `json:"role"` // "customer" | "admin"
	Salt    string    `json:"salt"`
	Hash    string    `json:"hash"`
	Created string    `json:"created"`
	State   UserState `json:"state"`
}

type Session struct {
	UserID string `json:"userId"`
	Exp    int64  `json:"exp"`
}

type OrderItem struct {
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	Subtitle string  `json:"subtitle"`
	Issue    int     `json:"issue"`
	Grade    string  `json:"grade,omitempty"`
	Qty      int     `json:"qty"`
	Price    float64 `json:"price"`
}

type Customer struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Phone   string `json:"phone,omitempty"`
	Address string `json:"address,omitempty"`
}

type Payment struct {
	Method string `json:"method"`
	Status string `json:"status"`
	Ref    string `json:"ref,omitempty"`
}

type Order struct {
	ID          string      `json:"id"`
	Number      string      `json:"number"`
	UserID      string      `json:"userId,omitempty"`
	Created     string      `json:"created"`
	Items       []OrderItem `json:"items"`
	Subtotal    float64     `json:"subtotal"`
	Shipping    float64     `json:"shipping"`
	Total       float64     `json:"total"`
	Customer    Customer    `json:"customer"`
	Fulfillment string      `json:"fulfillment"` // "pickup" | "delivery"
	Payment     Payment     `json:"payment"`
	Status      string      `json:"status"`

	Discount       float64 `json:"discount,omitempty"`       // level perk
	PointsDiscount float64 `json:"pointsDiscount,omitempty"` // paid with points
	PointsUsed     int     `json:"pointsUsed,omitempty"`
	PointsEarned   int     `json:"pointsEarned,omitempty"`
}

type DB struct {
	Comics   []Comic            `json:"comics"`
	Users    []User             `json:"users"`
	Orders   []Order            `json:"orders"`
	Sessions map[string]Session `json:"sessions"` // keyed by sha256(token)
}

// Store is a tiny JSON-file database. Every mutation happens under the lock and is flushed to disk.
type Store struct {
	mu   sync.Mutex
	path string
	db   DB
}

func OpenStore(path string, seed []Comic) (*Store, error) {
	s := &Store{path: path}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
	switch {
	case err == nil:
		if err := json.Unmarshal(data, &s.db); err != nil {
			return nil, err
		}
	case os.IsNotExist(err):
		s.db.Comics = seed
	default:
		return nil, err
	}
	if s.db.Sessions == nil {
		s.db.Sessions = map[string]Session{}
	}
	return s, s.save()
}

// save must be called with the lock held (or during setup).
func (s *Store) save() error {
	data, err := json.MarshalIndent(s.db, "", " ")
	if err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}

func randHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
