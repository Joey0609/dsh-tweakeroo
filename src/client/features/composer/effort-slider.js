// Reasoning Effort Slider engine adopting dsh-codex-effort-slider (MIT) visual & starfield design:
// - 28px rounded capsule track with 28px circular white knob and clip-path visual reveal
// - 22 golden-ratio low-discrepancy stars + 8 parallax far-field stars continuously sweeping right-to-left
// - Web Animations playbackRate speed scaling (faster on High/Max without phase jumps)
// - Nebula energy gradient, shimmering light sweep, 4-point starlight glint, shooting meteor, and Max-tier burst
// - Default OFF (`enabled: false`): zero slot swap, zero listeners, zero CSS injected.

import { isReactComponent, isTweakerooPanelEvent, serviceOf } from '../../core/services.js'

export const TWEAKEROO_EFFORT_SLIDER_KEY = 'dsh-tweakeroo:effort-slider'

export const DEFAULT_EFFORT_SLIDER_SETTINGS = Object.freeze({
  enabled: false,
  style: 'codex',      // kept for backward compatibility
  knobShape: 'pill',
  accent: 'violet',    // 'violet' (default nebula) | 'cyan' | 'pink' | 'amber'
  starfield: true,
})

const STYLE_ATTR = 'data-dsh-tweakeroo-effort-style'
const TRACK_ATTR = 'data-dsh-tweakeroo-effort-track'
const PERSISTENT_TRIGGER_ATTR = 'data-tweakeroo-persistent-trigger'
const PERSISTENT_VALUE_ATTR = 'data-tweakeroo-persistent-val'
const WIDGET_CLASS = 'dsh-tweakeroo-effort-widget'

