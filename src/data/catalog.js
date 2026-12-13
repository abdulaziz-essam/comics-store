// Catalog loading. Order of preference:
//   1. the new API server       GET {API}/api/comics
//   2. your legacy comics-server GET {LEGACY}/show   ({ comics: [{ name, company, ... }] })
//   3. built-in demo stock

import { SEED_COMICS, PALETTES } from './seed.js'

export const API = import.meta.env.VITE_API_URL ?? 'http://localhost:4100'
const LEGACY = import.meta.env.VITE_LEGACY_URL ?? 'http://localhost:4053'

// Drop files into src/covers/ named after the comic (batman.jpg or batman-1.jpg): a full scan
// replaces the generated cover. Files in src/covers/art/ are drawn behind the generated title.
const fullCovers = import.meta.glob('../covers/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' })
const artPlates = import.meta.glob('../covers/art/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' })
const ART_FOCUS = { 'spider-man': 0.88, 'black-adam': 0.27 }

export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const byName = (files) =>
  Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase(), url]))
const FULL = byName(fullCovers)
const ART = byName(artPlates)

const DAY = 86400000
export const NEW_WINDOW_DAYS = 21

function decorate(c) {
  const keys = [`${slug(c.title)}-${c.issue}`, slug(c.title)]
  const image = c.image || keys.map((k) => FULL[k]).find(Boolean)
  const artKey = keys.find((k) => ART[k])
  const rel = Date.parse(c.release)
  const age = (Date.now() - rel) / DAY
  return {
    ...c,
    image,
    art: artKey ? ART[artKey] : undefined,
    artFocus: ART_FOCUS[slug(c.title)],
    isNew: !c.tiers && Number.isFinite(age) && age >= 0 && age <= NEW_WINDOW_DAYS,
    series: slug(c.title),
  }
}

const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)

function fromLegacy(row, i) {
  const name = String(row?.name ?? '').trim()
  if (!name) return null
  const key = String(row.company ?? '').toLowerCase()
  const publisher = key === 'dc' ? 'DC' : key === 'marvel' ? 'Marvel' : 'Indie'
  const h = hash(name)
  return {
    id: `srv-${i}-${h}`,
    publisher,
    title: name,
    subtitle: '',
    issue: 1 + (h % 30),
    price: Number(row.price) || 3.99,
    stock: Number.isFinite(Number(row.quantity)) ? Number(row.quantity) : 10,
    palette: PALETTES[publisher][h % 3],
    style: h % 4,
    release: row.release_date || row.release || '',
    blurb: 'Straight from the shop database. Pick it up before the next delivery.',
    featured: false,
    image: row.image || row.cover || row.imageUrl || undefined,
  }
}

async function getJSON(url, ms = 2500) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(String(res.status))
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function loadCatalog() {
  try {
    const data = await getJSON(`${API}/api/comics`)
    if (Array.isArray(data?.comics) && data.comics.length) return { comics: data.comics.map(decorate), source: 'api' }
  } catch {}
  try {
    const data = await getJSON(`${LEGACY}/show`)
    const rows = (Array.isArray(data?.comics) ? data.comics : []).map(fromLegacy).filter(Boolean)
    if (rows.length) {
      const seen = new Set(rows.map((r) => r.title.toLowerCase()))
      return { comics: [...rows, ...SEED_COMICS.filter((c) => !seen.has(c.title.toLowerCase()))].map(decorate), source: 'legacy' }
    }
  } catch {}
  return { comics: SEED_COMICS.map(decorate), source: 'demo' }
}

export const PUBLISHERS = ['All', 'New', 'Marvel', 'DC', 'Indie', 'Back', 'Saved', 'Pull']

/** Cart line key: tiered back issues are separate lines per grade. */
export const lineKey = (id, grade) => (grade ? `${id}|${grade}` : id)
export const splitKey = (key) => {
  const i = key.indexOf('|')
  return i < 0 ? { id: key, grade: null } : { id: key.slice(0, i), grade: key.slice(i + 1) }
}
export const priceFor = (comic, grade) => (grade && comic.tiers?.find((t) => t.grade === grade)?.price) ?? comic.price
export const money = (n) => `$${Number(n).toFixed(2)}`

/** Next Wednesday (new-release day) as a Date at 00:00 local, today counts if it is Wednesday. */
export function nextWednesday(from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  d.setDate(d.getDate() + ((3 - d.getDay() + 7) % 7))
  return d
}
