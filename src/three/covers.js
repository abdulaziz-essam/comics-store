// Procedural comic covers drawn on a 2D canvas. Every cover is original artwork
// generated from the comic's palette, style and title, so the store needs no image assets.

export const COVER_W = 512
export const COVER_H = 768
const DISPLAY = "'Bangers', Impact, 'Arial Black', sans-serif"
const BODY = "'Space Grotesk', system-ui, sans-serif"

export function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mix a hex colour toward black (amt < 0) or white (amt > 0). */
export function shade(hex, amt) {
  const [r, g, b] = rgb(hex)
  const target = amt < 0 ? 0 : 255
  const p = Math.abs(amt)
  const m = (c) => Math.round(c + (target - c) * p)
  return `rgb(${m(r)},${m(g)},${m(b)})`
}

function halftone(g, x, y, w, h, color, cell, fn) {
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.fillStyle = color
  const rowH = cell * 0.866
  let j = 0
  for (let yy = y; yy < y + h + cell; yy += rowH, j++) {
    for (let xx = x - (j % 2 ? cell / 2 : 0); xx < x + w + cell; xx += cell) {
      const f = fn((xx - x) / w, (yy - y) / h)
      if (f <= 0.04) continue
      g.beginPath()
      g.arc(xx, yy, cell * 0.52 * Math.min(1, f), 0, Math.PI * 2)
      g.fill()
    }
  }
  g.restore()
}

function fitFont(g, text, maxW, startPx, family) {
  let px = startPx
  do {
    g.font = `${px}px ${family}`
    if (g.measureText(text).width <= maxW) break
    px -= 2
  } while (px > 22)
  return px
}

function figure(g, cx, topY, ink, rim, ears) {
  const H = COVER_H
  g.save()
  g.fillStyle = ink
  g.strokeStyle = rim
  g.lineWidth = 5
  g.lineJoin = 'round'
  // cape
  g.beginPath()
  g.moveTo(cx - 70, topY + 95)
  g.quadraticCurveTo(cx - 200, topY + 240, cx - 250, H)
  g.lineTo(cx + 250, H)
  g.quadraticCurveTo(cx + 200, topY + 240, cx + 70, topY + 95)
  g.closePath()
  g.fill()
  g.stroke()
  // shoulders / torso
  g.beginPath()
  g.moveTo(cx - 118, H)
  g.quadraticCurveTo(cx - 128, topY + 130, cx - 62, topY + 104)
  g.lineTo(cx + 62, topY + 104)
  g.quadraticCurveTo(cx + 128, topY + 130, cx + 118, H)
  g.closePath()
  g.fill()
  g.stroke()
  // head
  g.beginPath()
  g.ellipse(cx, topY + 58, 50, 60, 0, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  if (ears) {
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(cx + s * 18, topY + 14)
      g.lineTo(cx + s * 40, topY - 44)
      g.lineTo(cx + s * 54, topY + 30)
      g.closePath()
      g.fill()
      g.stroke()
    }
  }
  // eyes
  g.fillStyle = '#fffbe8'
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(cx + s * 8, topY + 62)
    g.lineTo(cx + s * 38, topY + 50)
    g.lineTo(cx + s * 34, topY + 66)
    g.closePath()
    g.fill()
  }
  g.restore()
}