const INFINITY_PATH_D = 'M17.5 8C22.8 8 22.8 16 17.5 16C13.5 16 10.5 8 6.5 8C1.2 8 1.2 16 6.5 16C10.5 16 13.5 8 17.5 8Z'
const INFINITY_MASK_URL = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='${INFINITY_PATH_D}' fill='none' stroke='%23000' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`

const TRACK_HEIGHT = 28
const KNOB_SIZE = TRACK_HEIGHT
const KNOB_RADIUS = KNOB_SIZE / 2
const GOLDEN_RATIO = 0.6180339887498949
const STAR_DURATION_FIXED = 2.0
const STAR_DURATION_SPREAD = 0.08
const STAR_MIN_BRIGHTNESS = 0.5
const ENERGY_START = 1 / 3
const ENERGY_END = 2 / 3

const ACCENT_PALETTES = Object.freeze({
  violet: {
    start: [77, 147, 248],   // #4d93f8
    mid: [147, 51, 234],     // #9333ea
    end: [76, 29, 149],      // #4c1d95
    low: '#4f46e5',
    midHex: '#7c3aed',
    high: '#a855f7',
    glowRgb: '168, 85, 247',
    energyGrad: 'linear-gradient(90deg, #3b1178 0%, #6d28d9 30%, #9333ea 62%, #c084fc 100%)',
  },
  cyan: {
    start: [20, 184, 166],   // #14b8a6
    mid: [14, 165, 233],     // #0ea5e9
    end: [59, 130, 246],     // #3b82f6
    low: '#14b8a6',
    midHex: '#0ea5e9',
    high: '#3b82f6',
    glowRgb: '14, 165, 233',
    energyGrad: 'linear-gradient(90deg, #0d9488 0%, #06b6d4 45%, #3b82f6 100%)',
  },
  pink: {
    start: [251, 146, 60],   // #fb923c
    mid: [244, 63, 94],      // #f43f5e
    end: [192, 38, 211],     // #c026d3
    low: '#f97316',
    midHex: '#ec4899',
    high: '#c026d3',
    glowRgb: '236, 72, 153',
    energyGrad: 'linear-gradient(90deg, #fb923c 0%, #f43f5e 48%, #c026d3 100%)',
  },
  amber: {
    start: [245, 158, 11],   // #f59e0b
    mid: [251, 113, 133],    // #fb7185
    end: [168, 85, 247],     // #a855f7
    low: '#f59e0b',
    midHex: '#fb7185',
    high: '#a855f7',
    glowRgb: '245, 158, 11',
    energyGrad: 'linear-gradient(90deg, #f59e0b 0%, #fb7185 52%, #a855f7 100%)',
  },
})

const VALID_STYLES = new Set(['codex', 'mosaic', 'neon', 'aurora'])
export const EFFORT_KNOB_SHAPES = Object.freeze(['pill', 'circle', 'diamond'])
const VALID_ACCENTS = new Set(['violet', 'cyan', 'pink', 'amber'])

export function parseEffortSliderSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
    return {
      enabled: p.enabled === true,
      style: VALID_STYLES.has(p.style) ? p.style : DEFAULT_EFFORT_SLIDER_SETTINGS.style,
      knobShape: EFFORT_KNOB_SHAPES.includes(p.knobShape) ? p.knobShape : DEFAULT_EFFORT_SLIDER_SETTINGS.knobShape,
      accent: VALID_ACCENTS.has(p.accent) ? p.accent : DEFAULT_EFFORT_SLIDER_SETTINGS.accent,
      starfield: typeof p.starfield === 'boolean' ? p.starfield : DEFAULT_EFFORT_SLIDER_SETTINGS.starfield,
    }
  } catch {
    return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
  }
}

export function createEffortSliderStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
    try {
      return parseEffortSliderSettings(storage.getItem(TWEAKEROO_EFFORT_SLIDER_KEY))
    } catch {
      return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
    }
  })()
  const listeners = new Set()

  function emit() {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function update(patch) {
    if (!patch || typeof patch !== 'object') return
    const next = parseEffortSliderSettings(JSON.stringify({ ...current, ...patch }))
    const changed = Object.keys(DEFAULT_EFFORT_SLIDER_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_EFFORT_SLIDER_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_EFFORT_SLIDER_KEY) return
    const next = parseEffortSliderSettings(event.newValue)
    const changed = Object.keys(DEFAULT_EFFORT_SLIDER_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
    current = next
    emit()
  }
  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => current,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    update,
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

export function isOffEffort(effort) {
  const s = String(effort ?? '').trim().toLowerCase()
  return s === 'off' || s === 'none' || s === 'disabled' || s === '关闭' || s === '无'
}

export function isPersistentEffort(effort) {
  return String(effort ?? '').trim().toLowerCase() === 'persistent'
}

/**
 * Separate a model's `persistent` effort tier (if advertised) from its regular
 * linear reasoning slider tiers so it can render as a Codex-style ∞ toggle.
 */
export function splitPersistentEffort(efforts, effortLabels = null) {
  const list = Array.isArray(efforts) ? efforts : []
  let persistentEffort = null
  const sliderEfforts = []
  for (const item of list) {
    if (persistentEffort === null && isPersistentEffort(item)) {
      persistentEffort = item
    } else if (!isPersistentEffort(item)) {
      sliderEfforts.push(item)
    }
  }
  const persistentLabel = persistentEffort
    ? (effortLabels?.[persistentEffort] || 'Persistent')
    : ''
  return { sliderEfforts, persistentEffort, persistentLabel }
}

/**
 * Resolve the target reasoning effort when clicking the Codex-style ∞ button.
 * Enables `persistent` when inactive; restores the remembered prior effort
 * (falling back to the model default or last regular tier) when active.
 */
export function resolvePersistentToggleTarget({
  currentEffort,
  sliderEfforts,
  persistentEffort,
  previousEffort,
  defaultEffort,
} = {}) {
  if (!persistentEffort) return null
  if (!isPersistentEffort(currentEffort)) return persistentEffort
  const regular = Array.isArray(sliderEfforts) ? sliderEfforts.filter((e) => !isPersistentEffort(e)) : []
  if (regular.length === 0) return null
  const findCanonical = (candidate) => {
    if (!candidate || isPersistentEffort(candidate)) return null
    const target = String(candidate).trim().toLowerCase()
    return regular.find((item) => String(item).trim().toLowerCase() === target) ?? null
  }
  return findCanonical(previousEffort) ?? findCanonical(defaultEffort) ?? regular[regular.length - 1]
}

export function resolveEffortColor(effort, progress, accent = 'violet') {
  if (isOffEffort(effort)) return null
  const pal = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.violet
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0.5))
  if (t < 0.34) return pal.low
  if (t < 0.67) return pal.midHex
  return pal.high
}

export function resolveEffortIndex(efforts, currentEffort) {
  if (!Array.isArray(efforts) || efforts.length === 0) return -1
  const target = String(currentEffort ?? '').trim().toLowerCase()
  const idx = efforts.findIndex((e) => String(e ?? '').trim().toLowerCase() === target)
  return idx >= 0 ? idx : 0
}

export function effortIndexFromRatio(efforts, ratio) {
  if (!Array.isArray(efforts) || efforts.length <= 1) return 0
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0))
  return Math.round(clamped * (efforts.length - 1))
}

function clamp01(v) {
  return !(v > 0) ? 0 : (v > 1 ? 1 : v)
}

function progressForIndex(index, total, effort) {
  if (isOffEffort(effort)) return 0
  if (total <= 1) return 1
  return clamp01(index / (total - 1))
}

function starHash01(index, salt) {
  const value = ((index + 1) * salt * 2654435761) % 4294967296
  return ((value >>> 8) % 1000) / 1000
}

function starBrightnessFor(index) {
  return STAR_MIN_BRIGHTNESS + (1 - STAR_MIN_BRIGHTNESS) * starHash01(index, 61)
}

function starDurationFor(index) {
  const spread = 1 - STAR_DURATION_SPREAD + 2 * STAR_DURATION_SPREAD * starHash01(index, 29)
  return STAR_DURATION_FIXED * spread
}

// 22 deterministic golden-ratio stars decoupled in height & phase (from dsh-codex-effort-slider)
const PARTICLES = (() => {
  const count = 22
  const out = []
  for (let i = 0; i < count; i++) {
    out.push({ y: 0, phase: ((i + 1) * GOLDEN_RATIO) % 1 })
  }
  const byPhase = out.map((_, i) => i).sort((a, b) => out[a].phase - out[b].phase)
  let slots = null
  for (let salt = 71; salt < 4000 && slots === null; salt++) {
    const cand = out.map((_, i) => i).sort((a, b) => {
      const ha = starHash01(a, salt)
      const hb = starHash01(b, salt)
      return ha === hb ? a - b : ha - hb
    })
    let ok = true
    for (let k = 1; k < count && ok; k++) {
      if (Math.abs(cand[k] - cand[k - 1]) < 3) ok = false
    }
    if (ok) slots = cand
  }
  if (!slots) slots = out.map((_, i) => (i * 5) % count)
  for (let rank = 0; rank < count; rank++) {
    out[byPhase[rank]].y = 8 + (slots[rank] / (count - 1)) * 84
  }
  return out
})()

function starDelayFor(index, duration) {
  const p = PARTICLES[index]
  const phase = p ? p.phase : (((index + 1) * GOLDEN_RATIO) % 1)
  const jitter = starHash01(index, 53) * 0.03
  return -((phase + jitter) % 1) * duration
}

function mixRgb(from, to, t) {
  const k = clamp01(t)
  return [
    Math.round(from[0] + (to[0] - from[0]) * k),
    Math.round(from[1] + (to[1] - from[1]) * k),
    Math.round(from[2] + (to[2] - from[2]) * k),
  ]
}

function rgbStr(c) {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

function fillBackgroundFor(pct, pal) {
  const t = clamp01(pct)
  let endRgb
  if (t <= ENERGY_START) endRgb = pal.start
  else if (t <= ENERGY_END) endRgb = mixRgb(pal.start, pal.mid, (t - ENERGY_START) / (ENERGY_END - ENERGY_START))
  else endRgb = mixRgb(pal.mid, pal.end, (t - ENERGY_END) / (1 - ENERGY_END))
  return `linear-gradient(90deg, ${rgbStr(pal.start)}, ${rgbStr(endRgb)})`
}

function energyFor(pct) {
  return clamp01((clamp01(pct) - ENERGY_START) / (1 - ENERGY_START))
}

function speedFor(pct) {
  return Math.min(2, Math.max(0.55, 3 * clamp01(pct) - 1))
}

function knobOffsetOf(pct) {
  const t = Math.round(clamp01(pct) * 10000) / 10000
  return `calc(${KNOB_RADIUS}px + ${t} * (100% - ${KNOB_RADIUS * 2}px))`
}

function ensureEffortStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.head.querySelector(`style[${STYLE_ATTR}]`)) return
  const style = document.createElement('style')
  style.setAttribute(STYLE_ATTR, '1')
  style.textContent = effortSliderCss()
  document.head.appendChild(style)
}

export function effortSliderCss() {
  const fillRadius = `border-radius:${KNOB_RADIUS}px 0 0 ${KNOB_RADIUS}px`
  return [
    `.${WIDGET_CLASS}{box-sizing:border-box;width:100%;padding:2px 10px 8px 10px;user-select:none;-webkit-user-select:none;touch-action:none}`,
    `.tces-row{display:flex;align-items:center;gap:6px;width:100%}`,
    `.tces-track{position:relative;flex:1;min-width:0;box-sizing:border-box;height:${TRACK_HEIGHT}px;border-radius:999px;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));cursor:pointer;touch-action:none;user-select:none;transition:box-shadow 200ms ease,opacity 180ms ease}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-track{opacity:.42}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-track:hover{opacity:.86}`,
    `.tces-persistent-btn{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:${TRACK_HEIGHT}px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));color:var(--dsw-alias-label-secondary,rgba(156,164,180,.92));cursor:pointer;overflow:hidden;transition:background-color 180ms ease,color 180ms ease,box-shadow 200ms ease,transform 140ms ease}`,
    `.tces-persistent-btn[hidden]{display:none}`,
    `.tces-persistent-btn:hover{color:var(--dsw-alias-label-primary,#fff);background:color-mix(in srgb,var(--dsw-alias-border-l1,rgba(32,34,44,.86)) 78%,rgba(var(--tces-glow,168,85,247),.32))}`,
    `.tces-persistent-btn:active{transform:scale(.95)}`,
    `.tces-persistent-btn:focus-visible{outline:2px solid rgba(var(--tces-glow,168,85,247),.85);outline-offset:1px}`,
    `.tces-persistent-btn svg{position:relative;z-index:1;width:18px;height:18px;display:block;pointer-events:none}`,
    `.tces-persistent-sweep{position:absolute;inset:0;opacity:0;background:linear-gradient(105deg,transparent 20%,rgba(255,255,255,.34) 50%,transparent 80%);transform:translateX(100%);animation:tces-sweep 2.4s linear infinite;pointer-events:none;transition:opacity 180ms ease}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-persistent-btn{color:#fff;background-image:var(--tces-energy-grad,linear-gradient(90deg,#3b1178 0%,#6d28d9 30%,#9333ea 62%,#c084fc 100%));box-shadow:0 0 12px rgba(var(--tces-glow,168,85,247),.58)}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"] .tces-persistent-btn svg{filter:drop-shadow(0 0 4px rgba(255,255,255,.55))}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"]:not([data-stars-off="1"]) .tces-persistent-sweep{opacity:1}`,
    `.${WIDGET_CLASS}[data-stars-off="1"] .tces-persistent-sweep{animation-play-state:paused;opacity:0}`,
    `[${PERSISTENT_VALUE_ATTR}="1"]::before{content:'∞ ';font-weight:700}`,
    `[${PERSISTENT_TRIGGER_ATTR}="1"]{display:inline-flex;align-items:center;justify-content:center;font-size:0 !important;line-height:1;color:var(--tces-persistent-color,#a855f7) !important}`,
    `[${PERSISTENT_TRIGGER_ATTR}="1"]::before{content:'';display:inline-block;width:15px;height:15px;background-color:currentColor;-webkit-mask:${INFINITY_MASK_URL} center/contain no-repeat;mask:${INFINITY_MASK_URL} center/contain no-repeat;filter:drop-shadow(0 0 4px color-mix(in srgb,currentColor 55%,transparent))}`,
    `.${WIDGET_CLASS}[data-energy="1"] .tces-track{box-shadow:0 0 calc(var(--tces-energy,0) * 16px) rgba(var(--tces-glow,168,85,247),.52)}`,
    `.tces-visuals{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--tces-fill-edge,14px)) 0 0);pointer-events:none;border-radius:999px}`,
    `.tces-fill{position:absolute;inset:0;${fillRadius};background-size:var(--tces-fill-edge,14px) 100%;background-repeat:no-repeat}`,
    `.tces-energy{position:absolute;inset:0;${fillRadius};overflow:hidden;opacity:var(--tces-energy,0);transition:opacity .2s ease;background-size:var(--tces-fill-edge,14px) 100%;background-repeat:no-repeat}`,
    `.tces-energy-sweep{position:absolute;inset:0;background:linear-gradient(100deg,transparent 18%,rgba(255,255,255,.30) 50%,transparent 82%);transform:translateX(100%);animation:tces-sweep 2.4s linear infinite}`,
    `.tces-stars{position:absolute;inset:0;${fillRadius};overflow:hidden;transition:opacity .2s ease}`,
    `.tces-star{position:absolute;left:0;right:0;height:3px;margin-top:-1.5px;pointer-events:none;animation-name:tces-star-sweep;animation-timing-function:linear;animation-iteration-count:infinite}`,
    `.tces-star-dot{position:absolute;left:100%;top:0;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:#fff;box-shadow:0 0 4px rgba(255,255,255,.9);opacity:var(--tces-b,1);transform:scale(var(--tces-b,1));transition:opacity .14s linear}`,
    `.tces-far-field{position:absolute;inset:0;opacity:calc(.18 + .42 * var(--tces-energy,0));pointer-events:none}`,
    `.tces-far-star{position:absolute;left:0;right:0;height:2px;pointer-events:none;animation-name:tces-star-sweep;animation-timing-function:linear;animation-iteration-count:infinite}`,
    `.tces-far-star::after{content:'';position:absolute;left:100%;width:2px;height:2px;border-radius:50%;background:#ded9ff;box-shadow:0 0 2px #dad2ff}`,
    `.tces-meteor{position:absolute;left:0;right:0;height:3px;opacity:0;pointer-events:none}`,
    `.tces-meteor::before{content:'';position:absolute;left:100%;width:4px;height:4px;margin:-.5px 0 0 -1px;border-radius:50%;background:#fff8e9;box-shadow:0 0 4px #ffefda}`,
    `.tces-meteor::after{content:'';position:absolute;left:100%;width:clamp(14px,12%,30px);height:3px;border-radius:100% 55% 55% 100%;background:linear-gradient(90deg,#fff9ec 5%,rgba(245,202,255,.68) 28%,transparent)}`,
    `.${WIDGET_CLASS}[data-twinkle="1"] .tces-glint>.tces-star-dot{animation:tces-glint var(--tces-glint-period,2.4s) ease-in-out var(--tces-glint-delay,0s) infinite}`,
    `.${WIDGET_CLASS}[data-twinkle="1"] .tces-glint>.tces-star-dot::after{content:'';position:absolute;left:50%;top:50%;width:7px;height:7px;transform:translate(-50%,-50%);background:#fff8ff;clip-path:polygon(50% 0,57% 42%,100% 50%,57% 58%,50% 100%,43% 58%,0 50%,43% 42%);animation:tces-glint-rays var(--tces-glint-period,2.4s) ease-in-out var(--tces-glint-delay,0s) infinite}`,
    `.${WIDGET_CLASS}[data-stars-off="1"] .tces-star,.${WIDGET_CLASS}[data-stars-off="1"] .tces-far-star,.${WIDGET_CLASS}[data-stars-off="1"] .tces-energy-sweep,.${WIDGET_CLASS}[data-stars-off="1"] .tces-glint>.tces-star-dot,.${WIDGET_CLASS}[data-stars-off="1"] .tces-glint>.tces-star-dot::after{animation-play-state:paused}`,
    `.${WIDGET_CLASS}[data-stars-off="1"] .tces-stars,.${WIDGET_CLASS}[data-stars-off="1"] .tces-energy-sweep{opacity:0}`,
    `.${WIDGET_CLASS}[data-particle-shape="diamond"] .tces-star-dot{border-radius:0;transform:scale(var(--tces-b,1)) rotate(45deg)}`,
    `.${WIDGET_CLASS}[data-particle-shape="spark"] .tces-star-dot{width:6px;height:6px;margin:-1.5px 0 0 -3px;border-radius:0;clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)}`,
    `.tces-tick{position:absolute;top:50%;width:3px;height:3px;margin:-1.5px 0 0 -1.5px;border-radius:50%;background:rgba(128,128,128,.36);pointer-events:none}`,
    `.tces-burst-plane{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none}`,
    `.tces-burst{position:absolute;left:var(--tces-live-knob,14px);margin-left:${-KNOB_RADIUS}px;top:50%}`,
    `.tces-burst i{position:absolute;width:6px;height:6px;margin:-3px;background:radial-gradient(circle,#fffef4 20%,#ffdf99 55%,#ffb961 100%);clip-path:polygon(50% 0,61% 37%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 37%);opacity:0}`,
    `.tces-burst i:nth-child(3){width:8px;height:8px;margin:-4px}`,
    `.tces-knob-motion{position:absolute;inset:0 ${KNOB_RADIUS}px;pointer-events:none;transition:transform 170ms cubic-bezier(0.25,1.15,0.5,1)}`,
    `.tces-knob{position:absolute;top:50%;left:0;width:${KNOB_SIZE}px;height:${KNOB_SIZE}px;margin:${-KNOB_RADIUS}px 0 0 ${-KNOB_RADIUS}px;border-radius:50%;background:#ffffff;box-shadow:0 1px 5px rgba(0,0,0,.34),0 0 0 .5px rgba(0,0,0,.06);pointer-events:none}`,
    `.${WIDGET_CLASS}[data-knob="pill"] .tces-knob{width:${KNOB_SIZE}px;height:${KNOB_SIZE - 2}px;margin:${-(KNOB_RADIUS - 1)}px 0 0 ${-KNOB_RADIUS}px;border-radius:10px}`,
    `.${WIDGET_CLASS}[data-knob="diamond"] .tces-knob{width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:5px;transform:rotate(45deg)}`,
    '@keyframes tces-star-sweep{0%{transform:translate3d(0,0,0);opacity:0}6%{opacity:1}94%{opacity:1}100%{transform:translate3d(-100%,0,0);opacity:0}}',
    '@keyframes tces-sweep{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}',
    '@keyframes tces-glint{0%,68%,100%{scale:1;filter:brightness(.92)}84%{scale:1.45;filter:brightness(1.35) drop-shadow(0 0 2px #fff)}}',
    '@keyframes tces-glint-rays{0%,68%,100%{opacity:0}84%{opacity:.78}}',
  ].join('\n')
}

