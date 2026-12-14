import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { ComicBook, BOOK } from './ComicBook.js'
import { PAGE_THEMES, CHARACTERS } from './themes.js'

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const clamp = THREE.MathUtils.clamp

const BG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`
// Print-style background: two offset Ben-Day dot screens in different inks over a vivid gradient,
// burst rays, a spotlight behind the books and a little paper grain. Colours come from the page theme.
const BG_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uPtr;
  uniform vec3 uTop;
  uniform vec3 uBot;
  uniform vec3 uInk1;
  uniform vec3 uInk2;
  uniform vec3 uGlow;
  uniform float uStyle;
  uniform float uFx;
  uniform float uScene;
  uniform float uComic;
  uniform float uFxAmt;
  varying vec2 vUv;

  float screen(vec2 p, float ang, float r) {
    float c = cos(ang), s = sin(ang);
    vec2 g = fract(mat2(c, -s, s, c) * p) - 0.5;
    return smoothstep(r, r - 0.14, length(g));
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  vec3 halftoneStyle() {
    float aspect = uRes.x / uRes.y;
    float cell = uRes.y / 40.0;
    vec2 px = vUv * uRes / cell;
    vec2 uv = vec2(vUv.x * aspect, vUv.y);
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.48);
    float dist = length(c);

    // gradient + spotlight
    vec3 col = mix(uBot, uTop, smoothstep(0.0, 1.0, vUv.y));
    col += uGlow * smoothstep(0.85, 0.0, dist) * 0.3;

    // burst rays
    float rays = smoothstep(0.42, 0.58, 0.5 + 0.5 * sin(atan(c.y, c.x) * 10.0 + uTime * 0.06));
    col += uInk1 * rays * smoothstep(1.3, 0.05, dist) * 0.2;

    // two dot screens at different angles, swelling around the pointer and with a slow wave
    float d = distance(uv, vec2(uPtr.x * aspect, uPtr.y));
    float near = smoothstep(1.1, 0.0, d);
    float wave1 = 0.5 + 0.5 * sin(uv.x * 3.0 + uTime * 0.35) * cos(uv.y * 2.6 - uTime * 0.27);
    float wave2 = 0.5 + 0.5 * cos(uv.x * 2.2 - uTime * 0.3) * sin(uv.y * 3.1 + uTime * 0.22);
    float edge = smoothstep(0.2, 1.1, dist); // bigger dots toward the edges, calmer behind the books
    float r1 = clamp(0.05 + near * 0.3 + wave1 * 0.07 + edge * 0.07, 0.0, 0.5);
    float r2 = clamp(0.03 + near * 0.24 + wave2 * 0.06 + edge * 0.05, 0.0, 0.42);
    float d1 = screen(px, 0.2618, r1);
    float d2 = screen(px + 0.35, 1.309, r2);
    col = mix(col, uInk1, d1 * 0.62);
    col = mix(col, uInk2, d2 * 0.5);

    col *= mix(0.5, 1.0, smoothstep(1.25, 0.25, distance(vUv, vec2(0.5))));
    return col;
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }

  // flowing aurora ribbons over a starfield
  vec3 auroraStyle() {
    float aspect = uRes.x / uRes.y;
    vec2 q = vec2(vUv.x * aspect, vUv.y);
    float t = uTime * 0.04;
    vec3 col = mix(uBot, uTop, smoothstep(0.0, 1.0, vUv.y));
    float a = fbm(q * vec2(1.4, 2.2) + vec2(t, -t * 0.6));
    float b = fbm(q * vec2(2.0, 3.0) + a * 1.6 - vec2(0.0, t));
    float ribbon = smoothstep(0.38, 0.8, b) * smoothstep(0.1, 0.55, vUv.y) * smoothstep(1.05, 0.55, vUv.y);
    col += uInk1 * ribbon * 0.75;
    col += uInk2 * smoothstep(0.45, 0.9, a) * smoothstep(0.9, 0.3, vUv.y) * 0.5;
    col += uGlow * smoothstep(0.9, 0.0, length(vec2((vUv.x - 0.5) * aspect, vUv.y - 0.3))) * 0.25;
    // stars
    vec2 sp = vUv * uRes / 7.0;
    float st = step(0.985, hash(floor(sp))) * (0.5 + 0.5 * sin(uTime * 1.5 + hash(floor(sp)) * 40.0));
    col += vec3(1.0) * st * (1.0 - ribbon) * 0.8;
    return col * mix(0.6, 1.0, smoothstep(1.2, 0.3, distance(vUv, vec2(0.5))));
  }

  // night skyline: parallax layers of lit buildings against a glowing horizon and a moon
  vec3 cityStyle() {
    float aspect = uRes.x / uRes.y;
    vec3 horizon = mix(uGlow, uInk1, 0.35);
    vec3 col = mix(horizon * 0.85, uBot, smoothstep(0.0, 0.42, vUv.y));
    col = mix(col, uTop, smoothstep(0.3, 1.0, vUv.y));
    vec2 mp = vec2((vUv.x - 0.78) * aspect, vUv.y - 0.74);
    float md = length(mp);
    col += uGlow * smoothstep(0.55, 0.0, md) * 0.35;
    col = mix(col, mix(uInk2, vec3(1.0), 0.6), smoothstep(0.075, 0.07, md));
    vec2 sp = vUv * uRes / 5.0;
    float tw = 0.6 + 0.4 * sin(uTime * 1.3 + hash(floor(sp)) * 50.0);
    col += vec3(1.0) * step(0.993, hash(floor(sp))) * smoothstep(0.45, 0.85, vUv.y) * tw * 0.8;
    vec3 dark = uBot * 0.12 + uTop * 0.04;
    for (int k = 0; k < 3; k++) {
      float fk = float(k); // 0 far ... 2 near
      float scale = 8.0 - fk * 2.2;
      float x = vUv.x * aspect * scale + fk * 7.3 + uPtr.x * (0.15 + fk * 0.25) + uTime * 0.004 * (fk + 1.0);
      float id = floor(x);
      float h = (0.13 + 0.3 * hash(vec2(id, fk * 13.1))) * (0.75 + fk * 0.2);
      float top = h - 0.02 + fk * 0.0;
      if (vUv.y < top) {
        vec3 wall = mix(horizon * 0.5, dark, 0.5 + fk * 0.25);
        float rows = 34.0 + fk * 8.0;
        float wx = fract(x * 4.0);
        float wy = fract(vUv.y * rows);
        vec2 cell = vec2(floor(x * 4.0), floor(vUv.y * rows));
        float lit = step(0.66 - fk * 0.05, hash(cell + id * 3.7 + fk * 19.0));
        lit *= step(0.18, wx) * step(wx, 0.82) * step(0.22, wy) * step(wy, 0.78);
        lit *= 0.7 + 0.3 * sin(uTime * 0.6 + hash(cell) * 30.0);
        vec3 win = mix(uInk2, uInk1, hash(cell + 5.0));
        wall += win * lit * (0.55 + fk * 0.3);
        col = wall;
      }
    }
    col += uGlow * smoothstep(0.18, 0.0, vUv.y) * 0.18;
    return col * mix(0.65, 1.0, smoothstep(1.25, 0.3, distance(vUv, vec2(0.5))));
  }

  // ---- character overlays -------------------------------------------------
  vec3 batSignal(vec3 col) {
    float aspect = uRes.x / uRes.y;
    vec2 q = vec2((vUv.x - 0.78) * aspect, vUv.y - 0.74);
    float disc = smoothstep(0.105, 0.1, length(q));
    vec2 b = q * 9.5;
    float ax = abs(b.x);
    float top = 0.12 + 0.42 * smoothstep(0.2, 0.9, ax);
    float sc = abs(sin((ax - 0.15) * 4.3));
    float bot = -0.1 - 0.3 * sc * smoothstep(0.1, 0.3, ax);
    float wings = step(bot, b.y) * step(b.y, top) * step(0.12, ax) * step(ax, 0.93);
    float body = step(ax, 0.17) * step(-0.42, b.y) * step(b.y, 0.3);
    float ears = step(0.04, ax) * step(ax, 0.16) * step(0.25, b.y) * step(b.y, 0.25 + (0.16 - ax) * 4.5);
    float bat = clamp(wings + body + ears, 0.0, 1.0);
    vec3 yellow = vec3(1.0, 0.85, 0.25);
    col += uInk2 * smoothstep(0.5, 0.0, length(q)) * 0.35 * uFxAmt;
    col = mix(col, yellow, disc * uFxAmt);
    col = mix(col, vec3(0.04, 0.04, 0.07), disc * bat * uFxAmt);
    // beam cutting down through the haze
    vec2 d = vec2((vUv.x - 0.78) * aspect, vUv.y - 0.74);
    float beam = smoothstep(0.16, 0.0, abs(d.x + (0.74 - vUv.y) * 0.45)) * step(vUv.y, 0.74) * smoothstep(0.0, 0.6, vUv.y);
    col += yellow * beam * 0.07 * uFxAmt;
    return col;
  }

  vec3 spiderWeb(vec3 col) {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    float web = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 o = k == 0 ? vec2(0.0, 1.0) : vec2(aspect, 0.0);
      vec2 w = p - o;
      float ang = atan(w.y, w.x);
      float r = length(w);
      float lo = k == 0 ? -1.5708 : 1.5708;
      float inQuad = step(0.0, (ang - lo) * (k == 0 ? 1.0 : -1.0)) * step(abs(ang - lo - (k == 0 ? 0.785 : -0.785)), 0.80);
      float step_ = 1.5708 / 7.0;
      float da = abs(fract((ang - lo) / step_ + 0.5) - 0.5) * step_;
      float spoke = smoothstep(0.006, 0.0, da * r);
      float rr = r + 0.012 * sin(ang * 21.0); // sag between spokes
      float t = fract(rr * 5.5);
      float ring = smoothstep(0.007, 0.0, min(t, 1.0 - t) / 5.5);
      web += (spoke + ring) * inQuad * smoothstep(1.7, 0.1, r);
    }
    return col + vec3(1.0) * clamp(web, 0.0, 1.0) * 0.5 * uFxAmt;
  }

  vec3 lightning(vec3 col) {
    float slot = floor(uTime * 0.55);
    float ph = fract(uTime * 0.55);
    float on = step(0.4, hash(vec2(slot, 1.7)));
    float env = exp(-ph * 12.0) * on;
    float bx = 0.15 + 0.7 * hash(vec2(slot, 2.3));
    float jag = (fbm(vec2(vUv.y * 7.0, slot)) - 0.5) * 0.22 + sin(vUv.y * 40.0 + slot) * 0.006;
    float d = abs(vUv.x - bx - jag * smoothstep(1.0, 0.2, vUv.y));
    float bolt = smoothstep(0.007, 0.0, d) * smoothstep(0.15, 0.6, vUv.y);
    col += uInk2 * (bolt * 1.4 + smoothstep(0.09, 0.0, d) * 0.35 * smoothstep(0.15, 0.6, vUv.y)) * env * uFxAmt;
    col += uInk1 * env * 0.18 * uFxAmt;
    float clouds = fbm(vec2(vUv.x * uRes.x / uRes.y * 2.0, vUv.y * 3.0) + uTime * 0.03);
    col += uInk1 * smoothstep(0.4, 0.9, clouds) * smoothstep(0.35, 1.0, vUv.y) * 0.18 * uFxAmt;
    return col;
  }

  vec3 techGrid(vec3 col) {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    vec2 g = abs(fract(p * 12.0) - 0.5);
    float line = smoothstep(0.47, 0.5, max(g.x, g.y));
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.48);
    float r = length(c);
    col += uInk2 * line * 0.1 * smoothstep(1.2, 0.2, r) * uFxAmt;
    float rings = smoothstep(0.004, 0.0, abs(r - 0.2)) + smoothstep(0.003, 0.0, abs(r - 0.13)) * 0.8;
    float ticks = step(0.5, fract(atan(c.y, c.x) * 6.0 / 3.14159 + uTime * 0.05)) * smoothstep(0.004, 0.0, abs(r - 0.27));
    col += uInk2 * (rings + ticks) * 0.45 * uFxAmt;
    col += uInk2 * smoothstep(0.24, 0.0, r) * 0.16 * uFxAmt;
    return col;
  }

  vec3 sunburst(vec3 col) {
    float aspect = uRes.x / uRes.y;
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y + 0.12);
    float ang = atan(c.y, c.x);
    float ray = step(0.5, fract(ang * 8.0 / 3.14159 + uTime * 0.02));
    float r = length(c);
    col += uInk1 * ray * smoothstep(1.6, 0.1, r) * 0.2 * uFxAmt;
    col += uInk1 * smoothstep(0.5, 0.0, r) * 0.25 * uFxAmt;
    return col;
  }

  // ---- detailed character scenes -------------------------------------------
  float rainLayer(float slant, float dens, float speed) {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    float u = (p.x + p.y * slant) * dens;
    float id = floor(u);
    float h = hash(vec2(id, 3.1));
    float fx = abs(fract(u) - 0.5);
    float y = fract(p.y * 0.9 + uTime * (speed + h * 0.5) + h * 7.0);
    float streak = smoothstep(0.0, 0.02, y) * smoothstep(0.14, 0.02, y);
    return streak * step(0.55, h) * smoothstep(0.16, 0.0, fx);
  }

  float vignette() { return mix(0.6, 1.0, smoothstep(1.25, 0.3, distance(vUv, vec2(0.5)))); }

  // forked lightning; seed varies position, rate how often it strikes
  vec3 boltFn(vec3 col, vec3 tint, float seed, float rate) {
    float slot = floor(uTime * rate + seed * 3.0);
    float ph = fract(uTime * rate + seed * 3.0);
    float on = step(0.35, hash(vec2(slot, seed + 1.7)));
    float env = exp(-ph * 11.0) * on;
    float bx = 0.12 + 0.76 * hash(vec2(slot, seed + 2.3));
    float jag = (fbm(vec2(vUv.y * 8.0, slot + seed)) - 0.5) * 0.24;
    float d = abs(vUv.x - bx - jag * smoothstep(1.0, 0.25, vUv.y));
    float fork = abs(vUv.x - bx - jag * 0.6 - (vUv.y - 0.55) * 0.35) * step(vUv.y, 0.55) * step(0.3, vUv.y);
    float vis = smoothstep(0.1, 0.55, vUv.y);
    float core = smoothstep(0.006, 0.0, d) * vis + smoothstep(0.004, 0.0, fork) * 0.7 * step(0.3, vUv.y);
    float halo = smoothstep(0.1, 0.0, d) * vis * 0.4;
    return col + tint * (core * 1.5 + halo) * env * uFxAmt + tint * env * 0.1 * uFxAmt;
  }

  vec3 skylineLayers(vec3 col, vec3 horizon, float spire, float winProb) {
    float aspect = uRes.x / uRes.y;
    vec3 dark = uBot * 0.1 + uTop * 0.04;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float scale = 7.5 - fk * 2.2;
      float x = vUv.x * aspect * scale + fk * 7.3 + uPtr.x * (0.15 + fk * 0.25);
      float id = floor(x);
      float fx = fract(x);
      float h = (0.13 + 0.3 * hash(vec2(id, fk * 13.1))) * (0.75 + fk * 0.2);
      float top = h - 0.02;
      float sp = step(1.0 - spire, hash(vec2(id, fk * 5.7 + 1.0)));
      float spireY = sp * pow(max(0.0, 1.0 - abs(fx - 0.5) * 2.0), 1.6) * (0.1 + 0.08 * hash(vec2(id, 9.0)));
      float ant = step(0.82, hash(vec2(id, fk * 3.3))) * step(abs(fx - 0.5), 0.012) * 0.07; // antenna
      if (vUv.y < top + spireY + ant) {
        vec3 wall = mix(horizon * 0.5, dark, 0.5 + fk * 0.25);
        float rows = 34.0 + fk * 8.0;
        float wx = fract(x * 4.0);
        float wy = fract(vUv.y * rows);
        vec2 cell = vec2(floor(x * 4.0), floor(vUv.y * rows));
        float lit = step(winProb - fk * 0.05, hash(cell + id * 3.7 + fk * 19.0));
        lit *= step(0.18, wx) * step(wx, 0.82) * step(0.22, wy) * step(wy, 0.78) * step(vUv.y, top);
        lit *= 0.7 + 0.3 * sin(uTime * 0.6 + hash(cell) * 30.0);
        vec3 win = mix(uInk2, uInk1, hash(cell + 5.0));
        wall += win * lit * (0.55 + fk * 0.3);
        // roof edge light
        wall += horizon * smoothstep(top - 0.006, top, vUv.y) * step(vUv.y, top + 0.002) * 0.3;
        float topEdge = smoothstep(0.005, 0.0, (top + spireY + ant) - vUv.y);
        float sideEdge = smoothstep(0.0025, 0.0, min(fx, 1.0 - fx) / (aspect * scale)) * step(vUv.y, top);
        wall = mix(wall, vec3(0.02, 0.015, 0.035), clamp(topEdge + sideEdge, 0.0, 1.0) * 0.9);
        col = wall;
      }
      col = mix(col, horizon * 0.55, 0.1 * (1.0 - fk * 0.4) * (0.5 + 0.5 * fbm(vec2(vUv.x * aspect * 3.0 + uTime * 0.02, fk))));
    }
    return col;
  }

  vec3 sceneBatman() {
    float aspect = uRes.x / uRes.y;
    vec3 horizon = mix(uGlow, uInk1, 0.3);
    vec3 col = mix(horizon * 0.55, uBot, smoothstep(0.0, 0.35, vUv.y));
    col = mix(col, uTop, smoothstep(0.3, 1.0, vUv.y));
    float cl = fbm(vec2(vUv.x * aspect * 1.3 + uTime * 0.015, vUv.y * 2.8));
    col += uInk1 * smoothstep(0.45, 0.85, cl) * 0.14 * smoothstep(0.3, 0.9, vUv.y);
    col = batSignal(col);
    float slot = floor(uTime * 0.2);
    col += uInk1 * step(0.6, hash(vec2(slot, 4.0))) * exp(-fract(uTime * 0.2) * 28.0) * 0.3;
    col = skylineLayers(col, horizon, 0.7, 0.64);
    col += vec3(0.55, 0.68, 0.85) * (rainLayer(0.25, 150.0, 1.3) * 0.35 + rainLayer(0.25, 90.0, 1.0) * 0.22);
    return col * vignette();
  }

  vec3 sceneSpider() {
    float aspect = uRes.x / uRes.y;
    vec3 horizon = mix(uGlow, uInk1, 0.2);
    vec3 col = mix(horizon * 0.9, uBot, smoothstep(0.0, 0.4, vUv.y));
    col = mix(col, uTop, smoothstep(0.35, 1.0, vUv.y));
    vec2 sc = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.22);
    col += uInk2 * smoothstep(0.6, 0.0, length(sc)) * 0.18;
    float cl = fbm(vec2(vUv.x * aspect * 2.0 - uTime * 0.02, vUv.y * 6.0));
    col += uInk1 * smoothstep(0.5, 0.9, cl) * 0.12 * smoothstep(0.1, 0.5, vUv.y) * smoothstep(0.8, 0.4, vUv.y);
    col = skylineLayers(col, horizon, 0.0, 0.6);
    // spider-sense pulse
    float r = length(vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5));
    float pr = fract(r * 1.1 - uTime * 0.12);
    col += uInk1 * smoothstep(0.025, 0.0, min(pr, 1.0 - pr)) * smoothstep(1.1, 0.2, r) * 0.28;
    col = spiderWeb(col);
    if (uScene > 8.5) { // Miles: spray-paint splatter
      vec2 g = vUv * vec2(aspect, 1.0) * 6.0;
      vec2 id = floor(g);
      float hh = hash(id);
      float d = length(fract(g) - 0.5 - (vec2(hash(id + 1.0), hash(id + 2.0)) - 0.5) * 0.5);
      col += mix(uInk1, uInk2, hash(id + 3.0)) * step(0.82, hh) * smoothstep(0.12 * hh + 0.04, 0.0, d) * 0.45;
    }
    return col * vignette();
  }

  vec3 sceneThor() {
    float aspect = uRes.x / uRes.y;
    vec3 col = mix(uBot, uTop, smoothstep(0.0, 1.0, vUv.y));
    float t = uTime * 0.025;
    float c1 = fbm(vec2(vUv.x * aspect * 1.2 + t, vUv.y * 2.6));
    float c2 = fbm(vec2(vUv.x * aspect * 2.0 - t * 1.6, vUv.y * 4.0 + 3.0));
    col = mix(col, uInk1 * 0.4, smoothstep(0.42, 0.85, c1) * 0.75);
    col = mix(col, uTop * 0.4, smoothstep(0.45, 0.8, c2) * 0.5);
    col = boltFn(col, uInk2, 0.0, 0.5);
    col = boltFn(col, uInk2, 1.0, 0.37);
    // rainbow bridge
    vec2 bc = vec2((vUv.x - 0.5) * aspect, vUv.y + 1.05);
    float br = length(bc);
    float band = smoothstep(0.045, 0.0, abs(br - 1.3));
    float ang = atan(bc.y, bc.x);
    vec3 rb = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + (br - 1.3) * 7.0));
    col += rb * band * 0.5 + rb * smoothstep(0.2, 0.0, abs(br - 1.3)) * 0.07;
    col += vec3(0.7, 0.8, 1.0) * (rainLayer(0.12, 160.0, 1.6) * 0.3 + rainLayer(0.12, 100.0, 1.2) * 0.2);
    return col * vignette();
  }

  vec3 sceneBlackAdam() {
    float aspect = uRes.x / uRes.y;
    vec3 col = mix(uGlow * 0.55, uBot, smoothstep(0.0, 0.5, vUv.y));
    col = mix(col, uTop, smoothstep(0.4, 1.0, vUv.y));
    vec2 sc = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.4);
    float sr = length(sc);
    col += uInk2 * smoothstep(0.75, 0.0, sr) * 0.35;
    col += uInk1 * step(0.5, fract(atan(sc.y, sc.x) * 9.0 / 3.14159 + uTime * 0.015)) * smoothstep(1.4, 0.1, sr) * 0.1;
    col = mix(col, mix(uInk2, vec3(1.0), 0.5), smoothstep(0.13, 0.125, sr));
    col = boltFn(col, uInk2, 2.0, 0.45);
    // pyramids (far to near)
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float cx = (0.18 + fk * 0.34 + 0.05 * sin(fk * 4.0)) * aspect;
      float w = 0.2 + 0.12 * fk;
      float hgt = 0.2 + 0.1 * fk;
      float base = 0.13 + 0.02 * fk;
      float x = abs(vUv.x * aspect - cx);
      float roofY = base + hgt * (1.0 - x / w);
      float inP = step(x, w) * step(vUv.y, roofY) * step(base - 0.02, vUv.y);
      float side = step(vUv.x * aspect, cx);
      vec3 pc = mix(uBot * 0.35, uGlow * 0.35, side * 0.7 + 0.1) * (0.8 - fk * 0.12);
      pc += uInk2 * smoothstep(0.01, 0.0, abs(vUv.y - roofY + x * 0.0)) * inP * 0.0;
      col = mix(col, pc, inP);
    }
    // dunes
    float dune = 0.1 + 0.035 * sin(vUv.x * aspect * 3.2 + 1.0) + 0.02 * sin(vUv.x * aspect * 7.0);
    float inD = step(vUv.y, dune);
    float ripple = 0.5 + 0.5 * sin(vUv.y * 220.0 + vUv.x * 30.0);
    col = mix(col, mix(uBot * 0.3, uInk1 * 0.5, ripple * 0.3 + smoothstep(dune - 0.03, dune, vUv.y) * 0.5), inD);
    // drifting sand
    vec2 sg = vec2(vUv.x * aspect * 60.0 - uTime * 14.0, vUv.y * 40.0);
    col += uInk2 * step(0.985, hash(floor(sg))) * smoothstep(0.55, 0.0, vUv.y) * 0.5;
    return col * vignette();
  }

  vec3 sceneIronMan() {
    float aspect = uRes.x / uRes.y;
    vec3 col = mix(uBot, uTop, smoothstep(0.0, 1.0, vUv.y)) * 0.9;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    vec2 gg = abs(fract(p * vec2(10.0) ) - 0.5);
    col += uInk2 * smoothstep(0.47, 0.5, max(gg.x, gg.y)) * 0.07;
    vec2 gg2 = abs(fract(p * 40.0) - 0.5);
    col += uInk1 * smoothstep(0.48, 0.5, max(gg2.x, gg2.y)) * 0.05;
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    float r = length(c);
    float ang = atan(c.y, c.x);
    float tau = 6.2832;
    float seg1 = step(0.12, fract(ang / tau * 10.0 + uTime * 0.08)) * smoothstep(0.006, 0.0, abs(r - 0.25));
    float seg2 = step(0.3, fract(ang / tau * 6.0 - uTime * 0.12)) * smoothstep(0.005, 0.0, abs(r - 0.31));
    float ticks = step(0.85, fract(ang / tau * 72.0)) * step(0.33, r) * step(r, 0.355);
    float inner = smoothstep(0.004, 0.0, abs(r - 0.15)) + smoothstep(0.003, 0.0, abs(r - 0.1)) * 0.7;
    col += uInk2 * (seg1 + seg2 + ticks * 0.7 + inner) * 0.6;
    col += uInk2 * smoothstep(0.2, 0.0, r) * 0.2 + uGlow * smoothstep(0.5, 0.0, r) * 0.12;
    // crosshair
    float cross = max(smoothstep(0.0015, 0.0, abs(c.x)) * step(0.36, abs(c.y)) * step(abs(c.y), 0.55), smoothstep(0.0015, 0.0, abs(c.y)) * step(0.36, abs(c.x)) * step(abs(c.x), 0.62));
    col += uInk2 * cross * 0.5;
    // brackets
    float bx = min(vUv.x, 1.0 - vUv.x);
    float by = min(vUv.y, 1.0 - vUv.y);
    float br = step(abs(bx - 0.03), 0.0012) * step(by, 0.13) + step(abs(by - 0.03), 0.0012) * step(bx, 0.09) * 1.0;
    col += uInk2 * br * 0.7;
    // scan line
    float sc = fract(uTime * 0.1);
    col += uInk2 * smoothstep(0.012, 0.0, abs(vUv.y - sc)) * 0.18 + uInk1 * smoothstep(0.1, 0.0, vUv.y - sc) * step(sc, vUv.y) * 0.0;
    // data bars
    float inBars = step(0.9, vUv.x) * step(vUv.x, 0.975) * step(0.2, vUv.y) * step(vUv.y, 0.8);
    float row = floor(vUv.y * 30.0);
    float len = 0.2 + 0.8 * hash(vec2(row, floor(uTime * 1.2 + row)));
    col += uInk2 * inBars * step((vUv.x - 0.9) / 0.075, len) * step(0.25, fract(vUv.y * 30.0)) * step(fract(vUv.y * 30.0), 0.7) * 0.45;
    return col * vignette();
  }

  vec3 sceneCapMarvel() {
    float aspect = uRes.x / uRes.y;
    vec3 col = mix(uBot * 0.45, uTop, smoothstep(0.0, 1.0, vUv.y));
    float n1 = fbm(vec2(vUv.x * aspect * 1.6 + uTime * 0.01, vUv.y * 2.0));
    float n2 = fbm(vec2(vUv.x * aspect * 2.6 + 5.0, vUv.y * 3.5 - uTime * 0.012));
    col += uGlow * smoothstep(0.4, 0.9, n1) * 0.45 + uInk2 * smoothstep(0.45, 0.9, n2) * 0.35;
    vec2 sp = vUv * uRes / 6.0;
    vec2 cell = floor(sp);
    float sh = hash(cell);
    float tw = 0.5 + 0.5 * sin(uTime * 1.6 + sh * 60.0);
    float star = step(0.985, sh) * tw;
    vec2 f = fract(sp) - 0.5;
    col += vec3(1.0) * star * (0.7 + 0.5 * smoothstep(0.5, 0.0, min(abs(f.x), abs(f.y)) * 5.0)) * 0.8;
    // planet limb
    vec2 pc = vec2((vUv.x - 0.5) * aspect, vUv.y + 0.62);
    float pr = length(pc);
    float planet = smoothstep(0.9, 0.895, pr);
    vec3 pcol = mix(uBot * 0.15, uInk2 * 0.5, fbm(pc * 5.0));
    col = mix(col, pcol, planet);
    col += uInk2 * smoothstep(0.03, 0.0, abs(pr - 0.9)) * 0.9 + uGlow * smoothstep(0.12, 0.0, pr - 0.9) * step(0.9, pr) * 0.4;
    // photon star
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    float r = length(c);
    float ang = atan(c.y, c.x);
    float rays = pow(abs(cos(ang * 4.0 + uTime * 0.05)), 40.0) * 0.9 + pow(abs(cos(ang * 4.0 + 0.785 - uTime * 0.04)), 70.0) * 0.5;
    col += uInk1 * rays * exp(-r * 2.6) * 0.8;
    col += uInk1 * exp(-r * 6.0) * 0.5;
    float pr2 = fract(r * 1.3 - uTime * 0.09);
    col += uInk1 * smoothstep(0.02, 0.0, min(pr2, 1.0 - pr2)) * exp(-r * 2.2) * 0.35;
    return col * vignette();
  }

  vec3 sceneNightwing() {
    float aspect = uRes.x / uRes.y;
    vec3 horizon = mix(uGlow, uInk1, 0.4);
    vec3 col = mix(horizon * 0.7, uBot, smoothstep(0.0, 0.4, vUv.y));
    col = mix(col, uTop, smoothstep(0.35, 1.0, vUv.y));
    vec2 mp = vec2((vUv.x - 0.22) * aspect, vUv.y - 0.78);
    col += uInk2 * smoothstep(0.5, 0.0, length(mp)) * 0.2;
    col = mix(col, mix(uInk2, vec3(1.0), 0.65), smoothstep(0.065, 0.06, length(mp)));
    vec2 sp = vUv * uRes / 5.0;
    col += vec3(1.0) * step(0.993, hash(floor(sp))) * smoothstep(0.5, 0.9, vUv.y) * 0.7;
    col = skylineLayers(col, horizon, 0.12, 0.6);
    // neon signs on the near buildings
    vec2 ng = vec2(vUv.x * aspect * 5.2, vUv.y * 9.0);
    vec2 nid = floor(ng);
    float nh = hash(nid + 17.0);
    float sign = step(0.93, nh) * step(0.18, fract(ng.x)) * step(fract(ng.x), 0.5) * step(0.15, fract(ng.y)) * step(fract(ng.y), 0.8) * step(vUv.y, 0.32) * step(0.08, vUv.y);
    col += mix(uInk1, uInk2, hash(nid)) * sign * (0.7 + 0.3 * sin(uTime * 3.0 + nh * 90.0));
    // suspension bridge cables
    float u = vUv.x * 2.0 - 1.0;
    float arc = 0.3 + 0.34 * (1.0 - u * u);
    float deck = 0.2;
    float cable = smoothstep(0.003, 0.0, abs(vUv.y - arc));
    float susp = smoothstep(0.0012, 0.0, abs(fract(vUv.x * 36.0) - 0.5) - 0.48) * step(deck, vUv.y) * step(vUv.y, arc);
    float roadway = smoothstep(0.004, 0.0, abs(vUv.y - deck));
    float tower = (smoothstep(0.006, 0.0, abs(abs(u) - 0.7))) * step(vUv.y, 0.7) * step(deck - 0.05, vUv.y);
    col += uInk2 * (cable * 0.8 + susp * 0.25 + roadway * 0.5 + tower * 0.4);
    col += uInk2 * smoothstep(0.003, 0.0, abs(fract(vUv.x * 36.0 + uTime * 0.0) - 0.5) - 0.495) * 0.0;
    return col * vignette();
  }

  vec3 sceneWatchmen() {
    float aspect = uRes.x / uRes.y;
    vec3 yellow = uInk1;
    vec3 col = yellow * (0.85 + 0.15 * fbm(vUv * 6.0));
    vec2 px = vUv * uRes / 14.0;
    float c0 = cos(0.2618), s0 = sin(0.2618);
    vec2 g = fract(mat2(c0, -s0, s0, c0) * px) - 0.5;
    float edge = smoothstep(0.1, 1.0, distance(vUv, vec2(0.5)));
    col = mix(col, vec3(0.05), smoothstep(0.1 + edge * 0.45, 0.0, length(g)) * edge * 1.3);
    vec2 c = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    float r = length(c);
    float ang = atan(c.y, c.x);
    float face = smoothstep(0.35, 0.345, r);
    col = mix(col, yellow * 1.05, face * 0.9);
    vec3 ink = vec3(0.05, 0.04, 0.02);
    col = mix(col, ink, smoothstep(0.007, 0.0, abs(r - 0.34)) + smoothstep(0.004, 0.0, abs(r - 0.3)) * 0.6);
    float a = fract(ang / 6.2832 * 12.0 + 0.5);
    col = mix(col, ink, smoothstep(0.03, 0.0, abs(a - 0.5)) * step(0.27, r) * step(r, 0.335));
    // minute hand at 11:58, hour hand just before twelve
    vec2 mh = vec2(sin(-0.21), cos(-0.21));
    float mp = dot(c, mh);
    float md = abs(c.x * mh.y - c.y * mh.x);
    col = mix(col, ink, step(0.0, mp) * step(mp, 0.29) * smoothstep(0.008, 0.004, md));
    vec2 hh = vec2(sin(-0.12), cos(-0.12));
    float hp = dot(c, hh);
    float hd = abs(c.x * hh.y - c.y * hh.x);
    col = mix(col, ink, step(0.0, hp) * step(hp, 0.19) * smoothstep(0.013, 0.008, hd));
    col = mix(col, ink, smoothstep(0.02, 0.016, r));
    // the blood splat
    vec2 sp2 = c - vec2(0.06, 0.2);
    float blood = smoothstep(0.05, 0.045, length(sp2)) + smoothstep(0.014, 0.01, length(sp2 - vec2(0.065, -0.03))) + smoothstep(0.02, 0.0, abs(sp2.x + 0.01)) * step(-0.17, sp2.y) * step(sp2.y, -0.04) * 0.8;
    col = mix(col, vec3(0.75, 0.05, 0.05), clamp(blood, 0.0, 1.0) * face);
    return col;
  }

  // ---- comic-game look (flat bands, ink, halftone shadows, hatched corners) ----
  vec3 comicPost(vec3 col) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 pq = floor(col * 6.0 + 0.5) / 6.0;
    col = mix(col, pq, 0.75 * uComic);
    vec2 jit = vec2(hash(vec2(floor(uTime * 8.0), 1.0)), hash(vec2(floor(uTime * 8.0), 2.0))) * 3.0;
    vec2 px = (vUv * uRes + jit) / 8.0;
    float cs = cos(0.7854), sn = sin(0.7854);
    vec2 g = fract(mat2(cs, -sn, sn, cs) * px) - 0.5;
    float r = clamp(0.5 - lum * 1.35, 0.0, 0.5);
    col *= 1.0 - smoothstep(r, r - 0.12, length(g)) * 0.4 * uComic * step(0.01, r);
    float ed = smoothstep(0.55, 0.95, distance(vUv, vec2(0.5)));
    float hatch = step(0.5, fract((vUv.x + vUv.y) * uRes.y / 11.0));
    col *= 1.0 - ed * (0.3 + 0.35 * hatch) * uComic;
    col += (hash(floor((vUv * uRes + jit * 4.0) / 2.0)) - 0.5) * 0.05 * uComic; // paper tooth (boils)
    return col;
  }

  float boxD(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }

  // Fabletown-style noir street: moon, inked skyline, fire escape, lamps, steam, neon, wet road
  vec3 sceneWolf() {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    vec3 ink = vec3(0.025, 0.015, 0.04);
    vec3 horizon = mix(uGlow, uInk1, 0.45);
    vec3 col = mix(horizon, uBot, smoothstep(0.05, 0.45, vUv.y));
    col = mix(col, uTop, smoothstep(0.4, 1.0, vUv.y));
    // painted cloud bands
    float px0 = (uPtr.x - 0.5);
    float c1 = fbm(vec2(p.x * 1.5 + uTime * 0.045 + px0 * 0.3, p.y * 3.5));
    float cm1 = step(0.54, c1) * smoothstep(0.35, 0.8, vUv.y);
    col = mix(col, mix(col, uInk1, 0.45) * 1.1, cm1 * 0.75);
    col = mix(col, ink, smoothstep(0.012, 0.0, abs(c1 - 0.54)) * smoothstep(0.35, 0.8, vUv.y) * 0.7);
    float c2 = fbm(vec2(p.x * 1.2 - uTime * 0.03 + 9.0 + px0 * 0.6, p.y * 3.0));
    col = mix(col, col * 0.55, step(0.6, c2) * smoothstep(0.3, 0.9, vUv.y) * 0.65);
    col = mix(col, ink, smoothstep(0.012, 0.0, abs(c2 - 0.6)) * smoothstep(0.3, 0.9, vUv.y) * 0.6);
    // lightning flash in the clouds
    float fs = floor(uTime * 0.25);
    float fl = step(0.55, hash(vec2(fs, 8.0))) * exp(-fract(uTime * 0.25) * 9.0);
    col += mix(uInk2, vec3(1.0), 0.5) * fl * (0.25 + 0.5 * step(0.5, c1)) * smoothstep(0.3, 0.9, vUv.y);
    // moon with inked ring and craters
    vec2 mp = vec2(p.x - 0.2 * aspect, p.y - 0.78);
    float md = length(mp);
    col += uGlow * smoothstep(0.55, 0.0, md) * 0.28;
    vec3 moon = mix(uInk2, vec3(1.0), 0.55);
    moon *= 1.0 - 0.12 * step(0.5, fbm(mp * 22.0)) ;
    col = mix(col, moon, smoothstep(0.09, 0.086, md));
    col = mix(col, ink, smoothstep(0.006, 0.0, abs(md - 0.09)));
    vec2 sp = vUv * uRes / 6.0;
    col += vec3(1.0) * step(0.994, hash(floor(sp))) * smoothstep(0.55, 0.9, vUv.y) * 0.8;
    col = skylineLayers(col, horizon, 0.3, 0.6);

    // steam plume from the manhole
    float sx = 0.58 * aspect;
    float wob = (fbm(vec2(p.y * 3.0, uTime * 0.25)) - 0.5) * 0.22 * p.y;
    float plume = smoothstep(0.14 + p.y * 0.2, 0.0, abs(p.x - sx - wob)) * smoothstep(0.62, 0.08, p.y) * step(0.085, p.y);
    float puff = fbm(vec2(p.x * 7.0, p.y * 4.0 - uTime * 0.45));
    col = mix(col, vec3(0.88, 0.88, 0.98) * 0.7, plume * step(0.5, puff) * 0.5);

    // fire escape on the left (inked)
    float fe = 0.0;
    float fx0 = 0.03 * aspect, fx1 = 0.2 * aspect;
    float inFE = step(fx0, p.x) * step(p.x, fx1);
    for (int k = 0; k < 3; k++) {
      float y = 0.3 + float(k) * 0.14;
      fe += step(abs(p.y - y), 0.004) * inFE;                       // platform
      fe += step(abs(p.y - y - 0.035), 0.0012) * inFE;                // rail
      float stairs = abs(fract((p.x - fx0) * 7.0 + (p.y - y) * 9.0) - 0.5);
      fe += step(0.48, stairs) * step(y, p.y) * step(p.y, y + 0.14) * step(p.x, fx1) * step(fx0 + 0.04 * aspect, p.x) * 0.7;
    }
    fe += (step(abs(p.x - fx0), 0.0025) + step(abs(p.x - fx1), 0.0025)) * step(0.3, p.y) * step(p.y, 0.66);
    col = mix(col, ink, clamp(fe, 0.0, 1.0));

    // street lamps: pole, head, glow, light cone
    for (int k = 0; k < 2; k++) {
      float side = k == 0 ? 0.1 : 0.9;
      float lx = side * aspect;
      float dir = k == 0 ? 1.0 : -1.0;
      float hx = lx + dir * 0.035;
      float hy = 0.47;
      col = mix(col, ink, step(abs(p.x - lx), 0.0032) * step(p.y, hy));
      col = mix(col, ink, step(abs(p.y - hy), 0.003) * step(min(lx, hx), p.x) * step(p.x, max(lx, hx)));
      float hd = length(p - vec2(hx, hy - 0.012));
      float lf = 0.8 + 0.2 * sin(uTime * 2.3 + float(k) * 4.0) * (0.6 + 0.4 * step(0.2, hash(vec2(floor(uTime * 9.0), float(k)))));
      col += uInk2 * smoothstep(0.22, 0.0, hd) * 0.4 * lf;
      col = mix(col, mix(uInk2, vec3(1.0), 0.6), smoothstep(0.014, 0.011, hd));
      col = mix(col, ink, smoothstep(0.003, 0.0, abs(hd - 0.014)));
      float cone = step(abs(p.x - hx), (hy - p.y) * 0.32) * step(p.y, hy - 0.012) * step(0.09, p.y);
      col += uInk2 * cone * 0.14 * (0.6 + 0.4 * (hy - p.y) * 0.0) * smoothstep(0.0, 0.4, hy - p.y + 0.3);
    }

    // neon sign (right), flickering
    vec2 nc = vec2(0.8 * aspect, 0.56);
    float nd = boxD(p, nc, vec2(0.11, 0.05));
    float flick = 0.78 + 0.22 * step(0.15, hash(vec2(floor(uTime * 7.0), 1.0)));
    col += uInk1 * smoothstep(0.1, 0.0, nd) * 0.28 * flick;
    col = mix(col, ink, step(nd, 0.0) * 0.75);
    col = mix(col, mix(uInk1, vec3(1.0), 0.45) * flick, smoothstep(0.005, 0.0, abs(nd + 0.012)));
    float dia = abs(p.x - nc.x) + abs(p.y - nc.y);
    col = mix(col, mix(uInk2, vec3(1.0), 0.35) * flick, smoothstep(0.004, 0.0, abs(dia - 0.035)));

    // wet street with neon reflections and an inked curb
    float ground = step(vUv.y, 0.09);
    vec3 wet = mix(uBot * 0.18, ink, 0.4);
    float streak = 0.3 + 0.7 * hash(vec2(floor(p.x * 55.0), 2.0));
    wet += uInk1 * streak * smoothstep(0.09, 0.0, vUv.y) * (0.18 + 0.1 * sin(p.x * 9.0 + uTime));
    wet += uInk2 * smoothstep(0.4, 0.0, abs(p.x - 0.1 * aspect)) * 0.1 + uInk2 * smoothstep(0.4, 0.0, abs(p.x - 0.9 * aspect)) * 0.1;
    col = mix(col, wet, ground);
    col = mix(col, ink, smoothstep(0.004, 0.0, abs(vUv.y - 0.09)));
    // manhole
    float mh = boxD(vec2(p.x, p.y * 3.2), vec2(sx, 0.16), vec2(0.07, 0.03));
    col = mix(col, ink * 1.6, step(mh, 0.0) * ground);
    // headlights driving along the wet road, with long reflections
    for (int k = 0; k < 2; k++) {
      float fk = float(k);
      float dirn = k == 0 ? 1.0 : -1.0;
      float cx = mod(uTime * (0.16 + fk * 0.07) * dirn + fk * 1.7, aspect + 0.8) - 0.4;
      if (dirn < 0.0) cx = aspect - cx;
      float cy = 0.035 + fk * 0.022;
      vec3 lc = k == 0 ? vec3(1.0, 0.92, 0.65) : vec3(1.0, 0.25, 0.2);
      float hd2 = length((p - vec2(cx, cy)) * vec2(1.0, 2.2));
      col += lc * smoothstep(0.025, 0.0, hd2) * 0.9;
      col += lc * smoothstep(0.35, 0.0, abs(p.x - cx)) * smoothstep(0.09, 0.0, abs(vUv.y - cy + 0.01)) * 0.12 * ground;
      col += lc * smoothstep(0.012, 0.0, abs(p.y - 0.045)) * smoothstep(0.5, 0.0, abs(p.x - cx)) * 0.0;
    }
    // bats crossing the moon, wings flapping
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float bx = mod(uTime * (0.05 + fk * 0.02) + fk * 0.9, aspect + 0.4) - 0.2;
      float by = 0.62 + 0.1 * fk + 0.03 * sin(uTime * 1.3 + fk * 2.0);
      vec2 q = (p - vec2(bx, by)) * (24.0 - fk * 3.0);
      float flap = sin(uTime * 8.0 + fk * 3.0);
      float ax = abs(q.x);
      float qy = q.y - flap * 0.45 * ax;
      float topE = ax < 0.4 ? mix(0.12, 0.55, ax / 0.4) : mix(0.55, 0.05, clamp((ax - 0.4) / 0.6, 0.0, 1.0));
      float botE = -9.0;
      if (ax >= 0.1 && ax < 0.4) { float f = (ax - 0.1) / 0.3; botE = mix(-0.12, -0.42, f) + 0.16 * sin(3.1416 * f); }
      else if (ax >= 0.4 && ax < 0.7) { float f = (ax - 0.4) / 0.3; botE = mix(-0.42, -0.34, f) + 0.16 * sin(3.1416 * f); }
      else if (ax >= 0.7 && ax <= 1.0) { float f = (ax - 0.7) / 0.3; botE = mix(-0.34, 0.05, f) + 0.16 * sin(3.1416 * f); }
      float w = step(0.1, ax) * step(ax, 1.0) * step(botE, qy) * step(qy, topE);
      float body_ = step(length(vec2(q.x * 7.0, qy * 2.6 - 0.05)), 0.55)
                  + step(length(vec2(q.x * 8.0, (qy - 0.17) * 6.0)), 0.5)
                  + step(0.02, ax) * step(ax, 0.11) * step(0.14, qy) * step(qy, 0.14 + (0.11 - ax) * 3.0);
      col = mix(col, ink, clamp(body_ + w, 0.0, 1.0));
    }
    // heavier, gusting rain with a second layer
    float gust = 0.5 + 0.5 * sin(uTime * 0.4);
    col += vec3(0.5, 0.65, 0.85) * (rainLayer(0.2 + gust * 0.15, 160.0, 1.5) * 0.28 + rainLayer(0.3 + gust * 0.15, 90.0, 1.1) * 0.2);
    return col;
  }

  void main() {
    vec3 col;
    if (uScene > 0.5) {
      col = uScene < 1.5 ? sceneBatman() : (uScene < 2.5 || uScene > 8.5) ? sceneSpider() : uScene < 3.5 ? sceneThor() : uScene < 4.5 ? sceneBlackAdam() : uScene < 5.5 ? sceneIronMan() : uScene < 6.5 ? sceneCapMarvel() : uScene < 7.5 ? sceneNightwing() : sceneWatchmen();
    } else {
      col = uStyle < 0.5 ? halftoneStyle() : uStyle < 1.5 ? auroraStyle() : uStyle < 2.5 ? cityStyle() : sceneWolf();
    }
    col = comicPost(col);
    col += (hash(vUv * uRes + uTime) - 0.5) * 0.02; // grain
    gl_FragColor = vec4(col, 1.0);
  }
`