function drawOverlays(g, comic) {
  const W = COVER_W
  const H = COVER_H
  const [bg, fg, ink] = comic.palette
  // bottom darkening for the title
  const shadow = g.createLinearGradient(0, H * 0.55, 0, H)
  shadow.addColorStop(0, 'rgba(0,0,0,0)')
  shadow.addColorStop(1, 'rgba(0,0,0,0.78)')
  g.fillStyle = shadow
  g.fillRect(0, H * 0.55, W, H * 0.45)

  // title
  g.textAlign = 'center'
  g.lineJoin = 'round'
  const title = comic.title.toUpperCase()
  const hasSub = Boolean(comic.subtitle)
  const baseY = hasSub ? H - 118 : H - 76
  const tp = fitFont(g, title, W - 70, 124, DISPLAY)
  g.font = `${tp}px ${DISPLAY}`
  g.lineWidth = 14
  g.strokeStyle = '#000'
  g.strokeText(title, W / 2 + 5, baseY + 6)
  g.fillStyle = bg
  g.fillText(title, W / 2 + 5, baseY + 6)
  g.strokeStyle = ink
  g.strokeText(title, W / 2, baseY)
  g.fillStyle = shade(fg, 0.55)
  g.fillText(title, W / 2, baseY)
  if (hasSub) {
    const sp = fitFont(g, comic.subtitle.toUpperCase(), W - 110, 38, DISPLAY)
    g.font = `${sp}px ${DISPLAY}`
    g.letterSpacing = '3px'
    g.lineWidth = 7
    g.strokeStyle = '#000'
    g.strokeText(comic.subtitle.toUpperCase(), W / 2, H - 56)
    g.fillStyle = '#fff6e0'
    g.fillText(comic.subtitle.toUpperCase(), W / 2, H - 56)
    g.letterSpacing = '0px'
  }

  // masthead plate
  g.fillStyle = '#fff6e0'
  g.fillRect(26, 26, 214, 52)
  g.fillStyle = bg
  g.fillRect(26, 26, 12, 52)
  g.fillStyle = '#14111f'
  g.font = `700 30px ${BODY}`
  g.textAlign = 'left'
  g.letterSpacing = '3px'
  g.fillText(comic.publisher.toUpperCase(), 54, 62)
  g.letterSpacing = '0px'

  // issue stamp
  g.fillStyle = ink
  g.beginPath()
  g.arc(W - 70, 66, 42, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 5
  g.strokeStyle = fg
  g.stroke()
  g.fillStyle = fg
  g.textAlign = 'center'
  g.font = `40px ${DISPLAY}`
  g.fillText(`#${comic.issue}`, W - 70, 80)

  // price tag
  g.fillStyle = '#fff6e0'
  g.font = `700 16px ${BODY}`
  g.fillText(`$${comic.price.toFixed(2)}`, W - 70, 128)

  // NEW sticker for recent releases
  if (comic.isNew) {
    g.save()
    g.translate(78, H * 0.36)
    g.rotate(-0.22)
    g.fillStyle = '#ff4338'
    g.strokeStyle = '#14111f'
    g.lineWidth = 6
    g.beginPath()
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      const r = i % 2 ? 40 : 56
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = '#fff6e0'
    g.font = `46px ${DISPLAY}`
    g.textAlign = 'center'
    g.fillText('NEW', 0, 16)
    g.restore()
  }

  // border
  g.strokeStyle = '#fff6e0'
  g.lineWidth = 14
  g.strokeRect(0, 0, W, H)
}

export function makeCoverCanvas(comic) {
  const W = COVER_W
  const H = COVER_H
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const [bg, fg, ink] = comic.palette
  const rand = rng(hashStr(comic.title + comic.issue))
  const style = comic.style % 4

  // base gradient
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, shade(bg, 0.12))
  grad.addColorStop(1, shade(bg, -0.55))
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)

  if (style === 0) {
    // radiating rays + sun
    g.save()
    g.translate(W / 2, H * 0.46)
    const n = 22
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, 900, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2)
      g.closePath()
      g.fill()
    }
    g.restore()
    g.fillStyle = fg
    g.beginPath()
    g.arc(W / 2, H * 0.46, 170, 0, Math.PI * 2)
    g.fill()
    halftone(g, 0, 0, W, H, shade(bg, -0.2), 11, (x, y) => (Math.hypot(x - 0.5, y - 0.46 * 1.0) < 0.36 ? (y - 0.2) * 1.4 : 0))
    figure(g, W / 2, H * 0.4, ink, fg, true)
  } else if (style === 1) {
    // night city
    g.fillStyle = fg
    g.beginPath()
    g.arc(W * 0.7, H * 0.26, 92, 0, Math.PI * 2)
    g.fill()
    halftone(g, W * 0.7 - 92, H * 0.26 - 92, 184, 184, shade(fg, -0.25), 9, (x, y) => 1 - x * 1.1 + (y - 0.5) * 0.3)
    halftone(g, 0, 0, W, H * 0.7, 'rgba(255,255,255,0.18)', 14, (x, y) => (0.9 - y) * 0.8)
    let x = -10
    while (x < W + 20) {
      const bw = 40 + rand() * 60
      const bh = 160 + rand() * 280
      g.fillStyle = ink
      g.fillRect(x, H * 0.78 - bh, bw, bh + H)
      g.fillStyle = shade(fg, -0.1)
      for (let wy = H * 0.78 - bh + 14; wy < H * 0.78; wy += 22) {
        for (let wx = x + 8; wx < x + bw - 10; wx += 16) {
          if (rand() > 0.72) g.fillRect(wx, wy, 7, 10)
        }
      }
      x += bw + 4
    }
    figure(g, W / 2, H * 0.42, shade(ink, 0.04), fg, false)
  } else if (style === 2) {
    // cosmic
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.6})`
      g.beginPath()
      g.arc(rand() * W, rand() * H, rand() * 2.2 + 0.4, 0, Math.PI * 2)
      g.fill()
    }
    const px = W / 2
    const py = H * 0.43
    g.fillStyle = fg
    g.beginPath()
    g.arc(px, py, 150, 0, Math.PI * 2)
    g.fill()
    halftone(g, px - 150, py - 150, 300, 300, shade(fg, -0.45), 10, (x, y) => (x - 0.2) * 1.3 + (y - 0.2) * 0.5)
    g.save()
    g.translate(px, py)
    g.rotate(-0.35)
    g.strokeStyle = shade(bg, 0.5)
    g.lineWidth = 14
    g.beginPath()
    g.ellipse(0, 0, 250, 52, 0, 0, Math.PI * 2)
    g.stroke()
    g.restore()
    g.fillStyle = bg
    g.beginPath()
    g.arc(px + 36, py + 40, 74, 0, Math.PI * 2)
    g.fill()
  } else {
    // diagonal blocks + giant letter
    g.save()
    g.translate(W / 2, H / 2)
    g.rotate(-0.4)
    const cols = [fg, shade(bg, 0.25), shade(bg, -0.3), shade(fg, -0.25)]
    for (let i = -5; i < 6; i++) {
      g.fillStyle = cols[((i % 4) + 4) % 4]
      g.globalAlpha = 0.9
      g.fillRect(-700, i * 110, 1400, 80)
    }
    g.restore()
    halftone(g, 0, 0, W, H, 'rgba(0,0,0,0.25)', 12, (x, y) => (x + (1 - y)) * 0.5 - 0.15)
    g.font = `560px ${DISPLAY}`
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 16
    g.strokeStyle = ink
    g.fillStyle = shade(fg, 0.5)
    g.strokeText(comic.title[0].toUpperCase(), W / 2 + 6, H * 0.6)
    g.fillText(comic.title[0].toUpperCase(), W / 2, H * 0.58)
  }

  drawOverlays(g, comic)
  return c
}

export function makeBackCanvas(comic) {
  const W = 256
  const H = 384
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const [bg, fg, ink] = comic.palette
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, shade(bg, -0.25))
  grad.addColorStop(1, shade(bg, -0.7))
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  halftone(g, 0, 0, W, H, 'rgba(255,255,255,0.12)', 9, (x, y) => 1 - y * 1.2)
  g.fillStyle = fg
  g.font = `34px ${DISPLAY}`
  g.textAlign = 'center'
  g.fillText(comic.title.toUpperCase(), W / 2, 70, W - 40)
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.font = `600 11px ${BODY}`
  g.fillText(`${comic.publisher.toUpperCase()}  ·  ISSUE #${comic.issue}`, W / 2, 96)
  g.fillStyle = '#fff6e0'
  g.fillRect(W - 112, H - 82, 90, 58)
  g.fillStyle = ink
  const r = rng(hashStr(comic.title))
  for (let x = W - 104; x < W - 30; x += 3) {
    g.fillRect(x, H - 74, r() > 0.5 ? 2 : 1, 36)
  }
  g.font = `600 8px ${BODY}`
  g.textAlign = 'center'
  g.fillText(String(100000000 + (hashStr(comic.id) % 899999999)), W - 67, H - 30)
  g.strokeStyle = '#fff6e0'
  g.lineWidth = 8
  g.strokeRect(0, 0, W, H)
  return c
}