function removeEffortStyles() {
  if (typeof document === 'undefined') return
  document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove())
  document.querySelectorAll(`.${WIDGET_CLASS}`).forEach((el) => el.remove())
  document.querySelectorAll(`[${TRACK_ATTR}]`).forEach((el) => el.removeAttribute(TRACK_ATTR))
  document.querySelectorAll(`[${PERSISTENT_TRIGGER_ATTR}]`).forEach((el) => {
    el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
    el.style.removeProperty('--tces-persistent-color')
  })
  document.querySelectorAll(`[${PERSISTENT_VALUE_ATTR}]`).forEach((el) => {
    el.removeAttribute(PERSISTENT_VALUE_ATTR)
    el.style.color = ''
    el.style.fontWeight = ''
  })
}

function extractCurrentModelAndEfforts(directory) {
  const snap = directory?.getSnapshot?.()
  if (!snap || typeof snap !== 'object') return null
  const sel = snap.current ?? snap.selection ?? snap.selected
  if (!sel || !sel.provider || !sel.model) return null

  const groups = Array.isArray(snap.groups)
    ? snap.groups
    : (Array.isArray(snap.providers) ? snap.providers : (Array.isArray(snap.catalog?.providers) ? snap.catalog.providers : []))
  let efforts = null
  const effortLabels = {}
  let defaultEffort
  for (const g of groups) {
    if (g?.id !== sel.provider) continue
    const models = Array.isArray(g.models) ? g.models : []
    const m = models.find((item) => item?.id === sel.model)
    defaultEffort = m?.reasoning?.defaultEffort
    const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
    if (Array.isArray(rawEfforts) && rawEfforts.length > 1) {
      const normalized = []
      for (const e of rawEfforts) {
        const id = typeof e === 'string' ? e : (e?.id ?? e?.value ?? '')
        if (!id) continue
        normalized.push(id)
        effortLabels[id] = typeof e === 'string' ? e : (e?.name ?? e?.label ?? id)
      }
      if (normalized.length > 1) efforts = normalized
    }
    break
  }
  if (!efforts || efforts.length < 2) return null

  const currentEffort = sel.reasoningEffort ?? sel.effort ?? defaultEffort ?? efforts[0]
  const { sliderEfforts, persistentEffort, persistentLabel } = splitPersistentEffort(efforts, effortLabels)
  return {
    provider: sel.provider,
    model: sel.model,
    currentEffort,
    defaultEffort,
    efforts,
    sliderEfforts,
    persistentEffort,
    persistentLabel,
    effortLabels,
  }
}

