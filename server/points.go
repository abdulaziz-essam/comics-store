// Reward points. Nothing about points is stored on the user: the balance is derived from the
// orders, so cancelling an order automatically takes back what it earned and returns what it spent.
package main

import (
	"math"
	"net/http"
	"slices"
)

const (
	pointsPerDollar = 10
	welcomeBonus    = 50
	firstOrderBonus = 100
	redeemPoints    = 500 // one block of points ...
	redeemValue     = 5.0 // ... is worth this many dollars
	baseFreeShip    = 30.0
	shippingFee     = 3.99
)

// Level is a milestone. It depends on lifetime points earned, so spending never lowers it.
type Level struct {
	Key         string  `json:"key"`
	At          int     `json:"at"`
	DiscountPct float64 `json:"discountPct"`
	FreeShipAt  float64 `json:"freeShipAt"` // 0 = delivery is always free
}

var levels = []Level{
	{"rookie", 0, 0, baseFreeShip},
	{"sidekick", 200, 0, 20},
	{"hero", 600, 5, 20},
	{"legend", 1500, 5, 0},
	{"icon", 3000, 10, 0},
}

type PointEvent struct {
	Date   string `json:"date"`
	Kind   string `json:"kind"` // "welcome" | "first" | "order" | "redeem"
	Order  string `json:"order,omitempty"`
	Points int    `json:"points"`
}

type Points struct {
	Balance  int          `json:"balance"`
	Pending  int          `json:"pending"` // from pay-in-store orders not collected yet
	Earned   int          `json:"earned"`
	Level    Level        `json:"level"`
	Levels   []Level      `json:"levels"`
	Rate     int          `json:"rate"`
	Welcome  int          `json:"welcome"`
	First    int          `json:"first"`
	Redeem   int          `json:"redeemPoints"`
	Value    float64      `json:"redeemValue"`
	HasOrder bool         `json:"hasOrder"`
	History  []PointEvent `json:"history"`
}

func levelFor(earned int) Level {
	out := levels[0]
	for _, l := range levels {
		if earned >= l.At {
			out = l
		}
	}
	return out
}

// pointsFor must be called with the store lock held. A nil user is a guest.
func (s *Store) pointsFor(u *User) Points {
	p := Points{
		Levels: levels, Rate: pointsPerDollar, Welcome: welcomeBonus, First: firstOrderBonus,
		Redeem: redeemPoints, Value: redeemValue, History: []PointEvent{},
	}
	if u != nil {
		add := func(e PointEvent) {
			p.History = append(p.History, e)
			p.Balance += e.Points
			if e.Points > 0 {
				p.Earned += e.Points
			}
		}
		add(PointEvent{Date: u.Created, Kind: "welcome", Points: welcomeBonus})
		for _, o := range s.db.Orders {
			if o.UserID != u.ID || o.Status == "cancelled" {
				continue
			}
			if o.PointsUsed > 0 {
				add(PointEvent{Date: o.Created, Kind: "redeem", Order: o.Number, Points: -o.PointsUsed})
			}
			// Nothing was paid yet, so the points wait until the order is marked done.
			if o.Payment.Status == "pay-in-store" && o.Status != "done" {
				p.Pending += o.PointsEarned
				continue
			}
			add(PointEvent{Date: o.Created, Kind: "order", Order: o.Number, Points: o.PointsEarned})
			if !p.HasOrder {
				add(PointEvent{Date: o.Created, Kind: "first", Order: o.Number, Points: firstOrderBonus})
				p.HasOrder = true
			}
		}
		slices.Reverse(p.History)
	}
	p.Balance = max(p.Balance, 0)
	p.Level = levelFor(p.Earned)
	return p
}

// quote applies level perks and, if asked, as many point blocks as the order can absorb.
func quote(p Points, subtotal float64, delivery, redeem bool) (discount, pointsOff float64, used int, shipping float64, earned int) {
	discount = round2(subtotal * p.Level.DiscountPct / 100)
	due := subtotal - discount
	if redeem {
		blocks := min(p.Balance/redeemPoints, int(due/redeemValue))
		used = blocks * redeemPoints
		pointsOff = float64(blocks) * redeemValue
	}
	if delivery && subtotal < p.Level.FreeShipAt {
		shipping = shippingFee
	}
	earned = int(math.Floor(round2(due-pointsOff) * pointsPerDollar))
	return
}

func (a *App) myPoints(w http.ResponseWriter, r *http.Request) {
	u := a.store.userFrom(r)
	a.store.mu.Lock()
	defer a.store.mu.Unlock()
	writeJSON(w, 200, a.store.pointsFor(u)) // guests get the milestones with a zero balance
}