/** Fine striped paper-edge texture used for the sides of the page block. */
export function makePagesCanvas() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#efe4c8'
  g.fillRect(0, 0, 64, 64)
  for (let i = 0; i < 64; i += 2) {
    g.fillStyle = i % 4 ? 'rgba(120,90,50,0.18)' : 'rgba(255,255,255,0.35)'
    g.fillRect(i, 0, 1, 64)
  }
  return c
}

// ---- real images -----------------------------------------------------------
// comic.image: a full cover scan, drawn as-is.
// comic.art:   artwork drawn behind the generated title / masthead / stamp.

const imageCache = new Map()
function loadImage(url) {
  if (!imageCache.has(url)) {
    imageCache.set(
      url,
      new Promise((resolve, reject) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = url
      })
    )
  }
  return imageCache.get(url)
}

function coverFit(g, img, focus = 0.5) {
  const scale = Math.max(COVER_W / img.width, COVER_H / img.height)
  const w = img.width * scale
  const h = img.height * scale
  const x = -(w - COVER_W) * focus
  const y = -(h - COVER_H) * 0.5
  g.drawImage(img, x, y, w, h)
}

/** Repaints an existing cover canvas with the comic's image. Resolves true if it changed. */
export async function paintImageCover(comic, canvas) {
  const url = comic.image || comic.art
  if (!url) return false
  let img
  try {
    img = await loadImage(url)
  } catch {
    return false
  }
  const g = canvas.getContext('2d')
  g.clearRect(0, 0, COVER_W, COVER_H)
  g.imageSmoothingQuality = 'high'
  coverFit(g, img, comic.artFocus ?? 0.5)
  if (!comic.image) drawOverlays(g, comic)
  return true
}