const EFFORT_ROW_LABEL_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)$/i
const EFFORT_ROW_PREFIX_RE = /^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort|強度|推論の強さ|Esfuerzo)/i

function findEffortMenuRow() {
  // Fast-path: only scan menu/listbox items so clicks anywhere else do not walk every button on the page.
  const menus = document.querySelectorAll('[role="menu"], [role="listbox"], [data-radix-menu-content]')
  const items = menus.length > 0
    ? document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] button, [role="listbox"] [role="option"], [role="listbox"] button, [data-radix-menu-content] [role="menuitem"], [data-radix-menu-content] button')
    : document.querySelectorAll('[role="menuitem"]')
  if (items.length === 0) return null
  for (const el of items) {
    if (!el.isConnected) continue
    const firstSpan = el.querySelector('span')
    const labelText = (firstSpan?.textContent || '').trim()
    if (labelText && EFFORT_ROW_LABEL_RE.test(labelText)) return el
    const text = (el.textContent || '').trim()
    if (!text || text.length > 60) continue
    if (EFFORT_ROW_PREFIX_RE.test(text)) return el
  }
  return null
}

function findValueSpan(row) {
  const spans = [...row.querySelectorAll('span')].filter((s) => !s.closest(`.${WIDGET_CLASS}`) && (s.textContent || '').trim() !== '')
  if (spans.length < 2) return null
  return spans[spans.length - 1]
}

function syncStarSweepRates(parts, rate, farRate) {
  // Collect after all opacity writes. Never retime glints, rays or the meteor.
  try {
    if (!parts.sweeps) {
      const animations = parts.starsLayer.getAnimations({ subtree:true })
      const sweeps = animations.filter(anim => anim.animationName === 'tces-star-sweep')
      if (!sweeps.length) return
      parts.sweeps = sweeps.map(anim => ({ anim, far:anim.effect.target.classList.contains('tces-far-star') }))
    }
    for (const { anim, far } of parts.sweeps) {
      const speed = far ? farRate : rate
      if (anim.playbackRate !== speed) anim.playbackRate = speed
    }
    parts.lastRate = rate
  } catch { /* ignore */ }
}

function playOneShotAnim(el, keyframes, duration) {
  if (!el || typeof el.animate !== 'function') return
  try {
    el.getAnimations?.().forEach((a) => a.cancel())
    el.animate(keyframes, { duration, easing: 'linear' })
  } catch { /* ignore */ }
}