// Hand-tuned hero arrangement: x, y, z, rotZ, rotY, scale
const HERO_SLOTS = [
  [0, 0.0, 0.7, -0.07, -0.22, 1.6],
  [-1.8, 0.75, -0.4, 0.14, 0.38, 1.12],
  [1.8, 0.55, -0.3, -0.12, -0.38, 1.18],
  [-1.5, -1.35, 0.25, -0.18, 0.32, 1.02],
  [1.6, -1.45, 0.2, 0.17, -0.3, 1.04],
  [0.35, 2.0, -1.3, 0.1, 0.12, 0.9],
  [-3.2, -0.15, -1.6, 0.2, 0.5, 0.9],
  [3.3, -0.25, -1.7, -0.16, -0.5, 0.9],
]

const ROOM = { halfW: 7, back: -8, front: 9, height: 3.9, eye: 1.65 }
const WALK_LIMIT = { x: 5.6, zMin: -5.6, zMax: 8 }

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}

export class Stage {
  constructor(host, handlers = {}) {
    this.host = host
    this.handlers = handlers
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }))
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    this.canvas = renderer.domElement
    host.appendChild(this.canvas)

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog(0x120f1d, 13, 32)
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
    this.camera.rotation.order = 'YXZ'
    this.camera.position.set(0, 0, 9)

    const pmrem = new THREE.PMREMGenerator(renderer)
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.envTex
    this.scene.environmentIntensity = 0.4

    const key = new THREE.DirectionalLight(0xfff0d8, 1.7)
    key.position.set(4, 6, 8)
    const rim = new THREE.DirectionalLight(0x5ee7ff, 1.6)
    rim.position.set(-6, 2, -4)
    const warm = new THREE.PointLight(0xff5a4a, 14, 22, 1.6)
    warm.position.set(5, -3, 3)
    this.scene.add(key, rim, warm)

    this.bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: BG_VERT,
        fragmentShader: BG_FRAG,
        depthTest: false,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uRes: { value: new THREE.Vector2(1, 1) },
          uPtr: { value: new THREE.Vector2(0.7, 0.5) },
          uTop: { value: new THREE.Color(PAGE_THEMES.home.top) },
          uBot: { value: new THREE.Color(PAGE_THEMES.home.bot) },
          uInk1: { value: new THREE.Color(PAGE_THEMES.home.ink1) },
          uInk2: { value: new THREE.Color(PAGE_THEMES.home.ink2) },
          uGlow: { value: new THREE.Color(PAGE_THEMES.home.glow) },
          uStyle: { value: 3 },
          uFx: { value: 0 },
          uScene: { value: 0 },
          uComic: { value: 1 },
          uFxAmt: { value: 1 },
        },
      })
    )
    this.bg.frustumCulled = false
    this.bg.renderOrder = -10
    this.scene.add(this.bg)

    this.makeConfetti()
    this.buildRoom()

    this.books = new Map()
    this.bookGroup = new THREE.Group()
    this.scene.add(this.bookGroup)
    this.order = []
    this.orderSet = new Set()
    this.heroIds = []
    this.mode = 'hero'
    this.base = 'shelf'
    this.selectedId = null
    this.panelPx = 0
    this.rtl = false
    this.wide = true
    this.scroll = 0
    this.scrollTarget = 0
    this.lastScroll = 0
    this.maxScroll = 0
    this.spin = 0
    this.spinCur = 0
    this.camZ = 9
    this.camZTarget = 9
    this.themeTarget = {}
    this.page = 'home'
    this.character = null
    this.bgName = 'wolf'
    this.fxId = 0
    this.refreshTheme()
    this.paused = false

    // walk state for the shop room
    this.walkT = { x: 0, z: 6.5, yaw: 0, pitch: 0 }
    this.walk = { ...this.walkT }
    this.keys = new Set()

    this.ptr = new THREE.Vector2(0, 0)
    this.sp = new THREE.Vector2(0, 0)
    this.ptrActive = false
    this.drag = null
    this.hovered = null
    this.hoverCounter = false
    this.ray = new THREE.Raycaster()
    this.clock = new THREE.Clock()

    this.bind()
    this.resize()
    renderer.setAnimationLoop(this.tick)
  }

  makeConfetti() {
    const n = 140
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    const palette = ['#ffd23f', '#ff4d4d', '#2fd6e6', '#fff6e0'].map((c) => new THREE.Color(c))
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22
      pos[i * 3 + 1] = (Math.random() - 0.5) * 12
      pos[i * 3 + 2] = -2 - Math.random() * 6
      const c = palette[i % palette.length]
      col.set([c.r, c.g, c.b], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.confettiTex = canvasTex(64, 64, (g) => {
      g.fillStyle = '#fff'
      g.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const r = i % 2 ? 11 : 28
        g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r)
      }
      g.fill()
    })
    this.confetti = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.16, map: this.confettiTex, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, fog: false })
    )
    this.confetti.frustumCulled = false
    this.scene.add(this.confetti)
  }

  // ---- the walkable shop ---------------------------------------------------

  buildRoom() {
    const room = (this.room = new THREE.Group())
    room.visible = false
    this.scene.add(room)
    this.roomDisposables = []
    const std = (opts) => {
      const m = new THREE.MeshStandardMaterial(opts)
      this.roomDisposables.push(m)
      return m
    }
    const W = ROOM.halfW * 2
    const D = ROOM.front - ROOM.back

    const wood = canvasTex(256, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) {
        const l = 38 + (i % 3) * 5
        g.fillStyle = `hsl(22 40% ${l - 14}%)`
        g.fillRect(0, (i * h) / 8, w, h / 8)
        g.fillStyle = 'rgba(0,0,0,0.35)'
        g.fillRect(0, (i * h) / 8, w, 2)
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`
          g.fillRect(Math.random() * w, (i * h) / 8 + 3, 30 + Math.random() * 80, 1)
        }
      }
    }, [5, 6])
    const wall = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#241a3a'
      g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(255,90,110,0.13)'
      for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
        g.beginPath()
        g.arc(x, y, 3.2, 0, Math.PI * 2)
        g.fill()
      }
    }, [6, 2])
    this.roomDisposables.push(wood, wall)

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std({ map: wood, roughness: 0.5 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.z = (ROOM.back + ROOM.front) / 2
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std({ color: 0x15101f, roughness: 1 }))
    ceil.rotation.x = Math.PI / 2
    ceil.position.set(0, ROOM.height, (ROOM.back + ROOM.front) / 2)
    const wallMat = std({ map: wall, roughness: 0.9 })
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM.height), wallMat)
    back.position.set(0, ROOM.height / 2, ROOM.back)
    const left = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.height), wallMat)
    left.rotation.y = Math.PI / 2
    left.position.set(-ROOM.halfW, ROOM.height / 2, (ROOM.back + ROOM.front) / 2)
    const right = left.clone()
    right.rotation.y = -Math.PI / 2
    right.position.x = ROOM.halfW
    room.add(floor, ceil, back, left, right)

    this.planks = new THREE.Group()
    room.add(this.planks)
    this.plankMat = std({ color: 0x6b4630, roughness: 0.6 })

    // checkout counter: click it to open the cart
    const counter = new THREE.Group()
    const base = new THREE.Mesh(new THREE.BoxGeometry(3, 1.05, 1.1), std({ color: 0x3b2418, roughness: 0.7 }))
    base.position.y = 0.525
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.09, 1.25), std({ color: 0x8a5a36, roughness: 0.45 }))
    top.position.y = 1.1
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.45), std({ color: 0x24222c, roughness: 0.5 }))
    reg.position.set(0.7, 1.31, 0)
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial({ color: 0x7dffb2, toneMapped: false }))
    screen.position.set(0.7, 1.5, 0.12)
    screen.rotation.x = -0.35
    this.roomDisposables.push(screen.material)
    counter.add(base, top, reg, screen)
    counter.position.set(4.1, 0, 5)
    counter.rotation.y = -0.25
    room.add(counter)
    this.counterMeshes = [base, top, reg]
    this.counterMeshes.forEach((m) => (m.userData.counter = true))

    // lights are always in the scene (intensity 0 outside the room) so toggling never recompiles shaders
    this.roomLights = [
      new THREE.PointLight(0xffe0b0, 0, 16, 1.4),
      new THREE.PointLight(0xffe0b0, 0, 16, 1.4),
      new THREE.PointLight(0xffe0b0, 0, 16, 1.4),
      new THREE.PointLight(0xff3a8c, 0, 11, 1.6),
    ]
    const lp = [[0, 3.4, -3], [-4.5, 3.4, 3], [4.5, 3.4, 3], [0, 3.1, -6.5]]
    this.roomLights.forEach((l, i) => {
      l.position.set(...lp[i])
      this.scene.add(l)
    })
    this.roomLightGain = 0
  }

  /** Neon signs need the display font, so they are drawn the first time the room is shown. */
  ensureSigns() {
    if (this.signs) return
    const neon = (text, color, w, h) =>
      canvasTex(w, h, (g) => {
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = `${h * 0.62}px 'Bangers', Impact, sans-serif`
        g.lineJoin = 'round'
        g.shadowColor = color
        g.shadowBlur = 30
        g.strokeStyle = color
        g.lineWidth = 9
        g.strokeText(text, w / 2, h / 2)
        g.shadowBlur = 8
        g.fillStyle = '#fff'
        g.fillText(text, w / 2, h / 2)
      })
    const mk = (tex, w, h) => {
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, fog: false })
      this.roomDisposables.push(tex, m)
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
    }
    const sign = mk(neon('LONGBOX COMICS', '#ff3a8c', 1024, 256), 6.4, 1.6)
    sign.position.set(0, 3.35, ROOM.back + 0.05)
    const pay = mk(neon('CHECKOUT', '#2fd6e6', 512, 160), 1.6, 0.5)
    pay.position.set(4.1, 2.2, 5)
    this.room.add(sign, pay)
    this.signs = [sign, pay]
  }

  get roomActive() {
    return this.mode === 'room' || (this.mode === 'detail' && this.base === 'room')
  }

  // ---- public API --------------------------------------------------------

  setComics(comics) {
    for (const b of this.books.values()) {
      this.bookGroup.remove(b.group)
      b.dispose()
    }
    this.books.clear()
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    for (const comic of comics) {
      const b = new ComicBook(comic, aniso)
      b.group.rotation.order = 'YXZ'
      this.books.set(comic.id, b)
      this.bookGroup.add(b.group)
    }
    this.heroIds = [...comics].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, HERO_SLOTS.length).map((c) => c.id)
    this.layout()
    // intro: books fly in from below/behind
    for (const b of this.books.values()) {
      b.group.position.set(b.tgt.x, b.tgt.y - 3, b.tgt.z - 9)
      b.group.rotation.set(0.4, b.tgt.ry + 1.2, b.tgt.rz)
    }
  }

  setMode(mode, base = 'shelf') {
    if (this.mode === mode && this.base === base) return
    const wasRoom = this.roomActive
    this.mode = mode
    this.base = base
    if (mode === 'shelf') this.lastScroll = NaN
    if (this.roomActive && !wasRoom) this.ensureSigns()
    this.refreshTheme()
    this.layout()
  }

  setOrder(ids) {
    this.order = ids
    this.orderSet = new Set(ids)
    this.scrollTarget = 0
    this.layout()
  }

  setSelected(id) {
    if (this.selectedId !== id) {
      this.books.get(this.selectedId)?.setOpen(0)
      this.spin = 0
    }
    this.selectedId = id
    this.layout()
  }

  /** 0 closed, 1 cover open, 2 first page turned (applies to the selected book). */
  setOpen(level) {
    this.books.get(this.selectedId)?.setOpen(level)
  }

  setPanel(px) {
    this.panelPx = px
    this.layout()
  }

  setBgStyle(name) {
    this.bgName = name
    this.refreshTheme()
  }

  setTheme(name) {
    this.page = name
    this.refreshTheme()
  }

  /** Series slug of the comic being viewed; characters with a theme get their own world. */
  setCharacter(slug) {
    this.character = slug
    this.refreshTheme()
  }

  refreshTheme() {
    const ch = this.mode === 'detail' && this.character ? CHARACTERS[this.character] : null
    const th = ch ?? PAGE_THEMES[this.page] ?? PAGE_THEMES.home
    this.themeTarget = { Top: new THREE.Color(th.top), Bot: new THREE.Color(th.bot), Ink1: new THREE.Color(th.ink1), Ink2: new THREE.Color(th.ink2), Glow: new THREE.Color(th.glow) }
    const u = this.bg.material.uniforms
    u.uStyle.value = { halftone: 0, aurora: 1, city: 2, wolf: 3 }[ch?.style ?? this.bgName] ?? 3
    const styleName = ch?.style ?? this.bgName
    u.uComic.value = ch?.scene ? 0.9 : styleName === 'wolf' ? 1 : styleName === 'halftone' ? 0.25 : 0.7
    const fx = ch?.fx ?? 0
    const scene = ch?.scene ?? 0
    if (fx !== this.fxId || scene !== u.uScene.value) {
      this.fxId = fx
      u.uFx.value = fx
      u.uScene.value = scene
      u.uFxAmt.value = 0 // fades in
    }
  }

  setRtl(rtl) {
    this.rtl = rtl
    this.layout()
  }

  setPaused(paused) {
    if (paused === this.paused) return
    this.paused = paused
    this.canvas.style.visibility = paused ? 'hidden' : ''
    if (paused) this.renderer.setAnimationLoop(null)
    else {
      this.clock.getDelta()
      this.renderer.setAnimationLoop(this.tick)
    }
  }

  /** On-screen movement buttons (touch devices) for the shop room. */
  nudge(forward, side) {
    this.moveWalk(forward, side)
  }

  /** Screen rectangle (CSS px) of a book, for the fly-to-cart animation. */
  project(id) {
    const b = this.books.get(id)
    if (!b) return null
    const r = this.canvas.getBoundingClientRect()
    const p = new THREE.Vector3()
    b.group.getWorldPosition(p)
    const s = b.group.scale.x
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion)
    const toScreen = (v) => {
      const q = v.clone().project(this.camera)
      return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height }
    }
    const c = toScreen(p)
    const e = toScreen(p.clone().addScaledVector(right, 0.5 * s).addScaledVector(up, 0.75 * s))
    const w = Math.abs(e.x - c.x) * 2
    const h = Math.abs(e.y - c.y) * 2
    return { x: c.x - w / 2, y: c.y - h / 2, width: w, height: h }
  }

  coverURL(id) {
    return this.books.get(id)?.coverURL() ?? null
  }

  // ---- layout ------------------------------------------------------------

  halfW(z) {
    return Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * z * this.camera.aspect
  }

  layout() {
    const aspect = this.camera.aspect
    const wide = (this.wide = aspect > 1.15)
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const zForWidth = (hw) => hw / (tanHalf * aspect)

    for (const b of this.books.values()) b.tgt.s = 0.001

    if (this.mode === 'hero') {
      const side = aspect > 1.5
      this.camZTarget = Math.max(9, zForWidth(side ? 5.5 : 2.7))
      const hw = this.halfW(this.camZTarget)
      const k = side ? clamp(aspect / 2, 0.7, 1) : 0.7
      const cx = side ? hw * 0.5 * (this.rtl ? -1 : 1) : 0
      const cy = side ? 0 : -1.55
      const mir = this.rtl && side ? -1 : 1
      this.heroIds.forEach((id, i) => {
        const b = this.books.get(id)
        if (!b) return
        const [x, y, z, rz, ry, s] = HERO_SLOTS[i]
        Object.assign(b.tgt, { x: cx + x * k * mir, y: cy + y * k, z, rx: 0, ry: ry * mir, rz: rz * mir, s: s * k, sx: 0, sz: 0 })
      })
      return
    }

    if (this.roomActive) this.layoutRoom()
    else this.layoutShelf(wide, zForWidth)
    // the detail panel is a side card only where the CSS says so (aspect > 3/2), else a bottom sheet
    if (this.mode === 'detail') this.placeSelected(aspect > 1.5, tanHalf)
  }

  layoutShelf(wide, zForWidth) {
    const rows = 2
    const n = this.order.length
    const cols = Math.max(1, Math.ceil(n / rows))
    const sp = 1.62
    const rowGap = 2.05
    this.camZTarget = Math.max(9, zForWidth(wide ? 5.2 : 2.1))
    const hw = this.halfW(this.camZTarget)
    const total = (cols - 1) * sp
    const overflow = Math.max(0, total - (2 * hw - 2.4))
    this.maxScroll = overflow / 2
    this.scrollTarget = clamp(this.scrollTarget, -this.maxScroll, this.maxScroll)
    const R = 15
    const baseY = wide ? -0.15 : -1.1

    this.order.forEach((id, i) => {
      const b = this.books.get(id)
      if (!b) return
      const col = Math.floor(i / rows)
      const row = i % rows
      const x = col * sp - total / 2 - this.scroll
      const a = x / R
      const y = baseY + (row === 0 ? 1 : -1) * (rowGap / 2)
      Object.assign(b.tgt, { x: R * Math.sin(a), y, z: R * (1 - Math.cos(a)) - 0.4, rx: 0, ry: -a, rz: 0, s: 1, sx: 0, sz: 0 })
    })
    if (this.mode === 'detail') {
      for (const b of this.books.values()) {
        if (b.tgt.s > 0.01) {
          b.tgt.z -= 5.5
          b.tgt.s = 0.85
        }
      }
    }
  }

  layoutRoom() {
    this.camZTarget = 9
    const ids = this.order.filter((id) => this.books.has(id))
    const n = ids.length
    // split across left / back / right walls
    const counts = [Math.floor(n / 3), Math.floor(n / 3), Math.floor(n / 3)]
    for (let i = 0; i < n % 3; i++) counts[[1, 0, 2][i]]++
    const sp = 1.6
    const tierY = [1.0, 2.5]
    const S = 0.85
    const lean = -0.07
    let cursor = 0
    const planks = []
    const walls = [
      { c: counts[0], ry: Math.PI / 2, pos: (k, cols) => [-ROOM.halfW + 0.36, -1.2 + ((cols - 1) / 2 - k) * sp], span: 'z' },
      { c: counts[1], ry: 0, pos: (k, cols) => [(k - (cols - 1) / 2) * sp, ROOM.back + 0.36], span: 'x' },
      { c: counts[2], ry: -Math.PI / 2, pos: (k, cols) => [ROOM.halfW - 0.36, -1.2 + (k - (cols - 1) / 2) * sp], span: 'z' },
    ]
    for (const w of walls) {
      if (!w.c) continue
      const cols = Math.ceil(w.c / 2)
      for (let k = 0; k < w.c; k++) {
        const b = this.books.get(ids[cursor++])
        const col = Math.floor(k / 2)
        const tier = k % 2
        const [x, z] = w.pos(col, cols)
        Object.assign(b.tgt, { x, y: tierY[tier], z, rx: lean, ry: w.ry, rz: 0, s: S, sx: 0, sz: 0 })
      }
      const len = cols * sp + 0.5
      for (const ty of tierY) planks.push({ w, len, y: ty - 0.75 * S - 0.04, cols })
    }
    this.rebuildPlanks(planks)
  }

  rebuildPlanks(planks) {
    for (const c of [...this.planks.children]) {
      this.planks.remove(c)
      c.geometry.dispose()
    }
    for (const { w, len, y, cols } of planks) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.span === 'x' ? len : 0.55, 0.07, w.span === 'z' ? len : 0.55), this.plankMat)
      const [x, z] = w.pos((cols - 1) / 2, cols)
      mesh.position.set(w.span === 'x' ? x : x + (w.ry > 0 ? -0.09 : 0.09), y, w.span === 'z' ? z : z + 0.09)
      this.planks.add(mesh)
    }
  }

  placeSelected(wide, tanHalf) {
    const sel = this.books.get(this.selectedId)
    if (!sel) return
    const mir = this.rtl ? -1 : 1
    if (this.base === 'room') {
      // float the book in front of the (frozen) camera, shifted away from the panel
      const { x: cx, z: cz, yaw } = this.walkT
      const dist = 3.1
      const f = [-Math.sin(yaw), -Math.cos(yaw)]
      const r = [Math.cos(yaw), -Math.sin(yaw)]
      const hwDist = tanHalf * dist * this.camera.aspect
      const shift = wide ? hwDist * (this.panelPx / this.host.clientWidth) * mir : 0
      const s = wide ? clamp(this.host.clientHeight / 560, 1.0, 1.6) : 1.1
      const lift = wide ? 0 : tanHalf * dist * 0.45
      Object.assign(sel.tgt, {
        x: cx + f[0] * dist - r[0] * shift, y: ROOM.eye + lift, z: cz + f[1] * dist - r[1] * shift,
        rx: 0, ry: yaw, rz: 0, s, sx: r[0], sz: r[1],
      })
      return
    }
    const hwD = this.halfW(this.camZTarget)
    let x = 0
    let y = 0.1
    let s = 2.3
    if (wide) {
      const free = Math.max(0, this.host.clientWidth - this.panelPx)
      x = (free / this.host.clientWidth - 1) * hwD * mir
      s = clamp(this.host.clientHeight / 380, 1.5, 2.5)
    } else {
      // bottom sheet covers roughly the lower 50% of the screen
      const H = this.host.clientHeight
      const tanH = tanHalf * this.camZTarget
      const freeBottom = H * 0.5
      const centerPx = (76 + freeBottom) / 2
      y = (1 - (2 * centerPx) / H) * tanH
      s = clamp((((freeBottom - 140) / H) * 2 * tanH) / BOOK.h, 1.0, 2)
    }
    Object.assign(sel.tgt, { x, y, z: 1.2, rx: 0, ry: 0, rz: 0, s, sx: 1, sz: 0 })
  }

  // ---- interaction -------------------------------------------------------

  moveWalk(forward, side) {
    const w = this.walkT
    w.x = clamp(w.x + -Math.sin(w.yaw) * forward + Math.cos(w.yaw) * side, -WALK_LIMIT.x, WALK_LIMIT.x)
    w.z = clamp(w.z + -Math.cos(w.yaw) * forward - Math.sin(w.yaw) * side, WALK_LIMIT.zMin, WALK_LIMIT.zMax)
  }

  bind() {
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.host)

    this.onMove = (e) => {
      this.setPointer(e)
      this.ptrActive = e.target === this.canvas || Boolean(this.drag)
      if (this.drag) {
        const dx = e.clientX - this.drag.x
        const dy = e.clientY - this.drag.y
        this.drag.total += Math.abs(dx) + Math.abs(dy)
        this.drag.x = e.clientX
        this.drag.y = e.clientY
        if (this.drag.total > 6) this.drag.moved = true
        if (this.drag.moved) {
          if (this.mode === 'shelf') {
            const unit = (2 * this.halfW(this.camZ)) / this.host.clientWidth
            this.scrollTarget = clamp(this.scrollTarget - dx * unit, -this.maxScroll, this.maxScroll)
          } else if (this.mode === 'detail') {
            this.spin += dx * 0.007
          } else if (this.mode === 'room') {
            this.walkT.yaw = clamp(this.walkT.yaw + dx * 0.004, -1.9, 1.9)
            this.walkT.pitch = clamp(this.walkT.pitch + dy * 0.003, -0.4, 0.4)
          }
        }
      }
      this.handlers.onPointer?.(e.clientX, e.clientY)
    }
    this.onDown = (e) => {
      if (e.target !== this.canvas) return
      this.setPointer(e)
      this.ptrActive = true
      this.pick()
      this.drag = { x: e.clientX, y: e.clientY, total: 0, moved: false }
      this.canvas.setPointerCapture?.(e.pointerId)
    }
    this.onUp = (e) => {
      const d = this.drag
      this.drag = null
      if (!d) return
      this.canvas.releasePointerCapture?.(e.pointerId)
      if (d.moved) return
      this.setPointer(e)
      this.pick()
      if (this.hoverCounter && this.mode === 'room') {
        this.handlers.onCounter?.()
      } else if (this.hovered) {
        if (e.shiftKey && this.mode !== 'detail') this.handlers.onQuickAdd?.(this.hovered.id)
        else if (this.mode !== 'detail' || this.hovered.id !== this.selectedId) this.handlers.onSelect?.(this.hovered.id)
      } else if (this.mode === 'detail') {
        this.handlers.onBackground?.()
      }
    }
    this.onLeave = () => {
      this.ptrActive = false
    }
    this.onWheel = (e) => {
      if (this.mode === 'shelf') {
        this.scrollTarget = clamp(this.scrollTarget + (e.deltaY + e.deltaX) * 0.012, -this.maxScroll, this.maxScroll)
      } else if (this.mode === 'room') {
        this.moveWalk(-e.deltaY * 0.004, 0)
      }
    }
    const typing = (e) => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
    this.onKey = (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (this.mode === 'shelf') {
        if (k === 'arrowright') this.scrollTarget = clamp(this.scrollTarget + 1.6, -this.maxScroll, this.maxScroll)
        if (k === 'arrowleft') this.scrollTarget = clamp(this.scrollTarget - 1.6, -this.maxScroll, this.maxScroll)
      }
      if (this.mode === 'room' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k)
        e.preventDefault()
      }
      if (k === 'a' && this.mode !== 'room' && this.mode !== 'detail' && this.hovered) this.handlers.onQuickAdd?.(this.hovered.id)
    }
    this.onKeyUp = (e) => this.keys.delete(e.key.toLowerCase())
    this.onBlur = () => this.keys.clear()
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.canvas.addEventListener('pointerdown', this.onDown)
    this.canvas.addEventListener('pointerleave', this.onLeave)
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true })
  }

  setPointer(e) {
    const r = this.canvas.getBoundingClientRect()
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))
  }

  interactive(b) {
    if (b.group.scale.x < 0.2) return false
    if (this.mode === 'detail') return b.id === this.selectedId
    if (this.mode === 'hero') return this.heroIds.includes(b.id)
    return this.orderSet.has(b.id)
  }

  pick() {
    this.ray.setFromCamera(this.ptr, this.camera)
    const meshes = []
    for (const b of this.books.values()) if (this.interactive(b)) meshes.push(...b.meshes)
    if (this.mode === 'room') meshes.push(...this.counterMeshes)
    const hit = this.ray.intersectObjects(meshes, false)[0]
    const prev = this.hovered
    this.hoverCounter = Boolean(hit?.object.userData.counter)
    this.hovered = hit && !this.hoverCounter ? hit.object.userData.book : null
    if (this.hovered) {
      const p = this.hovered.holder.worldToLocal(hit.point.clone())
      this.hovered.tilt.x = clamp(p.y / (BOOK.h / 2), -1, 1) * 0.2
      this.hovered.tilt.y = -clamp(p.x / (BOOK.w / 2), -1, 1) * 0.28
    }
    if (prev !== this.hovered) this.handlers.onHover?.(this.hovered?.comic ?? null)
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const dpr = this.renderer.getPixelRatio()
    this.bg.material.uniforms.uRes.value.set(w * dpr, h * dpr)
    this.layout()
  }

  // ---- frame loop --------------------------------------------------------

  tick = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.elapsedTime
    const calm = this.reduced
    const inRoom = this.roomActive

    this.sp.set(damp(this.sp.x, this.ptr.x, 4, dt), damp(this.sp.y, this.ptr.y, 4, dt))

    if (this.mode === 'shelf') {
      this.scroll = damp(this.scroll, this.scrollTarget, calm ? 20 : 7, dt)
      if (Math.abs(this.scroll - this.lastScroll) > 1e-4 || Number.isNaN(this.lastScroll)) {
        this.lastScroll = this.scroll
        this.layout()
      }
    }
    this.spinCur = damp(this.spinCur, this.spin, 8, dt)

    // walking
    if (this.mode === 'room' && this.keys.size) {
      const k = this.keys
      const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const s = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      if (f || s) this.moveWalk(f * dt * 3.4, s * dt * 3.4)
    }
    const wk = calm ? 30 : 7
    for (const key of ['x', 'z', 'yaw', 'pitch']) this.walk[key] = damp(this.walk[key], this.walkT[key], wk, dt)

    if (this.ptrActive && !this.drag?.moved) this.pick()
    else if (!this.ptrActive && (this.hovered || this.hoverCounter) && !this.drag) {
      this.hovered = null
      this.hoverCounter = false
      this.handlers.onHover?.(null)
    }

    // books
    for (const b of this.books.values()) {
      const T = b.tgt
      const g = b.group
      const isSel = this.mode === 'detail' && b.id === this.selectedId
      b.update(dt, t, calm)
      const closed = 1 - clamp(b.openCur, 0, 1)
      let ty = T.y
      let rz = T.rz
      let ry = T.ry
      if (!calm && this.mode === 'hero') {
        ty += Math.sin(t * 0.8 + b.phase) * 0.1
        rz += Math.sin(t * 0.5 + b.phase) * 0.03
        ry += Math.sin(t * 0.4 + b.phase) * 0.12
      }
      let tx = T.x
      let tz = T.z
      if (isSel) {
        ry += (calm ? 0 : Math.sin(t * 0.6) * 0.18 * closed) + this.spinCur
        ty += calm ? 0 : Math.sin(t * 1.1) * 0.05
        const shift = 0.5 * T.s * clamp(b.openCur, 0, 1)
        tx += T.sx * shift
        tz += T.sz * shift
      }
      b.hover = damp(b.hover, b === this.hovered && !isSel ? 1 : 0, 10, dt)
      const k = calm ? 20 : 6
      g.position.x = damp(g.position.x, tx, k, dt)
      g.position.y = damp(g.position.y, ty, k, dt)
      g.position.z = damp(g.position.z, tz, k, dt)
      g.rotation.x = damp(g.rotation.x, T.rx, k, dt)
      g.rotation.y = damp(g.rotation.y, ry, k, dt)
      g.rotation.z = damp(g.rotation.z, rz, k, dt)
      g.scale.setScalar(damp(g.scale.x, T.s * (1 + b.hover * 0.07), k, dt))
      b.tiltCur.x = damp(b.tiltCur.x, b.tilt.x * b.hover, 10, dt)
      b.tiltCur.y = damp(b.tiltCur.y, b.tilt.y * b.hover, 10, dt)
      b.holder.rotation.set(b.tiltCur.x, b.tiltCur.y, 0)
      b.holder.position.z = b.hover * 0.45
      g.visible = g.scale.x > 0.02
    }

    // camera + room visibility
    this.room.visible = inRoom
    this.bg.visible = !inRoom
    this.confetti.visible = !inRoom
    this.roomLightGain = damp(this.roomLightGain, inRoom ? 1 : 0, 5, dt)
    const lightPeak = [16, 16, 16, 9]
    this.roomLights.forEach((l, i) => (l.intensity = lightPeak[i] * this.roomLightGain))

    if (inRoom) {
      this.camera.position.set(this.walk.x, ROOM.eye, this.walk.z)
      this.camera.rotation.set(this.walk.pitch, this.walk.yaw, 0)
    } else {
      this.camZ = damp(this.camZ, this.camZTarget, 3.5, dt)
      const par = this.mode === 'detail' ? 0.5 : 1
      this.camera.position.set(this.sp.x * 0.55 * par, this.sp.y * 0.3 * par, this.camZ)
      this.camera.lookAt(0, 0, 0)
    }

    // background + confetti
    const u = this.bg.material.uniforms
    u.uTime.value = calm ? 0 : t
    u.uPtr.value.set(this.sp.x * 0.5 + 0.5, this.sp.y * 0.5 + 0.5)
    u.uFxAmt.value = damp(u.uFxAmt.value, 1, 2.2, dt)
    const k3 = 1 - Math.exp(-2.5 * dt)
    for (const key of ['Top', 'Bot', 'Ink1', 'Ink2', 'Glow']) u['u' + key].value.lerp(this.themeTarget[key], k3)
    if (!calm && !inRoom) {
      const p = this.confetti.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + dt * (0.15 + (i % 5) * 0.05)
        if (y > 6.5) y = -6.5
        p.setY(i, y)
        p.setX(i, p.getX(i) + Math.sin(t * 0.4 + i) * dt * 0.08)
      }
      p.needsUpdate = true
    }

    const cur = this.hovered || this.hoverCounter ? 'pointer' : this.drag?.moved ? 'grabbing' : this.mode === 'hero' ? 'default' : 'grab'
    if (this.canvas.style.cursor !== cur) this.canvas.style.cursor = cur

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.ro.disconnect()
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.canvas.removeEventListener('pointerdown', this.onDown)
    this.canvas.removeEventListener('pointerleave', this.onLeave)
    this.canvas.removeEventListener('wheel', this.onWheel)
    for (const b of this.books.values()) b.dispose()
    this.books.clear()
    this.room.traverse((o) => o.geometry?.dispose())
    this.roomDisposables.forEach((d) => d.dispose())
    this.confetti.geometry.dispose()
    this.confetti.material.dispose()
    this.confettiTex.dispose()
    this.bg.geometry.dispose()
    this.bg.material.dispose()
    this.envTex.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.canvas.remove()
  }
}
