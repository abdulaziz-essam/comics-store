package main

import "testing"

func TestPointsFollowOrders(t *testing.T) {
	u := &User{ID: "u1", Created: "2026-01-01T00:00:00Z"}
	s := &Store{db: DB{Orders: []Order{
		{UserID: "u1", Number: "A", PointsEarned: 600},
		{UserID: "u1", Number: "B", PointsUsed: 500, PointsEarned: 100},
		{UserID: "u1", Number: "C", PointsEarned: 999, Status: "cancelled"},
		{UserID: "other", PointsEarned: 999},
	}}}
	p := s.pointsFor(u)
	if p.Earned != 850 || p.Balance != 350 || p.Level.Key != "hero" {
		t.Fatalf("got earned=%d balance=%d level=%s", p.Earned, p.Balance, p.Level.Key)
	}
	if g := s.pointsFor(nil); g.Balance != 0 || g.Level.Key != "rookie" {
		t.Fatalf("guest: %+v", g)
	}
}

func TestQuote(t *testing.T) {
	p := Points{Balance: 1200, Level: levelFor(700)} // hero: 5% off
	discount, off, used, shipping, earned := quote(p, 12, true, true)
	if discount != 0.6 || off != 10 || used != 1000 || shipping != shippingFee || earned != 14 {
		t.Fatal(discount, off, used, shipping, earned)
	}
}