export function triggerMaxBurst(burstEl, pct, play = playOneShotAnim) {
  if (!burstEl) return
  burstEl.style.left = knobOffsetOf(pct)
  const sparks = burstEl.children
  for (let i = 0; i < sparks.length; i++) {
    const y = (i - 2) * 5
    const x = -42 + Math.abs(i - 2) * 12
    play(sparks[i], [
      { transform: 'translate(0,0) scale(.55)', opacity: 0 },
      { transform: `translate(${x * 0.22}px,${y * 0.22}px) scale(1)`, opacity: 1, offset: 0.1 },
      { transform: `translate(${x * 0.76}px,${y * 0.76}px) scale(.88)`, opacity: 0.95, offset: 0.48 },
      { transform: `translate(${x}px,${y}px) scale(.38)`, opacity: 0 },
    ], 520 - 16 * Math.abs(i - 2))
  }
}

export function buildStarfieldWidget(manual = false) {
  const widget = document.createElement('div')
  widget.className = WIDGET_CLASS
  widget.setAttribute(TRACK_ATTR, '1')
  widget.setAttribute('data-twinkle', '1')

  const track = document.createElement('div')
  track.className = 'tces-track'
  track.setAttribute('role', 'slider')
  track.setAttribute('aria-label', 'Reasoning effort')

  const visuals = document.createElement('div')
  visuals.className = 'tces-visuals'

  const fill = document.createElement('div')
  fill.className = 'tces-fill'

  const energy = document.createElement('div')
  energy.className = 'tces-energy'
  const sweep = document.createElement('div')
  sweep.className = 'tces-energy-sweep'
  energy.appendChild(sweep)

  const starsLayer = document.createElement('div')
  starsLayer.className = 'tces-stars'

  // Far-field parallax layer (8 slower distant stars)
  const farField = document.createElement('span')
  farField.className = 'tces-far-field'
  const farStars = []
  for (let i = 0; i < 8; i++) {
    const fs = document.createElement('span')
    fs.className = 'tces-far-star'
    const dur = starDurationFor(i)
    fs.style.top = `${8 + 83 * starHash01(i, 113)}%`
    fs.style.animationDuration = `${dur.toFixed(3)}s`
    fs.style.animationDelay = `${starDelayFor(i, dur).toFixed(3)}s`
    farField.appendChild(fs)
    farStars.push({ el: fs })
  }
  starsLayer.appendChild(farField)

  // Periodic shooting meteor
  const meteor = document.createElement('span')
  meteor.className = 'tces-meteor'
  starsLayer.appendChild(meteor)

  // 22 foreground sweeping stars (every 3rd gets 4-point glint)
  const stars = []
  let lapCount = 0
  for (let i = 0; i < PARTICLES.length; i++) {
    const p = PARTICLES[i]
    const dur = starDurationFor(i)
    const starEl = document.createElement('span')
    starEl.className = i % 3 === 0 ? 'tces-star tces-glint' : 'tces-star'
    starEl.style.top = `${p.y.toFixed(2)}%`
    starEl.style.animationDuration = `${dur.toFixed(3)}s`
    starEl.style.animationDelay = `${starDelayFor(i, dur).toFixed(3)}s`
    starEl.style.setProperty('--tces-glint-period', `${(1.7 + 1.4 * starHash01(i, 47)).toFixed(2)}s`)
    starEl.style.setProperty('--tces-glint-delay', `${(-3 * starHash01(i, 79)).toFixed(2)}s`)

    const dot = document.createElement('span')
    dot.className = 'tces-star-dot'
    const baseBrightness = starBrightnessFor(i)
    dot.style.setProperty('--tces-b', baseBrightness.toFixed(3))
    starEl.appendChild(dot)
    starsLayer.appendChild(starEl)
    stars.push({ el: starEl, dot, rank: i, baseBrightness, lastOpacity: '' })
  }

  if (!manual) starsLayer.addEventListener('animationiteration', (ev) => {
    if (ev.target === stars[0]?.el) {
      lapCount++
      if (widget.getAttribute('data-energy') === '1' && widget.getAttribute('data-stars-off') !== '1' && lapCount % 3 === 1) {
        meteor.style.top = `${30 + 40 * starHash01(lapCount, 45)}%`
        playOneShotAnim(meteor, [
          { transform: 'translateX(0%)', opacity: 0 },
          { transform: 'translateX(-12%)', opacity: 1, offset: 0.12 },
          { transform: 'translateX(-85%)', opacity: 1, offset: 0.85 },
          { transform: 'translateX(-100%)', opacity: 0 },
        ], 780)
      }
    }
  })

  visuals.appendChild(fill)
  visuals.appendChild(energy)
  visuals.appendChild(starsLayer)
  track.appendChild(visuals)

  const burstPlane = document.createElement('span')
  burstPlane.className = 'tces-burst-plane'
  const burst = document.createElement('span')
  burst.className = 'tces-burst'
  for (let i = 0; i < 5; i++) burst.appendChild(document.createElement('i'))
  burstPlane.appendChild(burst)
  track.appendChild(burstPlane)

  const knobMotion = document.createElement('div')
  knobMotion.className = 'tces-knob-motion'
  const knob = document.createElement('div')
  knob.className = 'tces-knob'
  knobMotion.appendChild(knob)
  track.appendChild(knobMotion)

  const row = document.createElement('div')
  row.className = 'tces-row'
  row.appendChild(track)

  const persistentBtn = document.createElement('button')
  persistentBtn.type = 'button'
  persistentBtn.className = 'tces-persistent-btn'
  persistentBtn.hidden = true
  persistentBtn.setAttribute('aria-pressed', 'false')
  persistentBtn.setAttribute('aria-label', 'Persistent')
  const persistentSweep = document.createElement('span')
  persistentSweep.className = 'tces-persistent-sweep'
  persistentBtn.appendChild(persistentSweep)
  if (typeof document.createElementNS === 'function') {
    const svgNS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(svgNS, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(svgNS, 'path')
    path.setAttribute('d', INFINITY_PATH_D)
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '2.15')
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
    svg.appendChild(path)
    persistentBtn.appendChild(svg)
  } else {
    persistentBtn.textContent = '∞'
  }
  row.appendChild(persistentBtn)

  widget.appendChild(row)
  widget._parts = {
    row,
    track,
    persistentBtn,
    visuals,
    fill,
    energy,
    starsLayer,
    stars,
    farStars,
    burstPlane,
    burst,
    knobMotion,
    knob,
    ticks: [],
    lastEffortsKey: '',
    lastAccent: '',
    lastFillBg: '',
    lastRate: -1,
    lastValueKey: '',
    lastIdx: null,
  }
  return widget
}

export function effortStarRates(pct) {
  const rate = speedFor(pct)
  const tFar = clamp01((pct - ENERGY_END) / (1 - ENERGY_END))
  return { rate, farRate: rate * (0.32 + 0.28 * tFar * tFar * (3 - 2 * tFar)) }
}

