# Longbox Comics

A 3D comic-book store: a React + three.js front end and a small Go API.

- **3D shop**: floating covers in the hero, a curved two-row shelf, hover tilt, click to open a book and flip through its pages (mylar bag, golden glow on rare issues).
- **My collection**: a walkable 3D room (WASD / arrows, drag to look) shelving the comics you saved with the heart or bought.
- Back issues with condition grades and prices, new-this-week tags, wishlist, pull list (follow a series), search suggestions, shareable links (`#/shop/<id>`).
- Real checkout flow (pickup or delivery) with a **demo** payment provider: no card data is collected and nothing is charged.
- Accounts (cart, wishlist and pull list sync), order history, and an admin page (comics CRUD with cover upload, order status).
- English and Arabic (RTL), optional synthesized sound effects, code-split for fast first load.

## Run it

```bash
npm install
npm run api      # Go API on http://localhost:4100  (needs Go 1.25+)
npm run dev      # front end on http://localhost:5173
```

The first API start creates `server/data/` and the admin account `admin@longbox.local`. Set `ADMIN_PASSWORD` to choose its password; otherwise one is generated and saved to `server/data/ADMIN_PASSWORD.txt`. Other variables: `PORT`, `DATA_DIR`.

Without the API the store falls back to the old comics server (`VITE_LEGACY_URL`, default `http://localhost:4053/show`) and then to built-in demo stock. Point the front end at another API with `VITE_API_URL`.

## Covers

Drop `src/covers/<title>.jpg` (or `<title>-<issue>.jpg`) for a full cover, or art into `src/covers/art/` to sit behind the generated title. Admins can also upload covers on the admin page. See `src/covers/README.md`.

## Real payments

`server/orders.go` talks to a `PaymentProvider` interface; `mockProvider` is the demo. Swap in a real provider (e.g. Stripe Checkout) there, keeping card data on the provider's side.

## Reward points

Signed-in customers earn points, shown on the **Rewards** page (`#/rewards`) with a milestone road and a point history.

| Level | Lifetime points | Perks |
| --- | --- | --- |
| Rookie | 0 | collect points |
| Sidekick | 200 | free delivery over $20 |
| Hero | 600 | 5% off, free delivery over $20 |
| Legend | 1500 | 5% off, free delivery always |
| Icon | 3000 | 10% off, free delivery always |

10 points per $1 of comics, 50 for joining, 100 on the first order, 500 points = $5 off.
Points are derived from orders, so cancelling an order reverses them. Pay-in-store orders count
only after an admin marks them **done**. Change the numbers in `server/points.go`.

**Restart the API after updating** so it serves `/api/points`.
