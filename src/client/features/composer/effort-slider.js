// Reasoning Effort Slider engine adopting dsh-codex-effort-slider (MIT) visual & starfield design:
// - 28px rounded track with a centred white knob overhanging by 3px above and below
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

// Begin at the crossing so one stroke draws the left loop, then the right loop.
const INFINITY_PATH_D = 'M12 12C10.25 10 8.5 8 6.5 8C1.2 8 1.2 16 6.5 16C10.5 16 13.5 8 17.5 8C22.8 8 22.8 16 17.5 16C15.5 16 13.75 14 12 12Z'
const INFINITY_MASK_URL = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='${INFINITY_PATH_D}' fill='none' stroke='%23000' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`

const TRACK_HEIGHT = 28
export const EFFORT_KNOB = Object.freeze({
  size: TRACK_HEIGHT + 6,
  pillRadius: 10,
  // The visible span of a rounded square at 45° is (side - 2r) * sqrt(2) + 2r ≈ 34px.
  diamondSize: 28,
  diamondRadius: 6.75,
})
const KNOB_RADIUS = EFFORT_KNOB.size / 2
const INFINITY_GAP = 8
const INFINITY_TRAVEL = INFINITY_GAP + EFFORT_KNOB.size
const INFINITY_CONTACT_DISTANCE = EFFORT_KNOB.size + 1
const INFINITY_HOLD_DISTANCE = 24
const EFFORT_GLIDE_MS = 220
const EFFORT_SNAP_MS = 140
const INFINITY_PULL_MS = 300
const INFINITY_HOLD_MS = 1000
const INFINITY_MERGE_MS = 200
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
 * Reserve the model's native `persistent` tier for the separate ∞ endpoint.
 * Only regular stops divide up the linear section of the track.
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

function knobOffsetOf(pct, extra = 0) {
  const t = Math.round(clamp01(pct) * 10000) / 10000
  // The fill plane grows by extra, but its percentage still describes the original rail.
  return `calc(${KNOB_RADIUS + extra}px + ${t} * (100% - ${EFFORT_KNOB.size + extra}px))`
}

// Keep the point grabbed on the thumb under the pointer, including at non-default zoom.
export function effortGripOffset(clientX, { left, width, height = TRACK_HEIGHT }, ratio) {
  const radius = height * KNOB_RADIUS / TRACK_HEIGHT
  const delta = clientX - left - radius - ratio * Math.max(1, width - 2 * radius)
  return Math.abs(delta) <= radius ? delta : 0
}

export function effortPointerRatio(clientX, { left, width, height = TRACK_HEIGHT }, grip = 0) {
  const diameter = height * EFFORT_KNOB.size / TRACK_HEIGHT
  const travel = Math.max(1, width - diameter)
  return clamp01((clientX - grip - left - diameter / 2) / travel)
}

export function effortPointerIndex(stops, clientX, rect) {
  return effortIndexFromRatio(stops, effortPointerRatio(clientX, rect))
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
  const fillRadius = `border-radius:${TRACK_HEIGHT / 2}px 0 0 ${TRACK_HEIGHT / 2}px;corner-shape:round`
  return [
    `.${WIDGET_CLASS}{box-sizing:border-box;width:100%;padding:5px 10px;user-select:none;-webkit-user-select:none}`,
    `.tces-row{position:relative;display:flex;align-items:center;gap:${INFINITY_GAP}px;width:100%;height:${TRACK_HEIGHT}px;isolation:isolate}`,
    `.tces-track{position:relative;flex:1;min-width:0;box-sizing:border-box;height:${TRACK_HEIGHT}px;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l1,rgba(32,34,44,.86));cursor:pointer;touch-action:pan-y;user-select:none;transition:box-shadow 200ms ease,opacity 180ms ease}`,
    `.tces-persistent-btn{position:relative;z-index:2;flex:none;display:inline-flex;align-items:center;justify-content:center;width:${EFFORT_KNOB.size}px;height:${EFFORT_KNOB.size}px;padding:0;border:0;border-radius:50%;corner-shape:round;background:#fff;color:#55565a;box-shadow:inset 0 0 0 1px #0f11151a,0 1px 3px #0f111514;cursor:pointer;overflow:hidden;transition:color 180ms ease,transform 140ms ease}`,
    `.tces-persistent-btn[hidden]{display:none}`,
    `.${WIDGET_CLASS}:not([data-dragging],[data-joined],[data-infinity-glide]) .tces-persistent-btn:hover:not(:active){transform:scale(1.04)}`,
    `.tces-persistent-btn:active{transform:scale(.95)}`,
    `.tces-persistent-btn:focus-visible,.tces-track:focus-visible{outline:2px solid rgba(var(--tces-glow,168,85,247),.85);outline-offset:3px}`,
    `.tces-persistent-btn svg{position:relative;z-index:2;width:22px;height:22px;display:block;pointer-events:none}`,
    // On a direct glide, paint the thumb above the button face and below the fixed ∞ icon.
    `.${WIDGET_CLASS}[data-infinity-glide] .tces-persistent-btn{z-index:auto;transform:none;transition:none}`,
    `.${WIDGET_CLASS}[data-infinity-glide] .tces-knob-motion{pointer-events:none}`,
    `.tces-persistent-sweep{position:absolute;inset:0;opacity:0;background:linear-gradient(105deg,transparent 20%,rgba(255,255,255,.34) 50%,transparent 80%);transform:translateX(100%);animation:tces-sweep 2.4s linear infinite;pointer-events:none;transition:opacity 180ms ease}`,
    `.tces-ink{stroke:#54258c;stroke-dasharray:1;stroke-dashoffset:1;opacity:0}`,
    `.${WIDGET_CLASS}[data-infinity-phase="hold"] .tces-persistent-btn{color:#c9c9ce}`,
    `.${WIDGET_CLASS}[data-infinity-phase="hold"] .tces-ink{opacity:1;animation:tces-charge ${INFINITY_HOLD_MS}ms linear forwards}`,
    `@keyframes tces-charge{90%,to{stroke-dashoffset:0}}`,
    `@media (prefers-reduced-motion:no-preference) and (forced-colors:none){[${PERSISTENT_VALUE_ATTR}="hold"]{background:linear-gradient(90deg,currentColor 50%,var(--dsw-alias-label-secondary,GrayText) 50%) 100% 0/200% 100% no-repeat;background-clip:text;-webkit-text-fill-color:transparent;animation:tces-charge-label ${INFINITY_HOLD_MS}ms linear forwards}}`,
    `@keyframes tces-charge-label{90%,to{background-position:0 0}}`,
    `.${WIDGET_CLASS}:is([data-infinity-phase="merged"],[data-persistent-active="1"]) .tces-ink{opacity:1;stroke-dashoffset:0}`,
    `.${WIDGET_CLASS}:is([data-infinity-phase="merged"],[data-persistent-active="1"]) .tces-persistent-btn{color:#54258c;box-shadow:inset 0 0 0 1px #0f11151a,0 1px 4px #0f11152b}`,
    `.tces-energy::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#42206caa,#361a5899);opacity:0}`,
    `@media (prefers-reduced-motion:no-preference){.tces-energy::after{transition:opacity ${INFINITY_MERGE_MS}ms ease}}`,
    `.${WIDGET_CLASS}:is([data-infinity-phase="merged"],[data-persistent-active="1"]) .tces-energy::after{opacity:1}`,
    `.tces-fusion{display:none;position:absolute;z-index:1;right:0;top:50%;translate:0 -50%;width:${EFFORT_KNOB.size}px;height:${EFFORT_KNOB.size}px;overflow:visible;pointer-events:none;fill:#fff;stroke:#0f11151a;stroke-width:1;filter:drop-shadow(0 1px 1.5px #0f111514)}`,
    `.${WIDGET_CLASS}[data-joined] .tces-fusion{display:block}`,
    `.${WIDGET_CLASS}[data-joined] .tces-persistent-btn{background:transparent;box-shadow:none}`,
    `.${WIDGET_CLASS}:is([data-joined],[data-infinity-phase="merged"],[data-persistent-active="1"]) .tces-knob{visibility:hidden}`,
    `.${WIDGET_CLASS}[data-persistent-active="1"]:not([data-stars-off="1"]) .tces-persistent-sweep{opacity:1}`,
    `.${WIDGET_CLASS}[data-stars-off="1"] .tces-persistent-sweep{animation-play-state:paused;opacity:0}`,
    `[${PERSISTENT_VALUE_ATTR}="1"]::before{content:'∞ ';font-weight:700}`,
    `[${PERSISTENT_TRIGGER_ATTR}="1"]{display:inline-flex;align-items:center;justify-content:center;font-size:0 !important;line-height:1;color:var(--tces-persistent-color,#a855f7) !important}`,
    `[${PERSISTENT_TRIGGER_ATTR}="1"]::before{content:'';display:inline-block;width:15px;height:15px;background-color:currentColor;-webkit-mask:${INFINITY_MASK_URL} center/contain no-repeat;mask:${INFINITY_MASK_URL} center/contain no-repeat;filter:drop-shadow(0 0 4px color-mix(in srgb,currentColor 55%,transparent))}`,
    `.${WIDGET_CLASS}[data-energy="1"] .tces-track{box-shadow:0 0 calc(var(--tces-energy,0) * 16px) rgba(var(--tces-glow,168,85,247),.52)}`,
    `.tces-visuals{position:absolute;inset:0 calc(0px - var(--tces-extend,0px)) 0 0;clip-path:inset(0 calc(100% - var(--tces-fill-edge,${KNOB_RADIUS}px)) 0 0);pointer-events:none;border-radius:999px;corner-shape:round}`,
    `.tces-fill{position:absolute;inset:0;${fillRadius};background-size:var(--tces-fill-edge,${KNOB_RADIUS}px) 100%;background-repeat:no-repeat}`,
    `.tces-energy{position:absolute;inset:0;${fillRadius};overflow:hidden;opacity:var(--tces-energy,0);transition:opacity .2s ease;background-size:var(--tces-fill-edge,${KNOB_RADIUS}px) 100%;background-repeat:no-repeat}`,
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
    // The opaque fill covers passed ticks. Hover only changes the size of exposed ticks.
    `.tces-tick{position:absolute;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;pointer-events:none;border-radius:50%;corner-shape:round;background:color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 27%,transparent);background:light-dark(#0f11153d,#ffffff45);transition:transform 140ms ease}`,
    `.tces-tick[data-hovered]{transform:scale(2)}`,
    `.tces-burst-plane{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none}`,
    `.tces-burst{position:absolute;left:var(--tces-live-knob,${KNOB_RADIUS}px);margin-left:${-KNOB_RADIUS}px;top:50%}`,
    `.tces-burst i{position:absolute;width:6px;height:6px;margin:-3px;background:radial-gradient(circle,#fffef4 20%,#ffdf99 55%,#ffb961 100%);clip-path:polygon(50% 0,61% 37%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 37%);opacity:0}`,
    `.tces-burst i:nth-child(3){width:8px;height:8px;margin:-4px}`,
    `.tces-knob-motion{position:absolute;z-index:1;inset:50% ${KNOB_RADIUS}px}`,
    `.tces-knob{position:absolute;top:0;left:0;translate:-50% -50%;width:${EFFORT_KNOB.size}px;height:${EFFORT_KNOB.size}px;border-radius:50%;background:#ffffff;box-shadow:0 1px 5px rgba(0,0,0,.34),0 0 0 .5px rgba(0,0,0,.06);transition:scale 150ms ease-out}`,
    `@media (hover:hover) and (pointer:fine){.tces-knob:hover{scale:1.08}}`,
    `@media (prefers-reduced-motion:reduce){.tces-tick,.tces-knob,.tces-persistent-btn{transition:none}.${WIDGET_CLASS}[data-infinity-phase="hold"] .tces-ink{animation:none;stroke-dashoffset:.5}}`,
    `.${WIDGET_CLASS}[data-knob="pill"] .tces-knob{border-radius:${EFFORT_KNOB.pillRadius}px}`,
    `.${WIDGET_CLASS}[data-knob="diamond"] .tces-knob{width:${EFFORT_KNOB.diamondSize}px;height:${EFFORT_KNOB.diamondSize}px;border-radius:${EFFORT_KNOB.diamondRadius}px;transform:rotate(45deg)}`,
    `.${WIDGET_CLASS}[data-knob="circle"] .tces-knob{corner-shape:round}`,
    `.${WIDGET_CLASS}[data-dragging] .tces-knob{scale:1.08}`,
    `.${WIDGET_CLASS}[data-infinity-phase] .tces-knob{width:${EFFORT_KNOB.size}px;height:${EFFORT_KNOB.size}px;border-radius:50%;corner-shape:round;transform:none}`,
    '@keyframes tces-star-sweep{0%{transform:translate3d(0,0,0);opacity:0}6%{opacity:1}94%{opacity:1}100%{transform:translate3d(-100%,0,0);opacity:0}}',
    '@keyframes tces-sweep{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}',
    '@keyframes tces-glint{0%,68%,100%{scale:1;filter:brightness(.92)}84%{scale:1.45;filter:brightness(1.35) drop-shadow(0 0 2px #fff)}}',
    '@keyframes tces-glint-rays{0%,68%,100%{opacity:0}84%{opacity:.78}}',
  ].join('\n')
}