export function createEffortPainter(getSettings, manual = false) {
  const setAttr = (el, name, value) => {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value)
  }
  return function paintWidget(widget, valueSpan, efforts, idx, ratioOverride, effortLabels, persistentOpt = null) {
    const parts = widget._parts
    if (!parts) return
    const cfg = getSettings()
    const accent = cfg.accent || 'violet'
    const pal = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.violet
    const hasPersistent = Boolean(persistentOpt?.available)
    const persistentActive = hasPersistent && persistentOpt?.active === true && typeof ratioOverride !== 'number'
    const effort = efforts[idx]
    const pct = typeof ratioOverride === 'number'
      ? clamp01(ratioOverride)
      : progressForIndex(idx, efforts.length, effort)
    const isOff = isOffEffort(effort) && pct < 0.05
    const energy = isOff ? 0 : energyFor(pct)
    const starsEnabled = cfg.starfield !== false && !isOff && pct > 0.05
    const offset = knobOffsetOf(pct)

    setAttr(widget, 'data-energy', energy > 0 && !persistentActive ? '1' : '0')
    setAttr(widget, 'data-stars-off', starsEnabled ? '0' : '1')
    setAttr(widget, 'data-twinkle', starsEnabled ? '1' : '0')
    setAttr(widget, 'data-knob', cfg.knobShape || 'circle')
    setAttr(widget, 'data-persistent-active', persistentActive ? '1' : '0')
    widget.style.setProperty('--tces-energy', energy.toFixed(3))
    if (parts.lastAccent !== accent) {
      parts.lastAccent = accent
      widget.style.setProperty('--tces-glow', pal.glowRgb)
      widget.style.setProperty('--tces-energy-grad', pal.energyGrad)
      parts.energy.style.backgroundImage = pal.energyGrad
    }
    if (parts.persistentBtn) {
      parts.persistentBtn.hidden = !hasPersistent
      if (hasPersistent) {
        const label = persistentOpt.label || 'Persistent'
        setAttr(parts.persistentBtn, 'aria-pressed', persistentActive ? 'true' : 'false')
        setAttr(parts.persistentBtn, 'aria-label', `${label} (∞)`)
        parts.persistentBtn.title = `${label} (∞)`
      }
    }

    parts.visuals.style.setProperty('--tces-fill-edge', isOff ? '0px' : offset)
    parts.burstPlane.style.setProperty('--tces-live-knob', offset)
    const fillBg = fillBackgroundFor(pct, pal)
    if (parts.lastFillBg !== fillBg) {
      parts.lastFillBg = fillBg
      parts.fill.style.backgroundImage = fillBg
    }
    parts.knobMotion.style.transform = `translateX(${(pct * 100).toFixed(3)}%)`

    // Tick marks for each effort level: build once per efforts list, toggle visibility in-place.
    const effortsKey = efforts.join('|')
    if (parts.lastEffortsKey !== effortsKey) {
      parts.lastEffortsKey = effortsKey
      for (const old of parts.ticks) old.el.remove()
      parts.ticks = []
      if (efforts.length > 1) {
        for (let i = 0; i < efforts.length; i++) {
          const p = i / (efforts.length - 1)
          const tick = document.createElement('span')
          tick.className = 'tces-tick'
          tick.style.left = knobOffsetOf(p)
          parts.track.insertBefore(tick, parts.burstPlane)
          parts.ticks.push({ el: tick, p })
        }
      }
    }
    for (let i = 0; i < parts.ticks.length; i++) {
      const t = parts.ticks[i]
      const hidden = t.p <= pct + 0.01 ? 'none' : ''
      if (t.el.style.display !== hidden) t.el.style.display = hidden
    }

    // Dynamic starfield density + playbackRate speed scaling (continuous right->left sweep!)
    const starOpacity = starsEnabled ? (0.62 + 0.38 * energy).toFixed(3) : '0'
    if (parts.starsLayer.style.opacity !== starOpacity) parts.starsLayer.style.opacity = starOpacity
    const progress = clamp01((pct - 0.15) / 0.85)
    const glow = 0.45 + 0.55 * progress
    if (starsEnabled) {
      const { rate, farRate } = effortStarRates(pct)
      const updateRate = !manual && Math.abs(rate - parts.lastRate) >= 0.04
      for (let i = 0; i < parts.stars.length; i++) {
        const s = parts.stars[i]
        const vis = clamp01((progress - s.rank / parts.stars.length) / 0.24)
        const nextOpacity = (s.baseBrightness * glow * vis).toFixed(2)
        if (s.lastOpacity !== nextOpacity) {
          s.lastOpacity = nextOpacity
          s.dot.style.opacity = nextOpacity
        }
      }
      if (updateRate) syncStarSweepRates(parts, rate, farRate)
    }

    // Starburst on entering top tier
    if (!manual && starsEnabled && parts.lastIdx !== null && parts.lastIdx !== idx && idx === efforts.length - 1 && efforts.length > 1) {
      triggerMaxBurst(parts.burst, pct)
    }
    parts.lastIdx = idx

    if (valueSpan) {
      const labelText = typeof ratioOverride === 'number' && effortLabels && effortLabels[effort] ? effortLabels[effort] : ''
      const tint = persistentActive ? pal.high : resolveEffortColor(effort, pct, accent)
      const rawValText = String(valueSpan.textContent || '').trim().toLowerCase()
      const persistentLabelLower = String(persistentOpt?.label || 'Persistent').trim().toLowerCase()
      const showInfinityPrefix = persistentActive && (rawValText === persistentLabelLower || rawValText === 'persistent')
      const valueKey = `${persistentActive ? 'persistent' : effort}|${showInfinityPrefix ? '1' : '0'}|${labelText}|${tint ?? ''}`
      if (parts.lastValueKey !== valueKey) {
        parts.lastValueKey = valueKey
        if (labelText) valueSpan.textContent = labelText
        if (showInfinityPrefix) valueSpan.setAttribute(PERSISTENT_VALUE_ATTR, '1')
        else valueSpan.removeAttribute(PERSISTENT_VALUE_ATTR)
        valueSpan.style.color = tint ?? ''
        valueSpan.style.fontWeight = tint ? '600' : ''
      }
    }
  }
}

/**
 * Sync the composer model trigger button's effort badge to a Codex-style ∞ icon
 * when the active model is in Persistent mode, without mutating React text nodes.
 */
export function syncPersistentTriggerElements(root, { active = false, persistentLabel = 'Persistent', color = '#a855f7' } = {}) {
  if (!root || typeof root.querySelectorAll !== 'function') return 0
  const targetLabel = String(persistentLabel || 'Persistent').trim().toLowerCase()
  const triggers = root.querySelectorAll('button[aria-haspopup="menu"] [class*="triggerEffort"]')
  const touched = new Set()
  let matched = 0
  for (const el of triggers) {
    const text = String(el.textContent || '').trim().toLowerCase()
    const isMatch = active && (text === targetLabel || text === 'persistent')
    if (isMatch) {
      el.setAttribute(PERSISTENT_TRIGGER_ATTR, '1')
      el.style?.setProperty?.('--tces-persistent-color', color)
      touched.add(el)
      matched += 1
    } else if (el.hasAttribute?.(PERSISTENT_TRIGGER_ATTR)) {
      el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
      el.style?.removeProperty?.('--tces-persistent-color')
    }
  }
  root.querySelectorAll(`[${PERSISTENT_TRIGGER_ATTR}]`).forEach((el) => {
    if (!touched.has(el)) {
      el.removeAttribute(PERSISTENT_TRIGGER_ATTR)
      el.style?.removeProperty?.('--tces-persistent-color')
    }
  })
  return matched
}

