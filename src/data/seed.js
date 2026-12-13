// Demo stock. Pure data (no Vite APIs) so the API server can seed its database from it too.

export const PALETTES = {
  DC: [
    ['#1d4ed8', '#ffd23f', '#0b1230'],
    ['#0f766e', '#f5d547', '#07201e'],
    ['#4338ca', '#ff9f1c', '#12103a'],
  ],
  Marvel: [
    ['#d92b2b', '#ffd23f', '#2a0b0b'],
    ['#c2185b', '#ffe066', '#2b0a1a'],
    ['#e8590c', '#ffe066', '#2a1105'],
  ],
  Indie: [
    ['#0d9488', '#ff7a2f', '#082a28'],
    ['#7c3aed', '#5eead4', '#190a33'],
    ['#be123c', '#fde68a', '#2a0612'],
  ],
}
const P = PALETTES

// publisher, title, subtitle, issue, price, stock, palette, style, release, blurb
const NEW_STOCK = [
  ['DC', 'Batman', 'Midnight Ledger', 1, 4.99, 14, P.DC[0], 1, '2026-11-04', 'A cold case reopens on the wettest night of the year, and every clue points back to the Cowl.'],
  ['DC', 'Nightwing', 'Bludhaven Rising', 7, 4.49, 9, P.DC[2], 0, '2026-10-28', 'Dick Grayson takes the city rooftop by rooftop, with a crew that refuses to stay in the shadows.'],
  ['DC', 'Black Adam', 'Throne of Sand', 3, 4.99, 6, P.DC[1], 0, '2026-11-11', 'An ancient king wakes to a world that forgot him, and he has opinions about that.'],
  ['DC', 'Peacemaker', 'Helmet Hours', 2, 3.99, 21, P.DC[0], 3, '2026-09-30', 'Dark comedy, loud helmets and a mission that goes sideways in the first five pages.'],
  ['DC', 'Watchmen', 'Clockwork Edition', 1, 14.99, 4, P.DC[2], 2, '2026-08-19', 'A deluxe collector printing of the landmark series, with a restored palette and new back matter.'],
  ['Marvel', 'Spider-Man', 'Web of Neon', 12, 4.99, 18, P.Marvel[0], 1, '2026-12-09', 'Peter chases a glowing thief across a rain-lit Queens while the rent clock keeps ticking.'],
  ['Marvel', 'Miles Morales', 'Stolen Skyline', 5, 4.49, 11, P.Marvel[1], 0, '2026-12-02', 'Someone is rewriting the city one billboard at a time, and Miles is the only one who noticed.'],
  ['Marvel', 'Iron Man', 'Rust & Gold', 9, 4.99, 7, P.Marvel[2], 2, '2026-10-21', 'An old suit surfaces in a scrapyard, and so does a debt Tony thought he had paid.'],
  ['Marvel', 'Captain Marvel', 'Photon Run', 4, 4.49, 13, P.Marvel[0], 3, '2026-11-25', 'A race across three star systems with a prize nobody wants to say out loud.'],
  ['Marvel', 'Thor', 'Stormbound', 21, 4.99, 10, P.Marvel[1], 2, '2026-12-02', 'Asgard goes quiet when the weather stops listening, and the hammer gets heavy.'],
  ['Indie', 'Neon Dead', 'Issue One', 1, 3.99, 25, P.Indie[0], 1, '2026-09-09', 'Zombies, synthwave and one cassette tape that keeps the dead dancing.'],
  ['Indie', 'Paper Kingdoms', 'The Folded Crown', 3, 3.99, 16, P.Indie[1], 3, '2026-10-14', 'Origami armies march on a kingdom made of letters. Every fold counts.'],
  ['Indie', 'Falcon City', 'Skyline Heist', 8, 4.29, 8, P.Indie[2], 1, '2026-11-12', 'A crew of rooftop thieves pulls one last job above the clouds.'],
  ['Indie', 'Midnight Snack', 'The Fridge Light', 2, 3.49, 30, P.Indie[0], 0, '2026-08-27', 'Something in the kitchen is hungrier than you are. A tiny horror comedy.'],
]

// Back issues: condition tiers, some rare. publisher, title, subtitle, issue, tiers, stock, palette, style, release, blurb, rare
const BACK_ISSUES = [
  ['DC', 'Batman', 'The Long Night', 1, [['NM 9.4', 48], ['VF 8.0', 34], ['FN 6.0', 21]], 3, P.DC[2], 1, '1997-05-14', 'A first-print opener from the late nineties. Bagged and boarded, with a crisp spine.', true],
  ['Marvel', 'Spider-Man', 'Spider Season', 1, [['NM 9.4', 39], ['VF 8.0', 27], ['FN 6.0', 16]], 4, P.Marvel[0], 0, '1994-08-03', 'The issue that kicked off the season. Bright colors, minor shelf wear on the lower corners.', false],
  ['Marvel', 'Thor', 'Hammerfall', 1, [['NM 9.4', 55], ['VF 8.0', 38], ['FN 6.0', 24]], 2, P.Marvel[1], 2, '1990-02-21', 'Early nineties cosmic Thor. Scarce in high grade, and a favorite with collectors.', true],
  ['Indie', 'Neon Dead', 'Ashcan Edition', 0, [['NM 9.4', 28], ['VF 8.0', 19]], 5, P.Indie[1], 3, '2019-10-31', 'The limited convention ashcan that started it all. Numbered print run.', true],
]

const toComic = (c, i) => c
export const SEED_COMICS = [
  ...NEW_STOCK.map(([publisher, title, subtitle, issue, price, stock, palette, style, release, blurb], i) => ({
    id: `demo-${i}`, publisher, title, subtitle, issue, price, stock, palette, style, release, blurb,
    featured: i < 8 || i === 10,
  })),
  ...BACK_ISSUES.map(([publisher, title, subtitle, issue, tiers, stock, palette, style, release, blurb, rare], i) => ({
    id: `back-${i}`, publisher, title, subtitle, issue, stock, palette, style, release, blurb,
    tiers: tiers.map(([grade, price]) => ({ grade, price })),
    price: Math.min(...tiers.map((t) => t[1])),
    rare, bagged: true, featured: false,
  })),
].map(toComic)
