// Tiny synthesized sound effects (no audio files). Off by default; the toggle lives in settings.
let ctx = null
let enabled = localStorage.getItem('longbox-sound') === '1'

export const isSoundOn = () => enabled
export function setSound(on) {
  enabled = on
  localStorage.setItem('longbox-sound', on ? '1' : '0')
  if (on) audio()?.resume?.()
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  return ctx
}

function tone(freq, dur, { type = 'sine', vol = 0.08, at = 0, to } = {}) {
  const a = audio()
  if (!a) return
  const t0 = a.currentTime + at
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t0)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(a.destination)
  o.start(t0)
  o.stop(t0 + dur + 0.02)
}

function noise(dur, { vol = 0.12, freq = 2200, q = 0.8 } = {}) {
  const a = audio()
  if (!a) return
  const len = Math.floor(a.sampleRate * dur)
  const buf = a.createBuffer(1, len, a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = a.createBufferSource()
  src.buffer = buf
  const f = a.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  const g = a.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(a.destination)
  src.start()
}

const fx = {
  hover: () => tone(900, 0.04, { type: 'triangle', vol: 0.025 }),
  open: () => tone(300, 0.12, { type: 'triangle', vol: 0.06, to: 520 }),
  flip: () => noise(0.16, { freq: 2600, vol: 0.14 }),
  add: () => {
    tone(660, 0.09, { type: 'square', vol: 0.04 })
    tone(990, 0.12, { type: 'square', vol: 0.04, at: 0.08 })
  },
  cash: () => {
    noise(0.05, { freq: 5000, vol: 0.1 })
    tone(1318, 0.5, { vol: 0.07, at: 0.06 })
    tone(1760, 0.6, { vol: 0.06, at: 0.14 })
  },
  error: () => tone(160, 0.25, { type: 'sawtooth', vol: 0.05 }),
}

export const sfx = (name) => {
  if (enabled) fx[name]?.()
}