export function installEffortSliderEngine(ctx, effortStore) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots || typeof slots.inject !== 'function' || typeof slots.entries !== 'function') {
    return () => {}
  }

  let disposed = false
  let restoreSwap = null
  let activeBindings = null
  let unsubDirectory = null
  let clickListenerBound = false
  let scanTimer = null
  let scanTimerLate = null
  const effortBeforePersistent = new Map()
  const paintWidget = createEffortPainter(() => effortStore.getSnapshot())

  function modelKey(info) {
    return `${info.provider}::${info.model}`
  }

  function rememberRegularEffort(info) {
    if (!info || !info.currentEffort || isPersistentEffort(info.currentEffort)) return
    effortBeforePersistent.set(modelKey(info), info.currentEffort)
  }

  function persistentPaintOptions(info) {
    if (!info?.persistentEffort) return null
    return {
      available: true,
      active: isPersistentEffort(info.currentEffort),
      label: info.persistentLabel || 'Persistent',
    }
  }

  function trackEffortsFor(info) {
    return info.sliderEfforts && info.sliderEfforts.length > 0 ? info.sliderEfforts : info.efforts
  }

  function sliderIndexFor(info, trackEfforts) {
    if (!isPersistentEffort(info.currentEffort)) {
      return resolveEffortIndex(trackEfforts, info.currentEffort)
    }
    const fallback = resolvePersistentToggleTarget({
      currentEffort: info.currentEffort,
      sliderEfforts: trackEfforts,
      persistentEffort: info.persistentEffort,
      previousEffort: effortBeforePersistent.get(modelKey(info)),
      defaultEffort: info.defaultEffort,
    })
    return resolveEffortIndex(trackEfforts, fallback ?? trackEfforts[trackEfforts.length - 1])
  }

  function syncTriggerBadge(info) {
    if (typeof document === 'undefined') return
    const cfg = effortStore.getSnapshot()
    const pal = ACCENT_PALETTES[cfg.accent || 'violet'] ?? ACCENT_PALETTES.violet
    const active = Boolean(cfg.enabled === true && info && isPersistentEffort(info.currentEffort))
    if (active) ensureEffortStyles()
    syncPersistentTriggerElements(document, {
      active,
      persistentLabel: info?.persistentLabel || 'Persistent',
      color: pal.high,
    })
  }

  function resolveLiveBindings() {
    if (activeBindings && activeBindings.directory) return activeBindings
    try {
      const sessions = serviceOf(ctx, 'sessions')
      const modelDirs = serviceOf(ctx, 'modelDirectories')
      if (!sessions || !modelDirs || typeof modelDirs.directoryFor !== 'function') return null
      const byId = sessions.list?.getSnapshot?.()?.byId
      if (!byId || typeof byId !== 'object') return null
      const mainRow = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
      if (!mainRow?.id) return null
      const dir = modelDirs.directoryFor(mainRow.id)
      if (!dir || !dir.store) return null
      bindDirectory(dir.store)
      activeBindings = {
        directory: dir.store,
        select: (selection) => dir.select(selection),
        locked: false,
      }
      return activeBindings
    } catch {
      return null
    }
  }

  function enhanceOpenEffortRow() {
    scanTimer = null
    if (disposed || effortStore.getSnapshot().enabled !== true) return
    const bindings = resolveLiveBindings()
    if (!bindings) return
    const info = extractCurrentModelAndEfforts(bindings.directory)
    if (!info) {
      syncTriggerBadge(null)
      return
    }
    rememberRegularEffort(info)
    syncTriggerBadge(info)
    const row = findEffortMenuRow()
    if (!row || !row.parentElement) return

    ensureEffortStyles()
    const trackEfforts = trackEffortsFor(info)
    const currentIdx = sliderIndexFor(info, trackEfforts)

    const nextEl = row.nextElementSibling
    let widget = nextEl && nextEl.classList?.contains(WIDGET_CLASS) ? nextEl : null
    if (!widget) {
      row.parentElement.querySelectorAll(`.${WIDGET_CLASS}`).forEach((el) => el.remove())
      widget = buildStarfieldWidget()
      row.insertAdjacentElement('afterend', widget)

      widget.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation() })
      widget.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation() })

      const parent = row.parentElement
      if (typeof MutationObserver === 'function' && parent) {
        const obs = new MutationObserver(() => {
          if (!row.isConnected) {
            widget.remove()
            obs.disconnect()
          }
        })
        obs.observe(parent, { childList: true })
      }

      const { track, knobMotion, persistentBtn } = widget._parts
      let dragState = null
      const pctFromClientX = (clientX, rect) => {
        const usable = Math.max(1, rect.width - KNOB_SIZE)
        return clamp01((clientX - rect.left - KNOB_RADIUS) / usable)
      }

      persistentBtn?.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (activeBindings?.locked) return
        const latest = extractCurrentModelAndEfforts(activeBindings.directory)
        if (!latest?.persistentEffort) return
        const key = modelKey(latest)
        const latestTrackEfforts = trackEffortsFor(latest)
        const nextEffort = resolvePersistentToggleTarget({
          currentEffort: latest.currentEffort,
          sliderEfforts: latestTrackEfforts,
          persistentEffort: latest.persistentEffort,
          previousEffort: effortBeforePersistent.get(key),
          defaultEffort: latest.defaultEffort,
        })
        if (!nextEffort || nextEffort === latest.currentEffort) return
        if (!isPersistentEffort(latest.currentEffort)) {
          effortBeforePersistent.set(key, latest.currentEffort)
        }
        const optimistic = { ...latest, currentEffort: nextEffort }
        paintWidget(
          widget,
          findValueSpan(row),
          latestTrackEfforts,
          sliderIndexFor(optimistic, latestTrackEfforts),
          undefined,
          latest.effortLabels,
          persistentPaintOptions(optimistic),
        )
        syncTriggerBadge(optimistic)
        if (typeof activeBindings?.select === 'function') {
          void activeBindings.select({
            provider: latest.provider,
            model: latest.model,
            reasoningEffort: nextEffort,
          })
        }
      })

      track.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        if (activeBindings?.locked) return
        const latest = extractCurrentModelAndEfforts(activeBindings.directory)
        if (!latest) return
        const latestTrackEfforts = trackEffortsFor(latest)
        const rect = track.getBoundingClientRect()
        const ratio = pctFromClientX(e.clientX, rect)
        const nextIdx = effortIndexFromRatio(latestTrackEfforts, ratio)
        const valueSpan = findValueSpan(row)
        dragState = {
          active: true,
          pointerId: e.pointerId,
          rect,
          info: latest,
          trackEfforts: latestTrackEfforts,
          chosenIdx: nextIdx,
          valueSpan,
          rafId: 0,
          latestClientX: e.clientX,
        }
        widget.setAttribute('data-dragging', '1')
        try { track.setPointerCapture?.(e.pointerId) } catch { /* ignore */ }
        knobMotion.style.transition = 'none'
        paintWidget(
          widget,
          valueSpan,
          latestTrackEfforts,
          nextIdx,
          ratio,
          latest.effortLabels,
          persistentPaintOptions(latest),
        )
      })

      track.addEventListener('pointermove', (e) => {
        if (!dragState || !dragState.active) return
        dragState.latestClientX = e.clientX
        if (dragState.rafId) return
        const flush = () => {
          if (!dragState || !dragState.active) return
          dragState.rafId = 0
          const ratio = pctFromClientX(dragState.latestClientX, dragState.rect)
          const nextIdx = effortIndexFromRatio(dragState.trackEfforts, ratio)
          dragState.chosenIdx = nextIdx
          paintWidget(
            widget,
            dragState.valueSpan,
            dragState.trackEfforts,
            nextIdx,
            ratio,
            dragState.info.effortLabels,
            persistentPaintOptions(dragState.info),
          )
        }
        dragState.rafId = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(flush)
          : (flush(), 0)
      })

      const finish = () => {
        if (!dragState || !dragState.active) return
        const d = dragState
        dragState = null
        if (d.rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(d.rafId)
        widget.removeAttribute('data-dragging')
        try { track.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
        knobMotion.style.transition = 'transform 170ms cubic-bezier(0.25,1.15,0.5,1)'
        const chosenEffort = d.trackEfforts[d.chosenIdx]
        if (chosenEffort && !isPersistentEffort(chosenEffort)) {
          effortBeforePersistent.set(modelKey(d.info), chosenEffort)
        }
        const optimistic = { ...d.info, currentEffort: chosenEffort ?? d.info.currentEffort }
        paintWidget(
          widget,
          d.valueSpan,
          d.trackEfforts,
          d.chosenIdx,
          undefined,
          d.info.effortLabels,
          persistentPaintOptions(optimistic),
        )
        syncTriggerBadge(optimistic)
        if (chosenEffort && chosenEffort !== d.info.currentEffort && typeof activeBindings?.select === 'function') {
          void activeBindings.select({
            provider: d.info.provider,
            model: d.info.model,
            reasoningEffort: chosenEffort,
          })
        }
      }
      track.addEventListener('pointerup', finish)
      track.addEventListener('pointercancel', finish)
    }

    if (widget.getAttribute('data-dragging') !== '1') {
      paintWidget(
        widget,
        findValueSpan(row),
        trackEfforts,
        currentIdx,
        undefined,
        info.effortLabels,
        persistentPaintOptions(info),
      )
    }
  }

  function scheduleScan() {
    if (disposed || effortStore.getSnapshot().enabled !== true) return
    if (scanTimer !== null) clearTimeout(scanTimer)
    if (scanTimerLate !== null) clearTimeout(scanTimerLate)
    scanTimer = setTimeout(enhanceOpenEffortRow, 30)
    scanTimerLate = setTimeout(() => {
      scanTimerLate = null
      enhanceOpenEffortRow()
    }, 160)
  }

  function clearScanTimers() {
    if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
    if (scanTimerLate !== null) { clearTimeout(scanTimerLate); scanTimerLate = null }
  }

  function bindDirectory(directory) {
    if (activeBindings?.directory === directory && unsubDirectory) return
    if (unsubDirectory) {
      try { unsubDirectory() } catch { /* ignore */ }
      unsubDirectory = null
    }
    if (directory && typeof directory.subscribe === 'function') {
      unsubDirectory = directory.subscribe(() => {
        if (!disposed && effortStore.getSnapshot().enabled === true) {
          scheduleScan()
        }
      })
    }
  }

  function onDocClick(event) {
    if (isTweakerooPanelEvent(event)) return
    scheduleScan()
  }

  function createModelWrapper(Inner) {
    if (typeof React === 'undefined' || !React || typeof React.createElement !== 'function') return Inner
    const h = React.createElement
    return function TweakerooModelSelectWrapper(props) {
      if (props && props.directory && typeof props.select === 'function') {
        const directoryChanged = activeBindings?.directory !== props.directory
        bindDirectory(props.directory)
        activeBindings = { directory: props.directory, select: props.select, locked: Boolean(props.locked) }
        if (directoryChanged) scheduleScan()
      }
      return h(Inner, props)
    }
  }

  function syncTakeover() {
    if (disposed) return
    const enabled = effortStore.getSnapshot().enabled === true
    if (!enabled) {
      if (clickListenerBound && typeof document !== 'undefined') {
        document.removeEventListener('click', onDocClick, true)
        clickListenerBound = false
      }
      clearScanTimers()
      if (unsubDirectory) {
        try { unsubDirectory() } catch { /* ignore */ }
        unsubDirectory = null
      }
      if (restoreSwap) {
        const r = restoreSwap
        restoreSwap = null
        r()
      }
      activeBindings = null
      removeEffortStyles()
      return
    }
    if (!clickListenerBound && typeof document !== 'undefined') {
      document.addEventListener('click', onDocClick, true)
      clickListenerBound = true
    }
    if (!restoreSwap) {
      const entries = slots.entries('conversation.input.model') || []
      const target = entries.find((entry) => isReactComponent(entry?.component))
      if (target) {
        const originalComponent = target.component
        const wrapped = createModelWrapper(originalComponent)
        target.component = wrapped
        restoreSwap = () => {
          if (target.component === wrapped) target.component = originalComponent
        }
      }
    }
    scheduleScan()
  }

  const unsubInject = slots.inject('conversation.input.model', () => {
    syncTakeover()
    return () => {
      if (restoreSwap) {
        const r = restoreSwap
        restoreSwap = null
        r()
      }
    }
  })
  const offChanged = typeof ctx?.on === 'function'
    ? ctx.on('slots/changed', (key) => {
      if (key === 'conversation.input.model') syncTakeover()
    })
    : () => {}
  const unsubStore = effortStore.subscribe(syncTakeover)
  syncTakeover()

  return () => {
    if (disposed) return
    disposed = true
    unsubStore()
    if (typeof offChanged === 'function') offChanged()
    if (typeof unsubInject === 'function') unsubInject()
    if (clickListenerBound && typeof document !== 'undefined') {
      document.removeEventListener('click', onDocClick, true)
      clickListenerBound = false
    }
    clearScanTimers()
    if (unsubDirectory) {
      try { unsubDirectory() } catch { /* ignore */ }
      unsubDirectory = null
    }
    if (restoreSwap) {
      const r = restoreSwap
      restoreSwap = null
      r()
    }
    activeBindings = null
    removeEffortStyles()
  }
}