function removeEffortStyles() {
  if (typeof document === 'undefined') return
  document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove())
  document.querySelectorAll(`.${WIDGET_CLASS}`).forEach(removeEffortWidget)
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

  // DSH publishes pending first and keeps current at the saved stop during the request.
  // A rescan in that interval must keep aiming at the clicked stop, even on a second click.
  const pending = snap.pending
  const pendingEffort = pending?.provider === sel.provider && pending.model === sel.model &&
    efforts.includes(pending.reasoningEffort) ? pending.reasoningEffort : null
  const currentEffort = pendingEffort ?? sel.reasoningEffort ?? sel.effort ?? defaultEffort ?? efforts[0]
  const { sliderEfforts, persistentEffort, persistentLabel } = splitPersistentEffort(efforts, effortLabels)
  return {
    provider: sel.provider,
    model: sel.model,
    currentEffort,
    pendingEffort,
    ready: snap.status === 'ready' && !pending,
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
  if (manual) persistentBtn.tabIndex = -1
  persistentBtn.hidden = true
  persistentBtn.setAttribute('aria-pressed', 'false')
  persistentBtn.setAttribute('aria-label', 'Persistent')
  const persistentSweep = document.createElement('span')
  persistentSweep.className = 'tces-persistent-sweep'
  persistentBtn.appendChild(persistentSweep)
  let fusionPath = null
  if (typeof document.createElementNS === 'function') {
    const svgNS = 'http://www.w3.org/2000/svg'
    // Anchor the outline at ∞, outside the button's clip. The button keeps its icon and hit area.
    const fusion = document.createElementNS(svgNS, 'svg')
    fusion.setAttribute('class', 'tces-fusion')
    fusion.setAttribute('viewBox', `${-KNOB_RADIUS} ${-KNOB_RADIUS} ${EFFORT_KNOB.size} ${EFFORT_KNOB.size}`)
    fusion.setAttribute('aria-hidden', 'true')
    fusionPath = document.createElementNS(svgNS, 'path')
    fusion.appendChild(fusionPath)
    row.appendChild(fusion)

    const svg = document.createElementNS(svgNS, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.7')
    svg.setAttribute('stroke-linecap', 'round')
    for (const name of ['tces-loop', 'tces-ink']) {
      const path = document.createElementNS(svgNS, 'path')
      path.setAttribute('class', name)
      path.setAttribute('pathLength', '1')
      path.setAttribute('d', INFINITY_PATH_D)
      svg.appendChild(path)
    }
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
    fusionPath,
    railSpan: 0,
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
    position: null,
    reach: 0,
    glide: null,
  }

  let hovered = null
  function highlight(tick) {
    if (tick === hovered) return
    hovered?.removeAttribute('data-hovered')
    hovered = tick
    hovered?.setAttribute('data-hovered', '1')
  }
  function hoverNearest(e) {
    if (e.pointerType === 'touch' || e.buttons) return
    if (e.type !== 'pointerup' && widget.hasAttribute('data-dragging')) return
    const { ticks } = widget._parts
    const rect = track.getBoundingClientRect()
    if (e.type === 'pointerup' && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) return
    highlight(ticks[effortPointerIndex(ticks, e.clientX, rect)] ?? null)
  }
  track.addEventListener('pointerenter', hoverNearest)
  track.addEventListener('pointermove', hoverNearest)
  track.addEventListener('pointerup', hoverNearest)
  for (const type of ['pointerdown', 'pointerleave', 'pointercancel']) {
    track.addEventListener(type, () => highlight(null))
  }
  return widget
}

export function effortStarRates(pct) {
  const rate = speedFor(pct)
  const tFar = clamp01((pct - ENERGY_END) / (1 - ENERGY_END))
  return { rate, farRate: rate * (0.32 + 0.28 * tFar * tFar * (3 - 2 * tFar)) }
}

function cancelEffortGlide(parts) {
  if (!parts?.glide) return
  parts.glide.view.cancelAnimationFrame(parts.glide.frame)
  parts.glide = null
}

function removeEffortWidget(widget) {
  widget._parts?.cancelDrag?.()
  cancelEffortGlide(widget._parts)
  widget.remove()
}

function glideRemaining(elapsedMs, duration) {
  return (1 - clamp01(elapsedMs / duration)) ** 3
}

export function persistentGlidePosition(from, elapsedMs) {
  // Keep even the short trip from the last stop to ∞ visible across the whole glide.
  const t = clamp01(elapsedMs / EFFORT_GLIDE_MS)
  return from + (1 - from) * t * t * (3 - 2 * t)
}

function setPersistentLight(widget, active) {
  const lit = active ? '1' : '0'
  if (widget.getAttribute('data-persistent-active') === lit) return
  widget.setAttribute('data-persistent-active', lit)
  widget._parts.persistentBtn.setAttribute('aria-pressed', String(active))
}

// One closed contour: the two outside arcs and two inward arcs tangent to both circles.
// The narrow neck is a passing pose. Keep drawing the same outline as the lobes press together.
function infinityOutline(distance, swell) {
  const spread = clamp01((distance - INFINITY_CONTACT_DISTANCE) / (INFINITY_TRAVEL - INFINITY_CONTACT_DISTANCE))
  const squeeze = clamp01((INFINITY_CONTACT_DISTANCE - distance) / (INFINITY_CONTACT_DISTANCE - INFINITY_HOLD_DISTANCE))
  const separation = clamp01(distance / INFINITY_HOLD_DISTANCE) ** 2
  const right = KNOB_RADIUS - 0.5 + 0.5 * squeeze * separation + swell
  const left = right + (3 - 1.5 * (spread + squeeze)) * separation
  const neck = KNOB_RADIUS / 2 - 4 * spread + 8 * squeeze
  // The neck circle's centre is (left + neck) and (right + neck) from the lobe centres.
  const a = left + neck, b = right + neck
  const x = (distance ** 2 + a ** 2 - b ** 2) / (2 * distance)
  const y = Math.sqrt(a ** 2 - x ** 2)
  const lx = -distance + x * left / a, ly = y * left / a
  const rx = (x - distance) * right / b, ry = y * right / b
  return `M${lx} ${-ly} A${neck} ${neck} 0 0 0 ${rx} ${-ry} A${right} ${right} 0 1 1 ${rx} ${ry} ` +
    `A${neck} ${neck} 0 0 0 ${lx} ${ly} A${left} ${left} 0 1 1 ${lx} ${-ly} Z`
}

// The last regular stop and ∞ have separate centres. Extend the paint and thumb together,
// without resizing the hit area, moving regular stops, or selecting an intermediate effort.
function positionEffortKnob(widget, target, off, persistent, reach, duration, split) {
  const parts = widget._parts
  if (parts.glide?.target === target && parts.glide.reach === reach) {
    // Releasing during the final merge commits ∞ without cutting the contour animation short.
    if (parts.glide.persistent !== persistent) {
      parts.glide.persistent = persistent
      setPersistentLight(widget, persistent)
    }
    return
  }
  cancelEffortGlide(parts)
  const joined = widget.hasAttribute('data-joined')
  const fuse = split || widget.hasAttribute('data-infinity-phase') || (joined && target === 1 && reach === 0)
  if (joined && !fuse) widget.removeAttribute('data-joined')
  const draw = (position, extension, swell = 0) => {
    parts.position = position
    const extra = extension * INFINITY_TRAVEL
    if (extension !== parts.reach) {
      parts.reach = extension
      parts.track.style.setProperty('--tces-extend', `${extra}px`)
    }
    const direct = !fuse && extension > 0 && extension < 1
    if (direct !== widget.hasAttribute('data-infinity-glide')) {
      if (direct) widget.setAttribute('data-infinity-glide', '1')
      else widget.removeAttribute('data-infinity-glide')
    }
    const rail = `${(position * 100).toFixed(3)}%`
    parts.knobMotion.style.transform = extra ? `translateX(calc(${rail} + ${extra}px))` : `translateX(${rail})`
    parts.visuals.style.setProperty('--tces-fill-edge', off && position === target ? '0px' : knobOffsetOf(position, extra))
    if (fuse && parts.fusionPath) {
      // A fast drag may still be crossing the regular rail when the pull starts.
      const distance = (1 - position) * parts.railSpan + INFINITY_TRAVEL - extra
      if (distance > 0.001 && distance < INFINITY_TRAVEL) {
        parts.fusionPath.setAttribute('d', infinityOutline(distance, swell))
        if (!widget.hasAttribute('data-joined')) widget.setAttribute('data-joined', '1')
      } else widget.removeAttribute('data-joined')
    }
  }
  const view = widget.ownerDocument?.defaultView
  const from = parts.position
  const startReach = parts.reach
  const directGlide = !fuse && (persistent || startReach > 0) && duration === EFFORT_GLIDE_MS
  if (duration && from !== null && (from !== target || startReach !== reach) && view?.requestAnimationFrame &&
      !view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    const glide = { view, frame: 0, start: null, target, reach, persistent }
    parts.glide = glide
    setPersistentLight(widget, false)
    const step = now => {
      if (parts.glide !== glide) return
      if (!widget.isConnected) { parts.glide = null; return }
      glide.start ??= now
      // Give the endpoint one painted frame before lighting ∞.
      if (parts.position === target && parts.reach === reach) {
        parts.glide = null
        setPersistentLight(widget, glide.persistent)
        if (glide.burstOnArrival && widget.getAttribute('data-stars-off') !== '1') triggerMaxBurst(parts.burst, target)
        return
      }
      const elapsed = now - glide.start
      const remaining = split || directGlide ? 1 - persistentGlidePosition(0, elapsed) : glideRemaining(elapsed, duration)
      // The same contour expands and settles around the fixed icon, even if released mid-merge.
      const swell = fuse && reach === 1 ? 4.5 * Math.sin(Math.PI * clamp01(elapsed / duration)) ** 2 : 0
      draw(target + (from - target) * remaining, reach + (startReach - reach) * remaining, swell)
      glide.frame = view.requestAnimationFrame(step)
    }
    glide.frame = view.requestAnimationFrame(step)
    return
  }
  draw(target, reach)
  setPersistentLight(widget, persistent)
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
    const phase = persistentOpt?.phase
    const previewInfinity = phase === 'hold' || phase === 'merged'
    const dragging = widget.hasAttribute('data-dragging')
    const effort = efforts[idx]
    const pct = persistentActive ? 1 : typeof ratioOverride === 'number'
      ? clamp01(ratioOverride) : progressForIndex(idx, efforts.length, effort)
    const isOff = isOffEffort(effort) && pct < 0.05
    const energy = isOff ? 0 : energyFor(pct)
    const starsEnabled = cfg.starfield !== false && !isOff && pct > 0.05
    const offset = knobOffsetOf(pct)

    if (phase) setAttr(widget, 'data-infinity-phase', phase)
    else if (widget.hasAttribute('data-infinity-phase')) widget.removeAttribute('data-infinity-phase')
    const last = efforts.length - 1 + Number(hasPersistent)
    const showPersistent = persistentActive || previewInfinity
    setAttr(parts.track, 'aria-valuemin', '0')
    setAttr(parts.track, 'aria-valuemax', String(last))
    setAttr(parts.track, 'aria-valuenow', String(showPersistent ? last : idx))
    setAttr(parts.track, 'aria-valuetext', (showPersistent ? persistentOpt.label : effortLabels?.[effort]) || effort)
    setAttr(widget, 'data-energy', energy > 0 && !persistentActive ? '1' : '0')
    setAttr(widget, 'data-stars-off', starsEnabled ? '0' : '1')
    setAttr(widget, 'data-twinkle', starsEnabled ? '1' : '0')
    setAttr(widget, 'data-knob', cfg.knobShape || 'circle')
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
        setAttr(parts.persistentBtn, 'aria-label', `${label} (∞)`)
        parts.persistentBtn.title = `${label} (∞)`
      }
    }

    const reach = persistentActive || phase === 'merged' ? 1 : phase ? (INFINITY_TRAVEL - INFINITY_HOLD_DISTANCE) / INFINITY_TRAVEL : persistentOpt?.reach ?? 0
    positionEffortKnob(widget, pct, isOff, persistentActive, reach, manual ? 0 : persistentOpt?.duration, persistentOpt?.split)
    parts.burstPlane.style.setProperty('--tces-live-knob', offset)
    const fillBg = fillBackgroundFor(pct, pal)
    if (parts.lastFillBg !== fillBg) {
      parts.lastFillBg = fillBg
      parts.fill.style.backgroundImage = fillBg
    }

    // Place ticks behind the clipped fill so passed stops disappear at the live edge, even mid-drag.
    const effortsKey = efforts.join('|')
    if (parts.lastEffortsKey !== effortsKey) {
      parts.lastEffortsKey = effortsKey
      for (const old of parts.ticks) old.remove()
      parts.ticks = []
      if (efforts.length > 1) {
        for (let i = 0; i < efforts.length; i++) {
          const p = i / (efforts.length - 1)
          const tick = document.createElement('span')
          tick.className = 'tces-tick'
          tick.style.left = knobOffsetOf(p)
          parts.track.insertBefore(tick, parts.visuals)
          parts.ticks.push(tick)
        }
      }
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

    // Only burst on arrival from a lower stop, never while separating from ∞.
    if (!dragging && !persistentActive && !persistentOpt?.split && !manual && starsEnabled && parts.lastIdx !== null && parts.lastIdx !== idx && idx === efforts.length - 1 && efforts.length > 1) {
      if (parts.glide) parts.glide.burstOnArrival = true
      else triggerMaxBurst(parts.burst, pct)
    }
    if (!dragging && !persistentActive) parts.lastIdx = idx

    if (valueSpan) {
      const labelText = previewInfinity ? persistentOpt.label : typeof ratioOverride === 'number' ? effortLabels?.[effort] : ''
      const tint = showPersistent ? pal.high : resolveEffortColor(effort, pct, accent)
      const rawValText = String(valueSpan.textContent || '').trim().toLowerCase()
      const persistentLabelLower = String(persistentOpt?.label || 'Persistent').trim().toLowerCase()
      const showInfinityPrefix = persistentActive && (rawValText === persistentLabelLower || rawValText === 'persistent')
      const valueState = phase === 'hold' ? 'hold' : showInfinityPrefix ? '1' : ''
      const valueKey = `${persistentActive ? 'persistent' : effort}|${valueState}|${labelText}|${tint ?? ''}`
      if (parts.lastValueKey !== valueKey) {
        parts.lastValueKey = valueKey
        if (labelText) valueSpan.textContent = labelText
        if (valueState) valueSpan.setAttribute(PERSISTENT_VALUE_ATTR, valueState)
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
  let locked = false
  let unsubDirectory = null
  let clickListenerBound = false
  let scanTimer = null
  let scanTimerLate = null
  let gesture = null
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
      }
      return activeBindings
    } catch {
      return null
    }
  }

  function paintSelection(widget, valueSpan, info, motion) {
    const regular = trackEffortsFor(info)
    paintWidget(widget, valueSpan, regular, sliderIndexFor(info, regular), undefined,
      info.effortLabels, { ...persistentPaintOptions(info), ...motion })
  }

  // The RPC and the saved projection can settle on either side of the last frame.
  // Ignore only the starting stop's ready echo in this menu, never a rejection or a new selection.
  function afterInfinityClick(parts, info) {
    const toggle = parts.infinityClick
    if (!toggle || !info) return info
    if (parts.directory === activeBindings?.directory && parts.modelKey === modelKey(info) &&
        info.persistentEffort && info.efforts.includes(toggle.to)) {
      if (info.pendingEffort === toggle.to) return info
      if (info.ready && info.currentEffort === toggle.from) return { ...info, currentEffort: toggle.to }
    }
    parts.infinityClick = null
    return info
  }

  function validateGesture() {
    const d = gesture
    if (!d) return false
    const latest = afterInfinityClick(d.widget._parts, extractCurrentModelAndEfforts(activeBindings?.directory))
    if (!disposed && d.widget.isConnected && !locked && activeBindings?.directory === d.directory &&
        latest && modelKey(latest) === modelKey(d.info) && latest.currentEffort === d.info.currentEffort &&
        latest.efforts.length === d.info.efforts.length && latest.efforts.every((id, i) => id === d.info.efforts[i])) return true
    d.cancel(latest)
    return false
  }

  function bindEffortGestures(widget, row) {
    const parts = widget._parts
    const { track, persistentBtn } = parts
    const doc = widget.ownerDocument
    function editableInfo() {
      if (gesture || !widget.isConnected || !activeBindings || locked) return null
      return afterInfinityClick(parts, extractCurrentModelAndEfforts(activeBindings.directory))
    }

    function commit(info, next, click) {
      if (!next) return
      // One write, regardless of how many regular stops the thumb travelled over.
      clearScanTimers()
      const selection = { ...info, currentEffort: next }
      const persistent = isPersistentEffort(next)
      rememberRegularEffort(persistent ? info : selection)
      const merged = widget.getAttribute('data-infinity-phase') === 'merged'
      paintSelection(widget, findValueSpan(row), selection, {
        duration: merged ? 0 : persistent || click ? EFFORT_GLIDE_MS : EFFORT_SNAP_MS,
        split: click === 'rail' && parts.reach === 1 && isPersistentEffort(info.currentEffort),
      })
      parts.infinityClick = click === 'infinity' ? { from: info.currentEffort, to: next } : null
      syncTriggerBadge(selection)
      if (next !== info.currentEffort) {
        void activeBindings.select({ provider: info.provider, model: info.model, reasoningEffort: next })
      }
    }

    persistentBtn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const info = editableInfo()
      if (!info?.persistentEffort) return
      const next = resolvePersistentToggleTarget({ ...info, previousEffort: effortBeforePersistent.get(modelKey(info)) })
      commit(info, next, 'infinity')
    })

    track.addEventListener('keydown', (e) => {
      const info = editableInfo()
      if (!info || e.altKey || e.ctrlKey || e.metaKey) return
      const regular = trackEffortsFor(info)
      const stops = info.persistentEffort ? [...regular, info.persistentEffort] : regular
      const index = resolveEffortIndex(stops, info.currentEffort)
      let next
      switch (e.key) {
        case 'Home': next = 0; break
        case 'End': next = stops.length - 1; break
        case 'ArrowLeft': case 'ArrowDown': next = index - 1; break
        case 'ArrowRight': case 'ArrowUp': next = index + 1; break
        default: return
      }
      e.preventDefault()
      e.stopPropagation()
      if (next !== index && stops[next]) commit(info, stops[next])
    })

    function release(d) {
      gesture = null
      clearTimeout(d.timer)
      widget.removeAttribute('data-dragging')
      doc.removeEventListener('keydown', onEscape, true)
      doc.defaultView?.removeEventListener?.('blur', cancelDrag)
      try { track.releasePointerCapture?.(d.pointerId) } catch { /* already released */ }
    }

    function cancelDrag() {
      if (gesture?.widget === widget) gesture.cancel()
    }
    parts.cancelDrag = cancelDrag

    function onEscape(e) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      cancelDrag()
    }

    function preview(d, phase, duration = 0) {
      // Unwind the contact while the pointer is over the end stop; resume direct tracking on the rail.
      const split = !phase && d.ratio === 1 && Boolean(d.phase) && (widget.hasAttribute('data-joined') || parts.reach === 1)
      d.phase = phase
      const idx = effortIndexFromRatio(d.regular, d.ratio)
      paintWidget(widget, d.valueSpan, d.regular, idx, d.ratio, d.info.effortLabels,
        { ...persistentPaintOptions(d.info), phase, split, duration: split ? EFFORT_GLIDE_MS : duration })
    }

    function previewAt(e) {
      const d = gesture
      if (d?.widget !== widget || e.pointerId !== d.pointerId) return
      const { left, top, width, height } = d.rect
      const scale = height / TRACK_HEIGHT
      // A stationary press (including small hand jitter) must leave the glide origin intact.
      if (d.ratio === null) {
        if (Math.abs(e.clientX - d.startX) < 3 * scale) return
        widget.setAttribute('data-dragging', '1')
      }
      // Enter just before the button edge. Allow 5px of jitter once charging.
      const near = d.info.persistentEffort && e.clientX >= left + width + (INFINITY_GAP - 4 - (d.phase ? 5 : 0)) * scale &&
        Math.abs(e.clientY - top - height / 2) <= 33 * scale
      if (near) {
        if (d.phase) return
        d.ratio = 1
        preview(d, 'pull', INFINITY_PULL_MS)
        d.timer = setTimeout(() => {
          if (gesture !== d || !validateGesture()) return
          preview(d, 'hold')
          d.timer = setTimeout(() => {
            if (gesture === d && validateGesture()) preview(d, 'merged', INFINITY_MERGE_MS)
          }, INFINITY_HOLD_MS)
        }, INFINITY_PULL_MS)
        return
      }
      const ratio = effortPointerRatio(e.clientX, d.rect, d.grip)
      if (!d.phase && ratio === d.ratio) return
      if (d.phase) clearTimeout(d.timer)
      d.ratio = ratio
      preview(d, null)
    }

    track.addEventListener('pointerdown', (e) => {
      if (e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return
      const info = editableInfo()
      if (!info) return
      e.preventDefault()
      e.stopPropagation()
      cancelEffortGlide(parts)
      const rect = track.getBoundingClientRect()
      parts.railSpan = Math.max(0, rect.width * TRACK_HEIGHT / (rect.height || TRACK_HEIGHT) - EFFORT_KNOB.size)
      const valueSpan = findValueSpan(row)
      const originalLabel = valueSpan?.textContent
      const d = gesture = {
        widget, rect, info, valueSpan, regular: trackEffortsFor(info),
        pointerId: e.pointerId, directory: activeBindings.directory,
        startX: e.clientX, ratio: null,
        grip: parts.reach ? 0 : effortGripOffset(e.clientX, rect, parts.position),
        cancel(latest) {
          release(d)
          cancelEffortGlide(parts)
          if (valueSpan) valueSpan.textContent = latest?.effortLabels[latest.currentEffort] ?? originalLabel
          paintSelection(widget, valueSpan, latest || info)
        },
      }
      doc.addEventListener('keydown', onEscape, true)
      doc.defaultView?.addEventListener?.('blur', cancelDrag)
      track.focus?.({ preventScroll: true })
      try { track.setPointerCapture?.(e.pointerId) } catch { cancelDrag(); return }
    })
    track.addEventListener('pointermove', previewAt)
    track.addEventListener('pointerup', (e) => {
      const d = gesture
      if (d?.widget !== widget || d.pointerId !== e.pointerId || !validateGesture()) return
      const dragged = d.ratio !== null
      if (dragged) previewAt(e)
      const ratio = d.ratio ?? effortPointerRatio(e.clientX, d.rect)
      const next = d.phase === 'merged' ? d.info.persistentEffort : d.regular[effortIndexFromRatio(d.regular, ratio)]
      release(d)
      // An early release during the stroke must also restore the title if the effort didn't change.
      if (d.valueSpan) d.valueSpan.textContent = d.info.effortLabels[next]
      commit(d.info, next, dragged ? undefined : 'rail')
    })
    for (const type of ['pointercancel', 'lostpointercapture']) {
      track.addEventListener(type, (e) => { if (gesture?.pointerId === e.pointerId) cancelDrag() })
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
    const nextEl = row.nextElementSibling
    let widget = nextEl && nextEl.classList?.contains(WIDGET_CLASS) ? nextEl : null
    if (!widget) {
      row.parentElement.querySelectorAll(`.${WIDGET_CLASS}`).forEach(removeEffortWidget)
      widget = buildStarfieldWidget()
      row.insertAdjacentElement('afterend', widget)

      widget.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation() })
      widget.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation() })

      const parent = row.parentElement
      if (typeof MutationObserver === 'function' && parent) {
        const obs = new MutationObserver(() => {
          if (!row.isConnected) {
            removeEffortWidget(widget)
            obs.disconnect()
          }
        })
        obs.observe(parent, { childList: true })
      }

      bindEffortGestures(widget, row)
    }

    const parts = widget._parts
    const { track, persistentBtn } = parts
    track.tabIndex = locked ? -1 : 0
    track.setAttribute('aria-disabled', String(locked))
    persistentBtn.disabled = locked
    if (gesture?.widget === widget) return
    // A late projection or a rejected selection can also change the ∞ endpoint.
    // Animate that correction from the visible thumb, but never across models or sessions.
    const key = modelKey(info)
    const sameModel = parts.modelKey === key && parts.directory === bindings.directory
    if (!sameModel) cancelEffortGlide(parts)
    const display = afterInfinityClick(parts, info)
    parts.modelKey = key
    parts.directory = bindings.directory
    const crossesInfinity = sameModel && display.persistentEffort && (parts.reach > 0 || isPersistentEffort(display.currentEffort))
    paintSelection(widget, findValueSpan(row), display, { duration: crossesInfinity ? EFFORT_GLIDE_MS : 0 })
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
          if (gesture) validateGesture()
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
      // Current DSH supplies `locked` even when the directory comes from modelDirectories.
      const lockChanged = locked !== Boolean(props?.locked)
      locked = Boolean(props?.locked)
      if (props && props.directory && typeof props.select === 'function') {
        const directoryChanged = activeBindings?.directory !== props.directory
        bindDirectory(props.directory)
        activeBindings = { directory: props.directory, select: props.select }
        if (directoryChanged) scheduleScan()
      }
      if (gesture && (locked || activeBindings?.directory !== gesture.directory)) validateGesture()
      if (lockChanged) scheduleScan()
      return h(Inner, props)
    }
  }

  function syncTakeover() {
    if (disposed) return
    const enabled = effortStore.getSnapshot().enabled === true
    if (!enabled) {
      gesture?.cancel()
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
      locked = false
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
    gesture?.cancel()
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
