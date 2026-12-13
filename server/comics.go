package main

import (
	"bytes"
	"encoding/base64"
	"hash/fnv"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

var palettes = map[string][][]string{
	"DC":     {{"#1d4ed8", "#ffd23f", "#0b1230"}, {"#0f766e", "#f5d547", "#07201e"}, {"#4338ca", "#ff9f1c", "#12103a"}},
	"Marvel": {{"#d92b2b", "#ffd23f", "#2a0b0b"}, {"#c2185b", "#ffe066", "#2b0a1a"}, {"#e8590c", "#ffe066", "#2a1105"}},
	"Indie":  {{"#0d9488", "#ff7a2f", "#082a28"}, {"#7c3aed", "#5eead4", "#190a33"}, {"#be123c", "#fde68a", "#2a0612"}},
}

var (
	hexColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
	dateRe   = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	imageRe  = regexp.MustCompile(`^(/uploads/[a-f0-9]{16}\.(png|jpg|webp)|https?://[^\s]{1,300})$`)
)

func (a *App) listComics(w http.ResponseWriter, r *http.Request) {
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	writeJSON(w, 200, map[string]any{"comics": a.store.db.Comics})
}

// cleanComic validates admin input and fills defaults. Returns an error message or "".
func cleanComic(c *Comic) string {
	c.Title = strings.TrimSpace(c.Title)
	c.Subtitle = strings.TrimSpace(c.Subtitle)
	c.Blurb = strings.TrimSpace(c.Blurb)
	switch {
	case c.Title == "" || len(c.Title) > 80:
		return "Title is required (up to 80 characters)."
	case len(c.Subtitle) > 80:
		return "Subtitle is too long."
	case len(c.Blurb) > 400:
		return "Description is too long (400 characters max)."
	case c.Publisher != "Marvel" && c.Publisher != "DC" && c.Publisher != "Indie":
		return "Publisher must be Marvel, DC or Indie."
	case c.Issue < 0 || c.Issue > 9999:
		return "Issue number is out of range."
	case c.Stock < 0 || c.Stock > 9999:
		return "Stock is out of range."
	case c.Price < 0 || c.Price > 9999:
		return "Price is out of range."
	case c.Release != "" && !dateRe.MatchString(c.Release):
		return "Release date must look like 2026-12-31."
	case c.Image != "" && !imageRe.MatchString(c.Image):
		return "Cover image must be an uploaded file or an http(s) link."
	case len(c.Tiers) > 5:
		return "At most 5 condition tiers."
	}
	for _, t := range c.Tiers {
		if t.Grade == "" || len(t.Grade) > 14 || t.Price < 0 || t.Price > 9999 {
			return "Each condition tier needs a grade and a valid price."
		}
	}
	if len(c.Tiers) > 0 {
		lowest := c.Tiers[0].Price
		for _, t := range c.Tiers {
			lowest = min(lowest, t.Price)
		}
		c.Price = lowest
		c.Bagged = true
	}
	h := fnv.New32a()
	h.Write([]byte(c.Title))
	hv := int(h.Sum32() >> 1)
	if len(c.Palette) != 3 || !hexColor.MatchString(c.Palette[0]) || !hexColor.MatchString(c.Palette[1]) || !hexColor.MatchString(c.Palette[2]) {
		c.Palette = palettes[c.Publisher][hv%3]
	}
	if c.Style < 0 || c.Style > 3 {
		c.Style = hv % 4
	}
	return ""
}

func (a *App) createComic(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	var c Comic
	if !readJSON(w, r, &c) {
		return
	}
	if msg := cleanComic(&c); msg != "" {
		fail(w, 400, msg)
		return
	}
	c.ID = "c_" + randHex(5)
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	a.store.db.Comics = append(a.store.db.Comics, c)
	if err := a.store.save(); err != nil {
		fail(w, 500, "Could not save.")
		return
	}
	writeJSON(w, 201, c)
}

func (a *App) updateComic(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	var c Comic
	if !readJSON(w, r, &c) {
		return
	}
	id := r.PathValue("id")
	c.ID = id
	if msg := cleanComic(&c); msg != "" {
		fail(w, 400, msg)
		return
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	for i := range a.store.db.Comics {
		if a.store.db.Comics[i].ID == id {
			a.store.db.Comics[i] = c
			if err := a.store.save(); err != nil {
				fail(w, 500, "Could not save.")
				return
			}
			writeJSON(w, 200, c)
			return
		}
	}
	fail(w, 404, "No such comic.")
}

func (a *App) deleteComic(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	id := r.PathValue("id")
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	for i := range a.store.db.Comics {
		if a.store.db.Comics[i].ID == id {
			a.store.db.Comics = append(a.store.db.Comics[:i], a.store.db.Comics[i+1:]...)
			_ = a.store.save()
			writeJSON(w, 200, map[string]bool{"ok": true})
			return
		}
	}
	fail(w, 404, "No such comic.")
}

// ---- cover uploads ----------------------------------------------------------

const maxUpload = 3 << 20

func (a *App) upload(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	var in struct {
		DataURL string `json:"dataUrl"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 5<<20)
	if !readJSON(w, r, &in) {
		return
	}
	_, b64, ok := strings.Cut(in.DataURL, ";base64,")
	if !ok {
		fail(w, 400, "Expected a base64 image.")
		return
	}
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil || len(raw) == 0 || len(raw) > maxUpload {
		fail(w, 400, "Image must be under 3 MB.")
		return
	}
	// Trust the bytes, not the claimed type.
	var ext string
	switch {
	case bytes.HasPrefix(raw, []byte{0x89, 'P', 'N', 'G'}):
		ext = "png"
	case bytes.HasPrefix(raw, []byte{0xff, 0xd8, 0xff}):
		ext = "jpg"
	case len(raw) > 12 && string(raw[:4]) == "RIFF" && string(raw[8:12]) == "WEBP":
		ext = "webp"
	default:
		fail(w, 400, "Only PNG, JPEG or WebP images are allowed.")
		return
	}
	name := randHex(8) + "." + ext
	if err := os.MkdirAll(a.uploadDir, 0o755); err != nil {
		fail(w, 500, "Could not save the image.")
		return
	}
	if err := os.WriteFile(filepath.Join(a.uploadDir, name), raw, 0o644); err != nil {
		fail(w, 500, "Could not save the image.")
		return
	}
	writeJSON(w, 201, map[string]string{"url": "/uploads/" + name})
}

var uploadName = regexp.MustCompile(`^[a-f0-9]{16}\.(png|jpg|webp)$`)

func (a *App) serveUpload(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	if !uploadName.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cross-Origin-Resource-Policy", "cross-origin")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, filepath.Join(a.uploadDir, name))
}

func nowISO() string { return time.Now().UTC().Format(time.RFC3339) }