// ---- interior pages (for the "peek inside" preview) --------------------------

export const PAGE_W = 384
export const PAGE_H = 576

const WORDS = ['WHAM!', 'KRAK!', 'SKREEEE', 'BOOM!', 'ZAP!', 'THWIP', 'SHHH...', 'AAAH!']
const CAPTIONS = ['Meanwhile, across town...', 'It started like any other night.', 'Nobody saw it coming.', 'Three days earlier.', 'The city never sleeps.']

function bubble(g, x, y, w, h, text) {
  g.save()
  g.fillStyle = '#fff'
  g.strokeStyle = '#14111f'
  g.lineWidth = 3
  g.beginPath()
  g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  g.beginPath()
  g.moveTo(x - 8, y + h / 2 - 4)
  g.lineTo(x - 22, y + h / 2 + 18)
  g.lineTo(x + 12, y + h / 2 - 2)
  g.closePath()
  g.fill()
  g.stroke()
  g.fillStyle = '#14111f'
  g.font = `${Math.min(26, h * 0.5)}px ${DISPLAY}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, x, y)
  g.restore()
}

/** A procedurally drawn comic page: 3-4 panels with halftone art, captions and speech bubbles. */
export function makePageCanvas(comic, n) {
  const c = document.createElement('canvas')
  c.width = PAGE_W
  c.height = PAGE_H
  const g = c.getContext('2d')
  const [bg, fg, ink] = comic.palette
  const rand = rng(hashStr(comic.title + comic.issue + 'p' + n))
  g.fillStyle = '#f3e9cf'
  g.fillRect(0, 0, PAGE_W, PAGE_H)

  const m = 18
  const gap = 10
  const layouts = [
    [[0, 0, 1, 0.34], [0, 0.34, 0.5, 0.33], [0.5, 0.34, 0.5, 0.33], [0, 0.67, 1, 0.33]],
    [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1, 0.5]],
    [[0, 0, 1, 0.5], [0, 0.5, 0.34, 0.5], [0.34, 0.5, 0.33, 0.5], [0.67, 0.5, 0.33, 0.5]],
  ]
  const panels = layouts[Math.floor(rand() * layouts.length)]
  panels.forEach(([px, py, pw, ph], i) => {
    const x = m + px * (PAGE_W - 2 * m) + (px > 0 ? gap / 2 : 0)
    const y = m + py * (PAGE_H - 2 * m - 6) + (py > 0 ? gap / 2 : 0)
    const w = pw * (PAGE_W - 2 * m) - (px > 0 ? gap / 2 : 0) - (px + pw < 1 ? gap / 2 : 0)
    const h = ph * (PAGE_H - 2 * m - 6) - (py > 0 ? gap / 2 : 0) - (py + ph < 1 ? gap / 2 : 0)
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    const grad = g.createLinearGradient(x, y, x, y + h)
    const pick = [bg, fg, ink, shade(bg, -0.3)]
    grad.addColorStop(0, shade(pick[(i + n) % 3], 0.1))
    grad.addColorStop(1, shade(pick[(i + n + 1) % 3], -0.35))
    g.fillStyle = grad
    g.fillRect(x, y, w, h)
    halftone(g, x, y, w, h, 'rgba(0,0,0,0.22)', 8, (u, v) => 0.2 + (1 - v) * 0.8 * rand())
    // a bold silhouette / burst in the panel
    g.fillStyle = ink
    g.globalAlpha = 0.85
    const cx = x + w * (0.3 + rand() * 0.4)
    const cy = y + h * (0.55 + rand() * 0.2)
    if (rand() > 0.4) {
      g.beginPath()
      g.ellipse(cx, cy - h * 0.18, w * 0.1, h * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      g.fillRect(cx - w * 0.14, cy - h * 0.05, w * 0.28, h * 0.6)
    } else {
      g.fillStyle = fg
      g.beginPath()
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2
        const r = (k % 2 ? 0.16 : 0.3) * Math.min(w, h)
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      }
      g.closePath()
      g.fill()
    }
    g.restore()
    g.strokeStyle = '#14111f'
    g.lineWidth = 3.5
    g.strokeRect(x, y, w, h)
    if (w > 110 && h > 70 && rand() > 0.35) bubble(g, x + w * 0.62, y + h * 0.3, Math.min(w * 0.7, 150), Math.min(h * 0.34, 54), WORDS[Math.floor(rand() * WORDS.length)])
    if (i === 0) {
      g.fillStyle = '#ffe066'
      g.fillRect(x + 6, y + 6, Math.min(w - 12, 190), 24)
      g.strokeStyle = '#14111f'
      g.lineWidth = 2
      g.strokeRect(x + 6, y + 6, Math.min(w - 12, 190), 24)
      g.fillStyle = '#14111f'
      g.font = `700 11px ${BODY}`
      g.textAlign = 'left'
      g.fillText(CAPTIONS[Math.floor(rand() * CAPTIONS.length)], x + 12, y + 22, Math.min(w - 24, 178))
    }
  })
  g.fillStyle = 'rgba(20,17,31,0.55)'
  g.font = `600 11px ${BODY}`
  g.textAlign = 'center'
  g.fillText(String(n), PAGE_W / 2, PAGE_H - 5)
  return c
}

export function makeInsideCoverCanvas(comic) {
  const c = document.createElement('canvas')
  c.width = PAGE_W
  c.height = PAGE_H
  const g = c.getContext('2d')
  const [bg, fg, ink] = comic.palette
  g.fillStyle = '#efe4c8'
  g.fillRect(0, 0, PAGE_W, PAGE_H)
  halftone(g, 0, 0, PAGE_W, PAGE_H, 'rgba(120,90,50,0.10)', 10, (x, y) => 1 - y)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.font = `44px ${DISPLAY}`
  g.fillText('LONGBOX', PAGE_W / 2, 120)
  g.fillStyle = bg
  g.fillRect(PAGE_W / 2 - 70, 134, 140, 6)
  g.fillStyle = ink
  g.font = `600 13px ${BODY}`
  const lines = [
    `${comic.title}${comic.subtitle ? ': ' + comic.subtitle : ''}`,
    `${comic.publisher}  ·  Issue #${comic.issue}`,
    comic.release ? `Released ${comic.release}` : '',
    '',
    'Collect them all. Bag and board',
    'your favorites, and keep them',
    'out of direct sunlight.',
  ]
  lines.forEach((t, i) => g.fillText(t, PAGE_W / 2, 190 + i * 24, PAGE_W - 60))
  g.fillStyle = fg
  g.beginPath()
  g.arc(PAGE_W / 2, 420, 38, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = ink
  g.font = `34px ${DISPLAY}`
  g.fillText(`#${comic.issue}`, PAGE_W / 2, 432)
  return c
}

export function makeGlowCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,220,110,0.95)')
  grd.addColorStop(0.35, 'rgba(255,170,60,0.45)')
  grd.addColorStop(1, 'rgba(255,140,40,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  return c
}
