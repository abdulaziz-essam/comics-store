package main

import (
	"fmt"
	"math"
	"net/http"
	"slices"
	"strings"
)

// PaymentProvider is the seam for a real processor (Stripe, etc.). The only implementation
// here is a mock: it never sees card data and never charges anything.
type PaymentProvider interface {
	Charge(amount float64, method string) (status, ref string, err error)
}

type mockProvider struct{}

func (mockProvider) Charge(amount float64, method string) (string, string, error) {
	switch method {
	case "store":
		return "pay-in-store", "", nil
	case "demo-card":
		return "paid-demo", "demo_" + randHex(6), nil
	}
	return "", "", fmt.Errorf("unknown payment method")
}

var orderStatuses = []string{"new", "packed", "shipped", "ready", "done", "cancelled"}

func round2(f float64) float64 { return math.Round(f*100) / 100 }

type orderIn struct {
	Items []struct {
		ID    string `json:"id"`
		Grade string `json:"grade"`
		Qty   int    `json:"qty"`
	} `json:"items"`
	Customer    Customer `json:"customer"`
	Fulfillment string   `json:"fulfillment"`
	Payment     struct {
		Method string `json:"method"`
	} `json:"payment"`
	UsePoints bool `json:"usePoints"`
}

func (a *App) createOrder(w http.ResponseWriter, r *http.Request) {
	var in orderIn
	if !readJSON(w, r, &in) {
		return
	}
	user := a.store.userFrom(r)

	in.Customer.Name = strings.TrimSpace(in.Customer.Name)
	in.Customer.Email = strings.TrimSpace(in.Customer.Email)
	in.Customer.Address = strings.TrimSpace(in.Customer.Address)
	in.Customer.Phone = strings.TrimSpace(in.Customer.Phone)
	switch {
	case len(in.Items) == 0 || len(in.Items) > 30:
		fail(w, 400, "Your cart is empty.")
		return
	case in.Customer.Name == "" || len(in.Customer.Name) > 80:
		fail(w, 400, "Enter your name.")
		return
	case !validEmail(in.Customer.Email):
		fail(w, 400, "Enter a valid email address.")
		return
	case in.Fulfillment != "pickup" && in.Fulfillment != "delivery":
		fail(w, 400, "Choose pickup or delivery.")
		return
	case in.Fulfillment == "delivery" && (len(in.Customer.Address) < 6 || len(in.Customer.Address) > 300):
		fail(w, 400, "Enter a delivery address.")
		return
	case len(in.Customer.Phone) > 30:
		fail(w, 400, "Phone number is too long.")
		return
	}

	a.store.mu.Lock()
	defer a.store.mu.Unlock()

	// Price and stock are always decided here, never trusted from the browser.
	type line struct {
		idx  int
		item OrderItem
	}
	var lines []line
	need := map[string]int{}
	for _, it := range in.Items {
		if it.Qty < 1 || it.Qty > 20 {
			fail(w, 400, "Invalid quantity.")
			return
		}
		idx := slices.IndexFunc(a.store.db.Comics, func(c Comic) bool { return c.ID == it.ID })
		if idx < 0 {
			fail(w, 400, "A comic in your cart is no longer sold.")
			return
		}
		c := a.store.db.Comics[idx]
		price := c.Price
		if len(c.Tiers) > 0 {
			ti := slices.IndexFunc(c.Tiers, func(t Tier) bool { return t.Grade == it.Grade })
			if ti < 0 {
				fail(w, 400, "Choose a condition for "+c.Title+".")
				return
			}
			price = c.Tiers[ti].Price
		} else if it.Grade != "" {
			fail(w, 400, "Invalid condition.")
			return
		}
		need[c.ID] += it.Qty
		if need[c.ID] > c.Stock {
			fail(w, 409, fmt.Sprintf("Only %d of %s #%d left.", c.Stock, c.Title, c.Issue))
			return
		}
		lines = append(lines, line{idx, OrderItem{
			ID: c.ID, Title: c.Title, Subtitle: c.Subtitle, Issue: c.Issue, Grade: it.Grade, Qty: it.Qty, Price: price,
		}})
	}

	var subtotal float64
	items := make([]OrderItem, 0, len(lines))
	for _, l := range lines {
		subtotal += l.item.Price * float64(l.item.Qty)
		items = append(items, l.item)
	}
	subtotal = round2(subtotal)
	// Guests get no perks and earn nothing.
	points := a.store.pointsFor(user)
	discount, pointsOff, used, shipping, earned := quote(points, subtotal, in.Fulfillment == "delivery", in.UsePoints && user != nil)
	if user == nil {
		earned = 0
	}
	total := round2(subtotal - discount - pointsOff + shipping)

	status, ref, err := a.pay.Charge(total, in.Payment.Method)
	if err != nil {
		fail(w, 400, "Choose a payment method.")
		return
	}

	for id, q := range need {
		for i := range a.store.db.Comics {
			if a.store.db.Comics[i].ID == id {
				a.store.db.Comics[i].Stock -= q
			}
		}
	}
	order := Order{
		ID: randHex(8), Number: fmt.Sprintf("LB-%d", 1001+len(a.store.db.Orders)), Created: nowISO(),
		Items: items, Subtotal: subtotal, Shipping: shipping, Total: total,
		Customer: in.Customer, Fulfillment: in.Fulfillment,
		Payment: Payment{Method: in.Payment.Method, Status: status, Ref: ref}, Status: "new",
	}
	if user != nil {
		order.UserID = user.ID
		order.Discount, order.PointsDiscount = discount, pointsOff
		order.PointsUsed, order.PointsEarned = used, earned
	}
	a.store.db.Orders = append(a.store.db.Orders, order)
	if err := a.store.save(); err != nil {
		fail(w, 500, "Could not save your order.")
		return
	}
	writeJSON(w, 201, order)
}

func (a *App) myOrders(w http.ResponseWriter, r *http.Request) {
	u := a.store.userFrom(r)
	if u == nil {
		fail(w, 401, "Sign in first.")
		return
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	out := []Order{}
	for i := len(a.store.db.Orders) - 1; i >= 0; i-- {
		if a.store.db.Orders[i].UserID == u.ID {
			out = append(out, a.store.db.Orders[i])
		}
	}
	writeJSON(w, 200, map[string]any{"orders": out})
}

func (a *App) allOrders(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	out := slices.Clone(a.store.db.Orders)
	slices.Reverse(out)
	writeJSON(w, 200, map[string]any{"orders": out})
}

func (a *App) setOrderStatus(w http.ResponseWriter, r *http.Request) {
	if a.requireAdmin(w, r) == nil {
		return
	}
	var in struct{ Status string }
	if !readJSON(w, r, &in) {
		return
	}
	if !slices.Contains(orderStatuses, in.Status) {
		fail(w, 400, "Unknown status.")
		return
	}
	id := r.PathValue("id")
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	for i := range a.store.db.Orders {
		o := &a.store.db.Orders[i]
		if o.ID != id {
			continue
		}
		// Cancelling puts the comics back on the shelf (once).
		if in.Status == "cancelled" && o.Status != "cancelled" {
			for _, it := range o.Items {
				for j := range a.store.db.Comics {
					if a.store.db.Comics[j].ID == it.ID {
						a.store.db.Comics[j].Stock += it.Qty
					}
				}
			}
		} else if o.Status == "cancelled" && in.Status != "cancelled" {
			fail(w, 409, "A cancelled order cannot be reopened. Ask the customer to order again.")
			return
		}
		o.Status = in.Status
		_ = a.store.save()
		writeJSON(w, 200, o)
		return
	}
	fail(w, 404, "No such order.")
}
