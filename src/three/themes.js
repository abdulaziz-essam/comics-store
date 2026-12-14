// Background themes. `fx` picks a shader overlay: 0 none, 1 bat-signal, 2 spiderweb, 3 lightning,
// 4 tech grid, 5 sunburst. `style` forces a background style (city | aurora | halftone) for characters.

export const PAGE_THEMES = {
  home: { top: '#2a0a2e', bot: '#5b0f2a', ink1: '#ff4d3d', ink2: '#ffc83d', glow: '#ff7a3d' },
  shop: { top: '#070a2e', bot: '#0b2a5c', ink1: '#19d3f0', ink2: '#ffd86b', glow: '#ff7a59' },
  collection: { top: '#1c0b3a', bot: '#4a0f46', ink1: '#ffc83d', ink2: '#ff3d8b', glow: '#b04bff' },
  rewards: { top: '#140b3a', bot: '#3d1a5c', ink1: '#ffd23f', ink2: '#19d3f0', glow: '#ff7a3d' },
  admin: { top: '#0d0a1a', bot: '#161030', ink1: '#5b4b9a', ink2: '#2f6f8f', glow: '#222050' },
}

// keyed by series slug (the comic title, lower-cased)
export const CHARACTERS = {
  batman: { scene: 1, style: 'city', fx: 1, top: '#04050a', bot: '#1b2233', ink1: '#8aa0b8', ink2: '#ffd83a', glow: '#3d5a73', accent: '#ffd83a' },
  'spider-man': { scene: 2, style: 'city', fx: 2, top: '#2a0510', bot: '#0d1f6b', ink1: '#ff2d3d', ink2: '#4aa3ff', glow: '#d4203a', accent: '#e62429' },
  'miles-morales': { scene: 9, style: 'city', fx: 2, top: '#0a0a0f', bot: '#3a0a24', ink1: '#ff2d8b', ink2: '#9a7cff', glow: '#a01028', accent: '#e62429' },
  nightwing: { scene: 7, style: 'city', fx: 0, top: '#050a24', bot: '#0a2a66', ink1: '#2a9dff', ink2: '#9fdcff', glow: '#1a60d0', accent: '#2a9dff' },
  'black-adam': { scene: 4, style: 'aurora', fx: 3, top: '#0a0603', bot: '#3a1f06', ink1: '#d9941a', ink2: '#ffe58a', glow: '#d98a14', accent: '#ffc83d' },
  thor: { scene: 3, style: 'aurora', fx: 3, top: '#050a1c', bot: '#10204a', ink1: '#3b7fd8', ink2: '#e8f4ff', glow: '#3b6fd0', accent: '#5aa7ff' },
  'iron-man': { scene: 5, style: 'aurora', fx: 4, top: '#1a0508', bot: '#4a0d10', ink1: '#d62a20', ink2: '#ffd05a', glow: '#ff7a30', accent: '#ff3b30' },
  'captain-marvel': { scene: 6, style: 'aurora', fx: 5, top: '#07042a', bot: '#2a0a4a', ink1: '#ffcf3a', ink2: '#4aa3ff', glow: '#ff4a8a', accent: '#ffcf3a' },
  watchmen: { scene: 8, style: 'halftone', fx: 0, top: '#171200', bot: '#050400', ink1: '#ffd800', ink2: '#0a0a0a', glow: '#ffd800', accent: '#ffd800' },
}
