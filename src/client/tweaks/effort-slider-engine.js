// Unified Reasoning Effort Slider engine combining:
// - Microqian2th/dsh-codex-effort-slider (classic blue-to-violet + starfield)
// - xiaobaga281/dsh-effort-mosaic (pixel mosaic particle wall, neon cloud capsule, aurora wave + superellipse nodes)
//
// Default OFF (`enabled: false`): zero slot swap, zero listeners, zero CSS injected.

import { serviceOf } from '../services.js'

export const TWEAKEROO_EFFORT_SLIDER_KEY = 'dsh-tweakeroo:effort-slider'

export const DEFAULT_EFFORT_SLIDER_SETTINGS = Object.freeze({
  enabled: false,
  style: 'codex',      // 'codex' | 'mosaic' | 'neon' | 'aurora'
  knobShape: 'pill',   // 'pill' | 'circle' | 'diamond'
  accent: 'violet',    // 'violet' | 'cyan' | 'pink' | 'amber'
  starfield: true,
})

const STYLE_ATTR = 'data-dsh-tweakeroo-effort-style'
const TRACK_ATTR = 'data-dsh-tweakeroo-effort-track'

const ACCENT_PALETTES = Object.freeze({
  violet: { low: '#2563eb', mid: '#4f46e5', high: '#7c3aed', glow: 'rgba(124, 58, 237, 0.45)', grad: 'linear-gradient(90deg, rgba(37,99,235,0.22) 0%, rgba(79,70,229,0.28) 52%, rgba(124,58,237,0.38) 100%)' },
  cyan: { low: '#0284c7', mid: '#0891b2', high: '#06b6d4', glow: 'rgba(6, 182, 212, 0.45)', grad: 'linear-gradient(90deg, rgba(2,132,199,0.22) 0%, rgba(8,145,178,0.28) 52%, rgba(6,182,212,0.38) 100%)' },
  pink: { low: '#6366f1', mid: '#a855f7', high: '#ec4899', glow: 'rgba(236, 72, 153, 0.45)', grad: 'linear-gradient(90deg, rgba(99,102,241,0.22) 0%, rgba(168,85,247,0.28) 52%, rgba(236,72,153,0.38) 100%)' },
  amber: { low: '#0ea5e9', mid: '#f59e0b', high: '#ea580c', glow: 'rgba(245, 158, 11, 0.45)', grad: 'linear-gradient(90deg, rgba(14,165,233,0.2) 0%, rgba(245,158,11,0.28) 52%, rgba(234,88,12,0.38) 100%)' },
})

const VALID_STYLES = new Set(['codex', 'mosaic', 'neon', 'aurora'])
const VALID_KNOBS = new Set(['pill', 'circle', 'diamond'])
const VALID_ACCENTS = new Set(['violet', 'cyan', 'pink', 'amber'])

export function parseEffortSliderSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object') return { ...DEFAULT_EFFORT_SLIDER_SETTINGS }
    return {
      enabled: p.enabled === true,
      style: VALID_STYLES.has(p.style) ? p.style : DEFAULT_EFFORT_SLIDER_SETTINGS.style,
      knobShape: VALID_KNOBS.has(p.knobShape) ? p.knobShape : DEFAULT_EFFORT_SLIDER_SETTINGS.knobShape,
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
  return s === 'off' || s === 'none' || s === 'disabled'
}

export function resolveEffortColor(effort, progress, accent = 'violet') {
  if (isOffEffort(effort)) return null
  const pal = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.violet
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0.5))
  if (t < 0.34) return pal.low
  if (t < 0.67) return pal.mid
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

function progressForIndex(index, total, effort) {
  if (isOffEffort(effort) || total <= 1) return isOffEffort(effort) ? 0 : 1
  return Math.max(0, Math.min(1, index / (total - 1)))
}

function ensureEffortStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.head.querySelector(`style[${STYLE_ATTR}]`)) return
  const style = document.createElement('style')
  style.setAttribute(STYLE_ATTR, '1')
  style.textContent = [
    '@keyframes dshTweakerooTwinkle { 0%, 100% { opacity: 0.28; transform: scale(0.82); } 50% { opacity: 0.96; transform: scale(1.25); } }',
    '@keyframes dshTweakerooDrift { 0% { transform: translate(0px, 0px) scale(1); opacity: 0.85; } 100% { transform: translate(-14px, -4px) scale(0.55); opacity: 0.12; } }',
    '@keyframes dshTweakerooAurora { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }',
    '@keyframes dshTweakerooNoteFloat { 0% { transform: translateY(4px) scale(0.8); opacity: 0; } 35% { opacity: 0.9; } 100% { transform: translateY(-9px) translateX(4px) scale(1.05); opacity: 0; } }',
    `[${TRACK_ATTR}="1"] { position: relative !important; overflow: hidden !important; touch-action: none; user-select: none; }`,
    `[${TRACK_ATTR}="1"] > *:not(.dsh-tweakeroo-effort-bg) { position: relative; z-index: 1; }`,
    '.dsh-tweakeroo-effort-bg { position: absolute; inset: 2px; border-radius: 7px; pointer-events: none; overflow: hidden; z-index: 0; }',
    '.dsh-tweakeroo-effort-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 7px; transition: width 190ms cubic-bezier(0.32, 1.35, 0.56, 1), opacity 160ms ease, box-shadow 200ms ease; }',
    '.dsh-tweakeroo-effort-stars, .dsh-tweakeroo-effort-fx { position: absolute; inset: 0; pointer-events: none; transition: opacity 220ms ease; }',
    '.dsh-tweakeroo-effort-star { position: absolute; width: 2.5px; height: 2.5px; border-radius: 50%; background: rgba(255, 255, 255, 0.92); box-shadow: 0 0 4px rgba(196, 181, 253, 0.95); animation: dshTweakerooTwinkle 1.8s ease-in-out infinite; }',
    // Pixel mosaic tiles: dense near right edge (knob), drifting left
    '.dsh-tweakeroo-mosaic-tile { position: absolute; width: 4px; height: 4px; border-radius: 1px; background: currentColor; animation: dshTweakerooDrift 2.1s ease-out infinite alternate; }',
    // Neon cloud layers
    '.dsh-tweakeroo-neon-cloud { position: absolute; border-radius: 999px; filter: blur(6px); opacity: 0.55; }',
    // Aurora wave + superellipse nodes + notes
    '.dsh-tweakeroo-aurora-wave { position: absolute; inset: 0; background: linear-gradient(110deg, rgba(37,99,235,0.28), rgba(16,185,129,0.32), rgba(124,58,237,0.38), rgba(236,72,153,0.3)); background-size: 240% 240%; animation: dshTweakerooAurora 3.4s ease infinite; }',
    '.dsh-tweakeroo-tier-node { position: absolute; top: 50%; width: 5px; height: 5px; border-radius: 2px; transform: translate(-50%, -50%); background: rgba(128, 128, 128, 0.32); }',
    '.dsh-tweakeroo-aurora-note { position: absolute; font-size: 10px; line-height: 1; color: rgba(255,255,255,0.9); text-shadow: 0 0 5px rgba(124,58,237,0.8); animation: dshTweakerooNoteFloat 2.2s ease-out infinite; }',
    // Knob thumb indicator at fill edge
    '.dsh-tweakeroo-effort-knob { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); background: rgba(255,255,255,0.92); box-shadow: 0 0 6px rgba(0,0,0,0.22); transition: transform 160ms ease, opacity 160ms ease; }',
    '.dsh-tweakeroo-effort-knob[data-shape="pill"] { width: 4px; height: 14px; border-radius: 999px; }',
    '.dsh-tweakeroo-effort-knob[data-shape="circle"] { width: 10px; height: 10px; border-radius: 50%; }',
    '.dsh-tweakeroo-effort-knob[data-shape="diamond"] { width: 8px; height: 8px; border-radius: 2px; transform: translateY(-50%) rotate(45deg); }',
  ].join('\n')
  document.head.appendChild(style)
}

function removeEffortStyles() {
  if (typeof document === 'undefined') return
  document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove())
  document.querySelectorAll('.dsh-tweakeroo-effort-bg').forEach((el) => el.remove())
  document.querySelectorAll(`[${TRACK_ATTR}]`).forEach((el) => el.removeAttribute(TRACK_ATTR))
}

function extractCurrentModelAndEfforts(directory) {
  const snap = directory?.getSnapshot?.()
  if (!snap || typeof snap !== 'object') return null
  const sel = snap.selection ?? snap.current ?? snap.selected
  if (!sel || !sel.provider || !sel.model) return null

  const providers = Array.isArray(snap.providers) ? snap.providers : (Array.isArray(snap.catalog?.providers) ? snap.catalog.providers : [])
  let efforts = null
  for (const p of providers) {
    if (p?.id !== sel.provider) continue
    const models = Array.isArray(p.models) ? p.models : []
    const m = models.find((item) => item?.id === sel.model)
    const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
    if (Array.isArray(rawEfforts) && rawEfforts.length > 1) {
      efforts = rawEfforts.map((e) => (typeof e === 'string' ? e : e?.id ?? e?.value ?? '')).filter(Boolean)
    }
    break
  }
  if (!efforts || efforts.length < 2) return null

  const currentEffort = sel.reasoningEffort ?? sel.effort ?? efforts[0]
  return { provider: sel.provider, model: sel.model, currentEffort, efforts }
}

function findEffortMenuRow() {
  const items = document.querySelectorAll('[role="menuitem"], button')
  for (const el of items) {
    const text = (el.textContent || '').trim()
    if (!text || text.length > 60) continue
    if (/^(推理等级|推理深度|思考等级|思考深度|Reasoning effort|Thinking effort|Effort)/i.test(text)) {
      return el
    }
  }
  return null
}

function findValueSpan(row) {
  const spans = [...row.querySelectorAll('span')].filter((s) => !s.closest('.dsh-tweakeroo-effort-bg') && (s.textContent || '').trim() !== '')
  if (spans.length < 2) return null
  return spans[spans.length - 1]
}

const STAR_COORDS = [
  { left: '18%', top: '26%', delay: '0s' },
  { left: '34%', top: '68%', delay: '0.4s' },
  { left: '52%', top: '22%', delay: '0.85s' },
  { left: '67%', top: '72%', delay: '0.2s' },
  { left: '79%', top: '32%', delay: '1.1s' },
  { left: '90%', top: '62%', delay: '0.6s' },
]

const MOSAIC_COORDS = [
  { right: '10px', top: '18%', delay: '0s' },
  { right: '16px', top: '55%', delay: '0.3s' },
  { right: '24px', top: '30%', delay: '0.6s' },
  { right: '32px', top: '70%', delay: '0.9s' },
  { right: '44px', top: '24%', delay: '0.45s' },
  { right: '56px', top: '62%', delay: '1.1s' },
  { right: '70px', top: '40%', delay: '0.75s' },
]

function buildFxLayer(styleMode, pal, effortsCount) {
  const frag = document.createDocumentFragment()
  if (styleMode === 'mosaic') {
    for (const c of MOSAIC_COORDS) {
      const tile = document.createElement('span')
      tile.className = 'dsh-tweakeroo-mosaic-tile'
      tile.style.right = c.right
      tile.style.top = c.top
      tile.style.color = pal.high
      tile.style.animationDelay = c.delay
      frag.appendChild(tile)
    }
  } else if (styleMode === 'neon') {
    const clouds = [
      { left: '10%', top: '-30%', w: '45%', h: '140%', bg: pal.low },
      { left: '38%', top: '-15%', w: '40%', h: '120%', bg: pal.mid },
      { left: '62%', top: '-25%', w: '42%', h: '130%', bg: pal.high },
    ]
    for (const c of clouds) {
      const cloud = document.createElement('span')
      cloud.className = 'dsh-tweakeroo-neon-cloud'
      cloud.style.left = c.left
      cloud.style.top = c.top
      cloud.style.width = c.w
      cloud.style.height = c.h
      cloud.style.background = c.bg
      frag.appendChild(cloud)
    }
    for (const s of STAR_COORDS) {
      const dot = document.createElement('span')
      dot.className = 'dsh-tweakeroo-effort-star'
      dot.style.left = s.left
      dot.style.top = s.top
      dot.style.animationDelay = s.delay
      frag.appendChild(dot)
    }
  } else if (styleMode === 'aurora') {
    const wave = document.createElement('div')
    wave.className = 'dsh-tweakeroo-aurora-wave'
    frag.appendChild(wave)
    const notes = [
      { left: '35%', top: '42%', ch: '♪', delay: '0s' },
      { left: '64%', top: '38%', ch: '♫', delay: '0.7s' },
      { left: '84%', top: '46%', ch: '♪', delay: '1.3s' },
    ]
    for (const n of notes) {
      const el = document.createElement('span')
      el.className = 'dsh-tweakeroo-aurora-note'
      el.style.left = n.left
      el.style.top = n.top
      el.style.animationDelay = n.delay
      el.textContent = n.ch
      frag.appendChild(el)
    }
  } else {
    for (const s of STAR_COORDS) {
      const dot = document.createElement('span')
      dot.className = 'dsh-tweakeroo-effort-star'
      dot.style.left = s.left
      dot.style.top = s.top
      dot.style.animationDelay = s.delay
      frag.appendChild(dot)
    }
  }
  return frag
}

export function installEffortSliderEngine(ctx, effortStore) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots || typeof slots.inject !== 'function' || typeof slots.entries !== 'function') {
    return () => {}
  }

  let disposed = false
  let restoreSwap = null
  let activeBindings = null
  let clickListenerBound = false
  let scanTimer = null

  function paintTrack(row, bg, fillEl, fxEl, knobEl, valueSpan, efforts, idx, ratioOverride) {
    const cfg = effortStore.getSnapshot()
    const pal = ACCENT_PALETTES[cfg.accent] ?? ACCENT_PALETTES.violet
    const effort = efforts[idx]
    const progress = typeof ratioOverride === 'number'
      ? Math.max(0, Math.min(1, ratioOverride))
      : progressForIndex(idx, efforts.length, effort)
    const isOff = isOffEffort(effort) && progress < 0.05
    const isTop = idx === efforts.length - 1 && !isOff

    fillEl.style.background = pal.grad
    fillEl.style.width = isOff ? '0%' : `${Math.max(10, Math.round(progress * 100))}%`
    fillEl.style.opacity = isOff ? '0' : '1'
    fillEl.style.boxShadow = isTop && cfg.starfield !== false ? `0 0 12px ${pal.glow}` : 'none'

    const modeKey = `${cfg.style}:${cfg.accent}:${efforts.length}`
    if (fxEl.getAttribute('data-fx-key') !== modeKey) {
      fxEl.setAttribute('data-fx-key', modeKey)
      fxEl.innerHTML = ''
      fxEl.appendChild(buildFxLayer(cfg.style, pal, efforts.length))
    }

    // Tier superellipse nodes for aurora style
    bg.querySelectorAll('.dsh-tweakeroo-tier-node').forEach((n) => n.remove())
    if (cfg.style === 'aurora' && efforts.length > 1) {
      for (let i = 0; i < efforts.length; i++) {
        const node = document.createElement('span')
        node.className = 'dsh-tweakeroo-tier-node'
        node.style.left = `${Math.round((i / (efforts.length - 1)) * 88 + 6)}%`
        bg.appendChild(node)
      }
    }

    const showFx = cfg.starfield !== false && !isOff && (cfg.style === 'mosaic' || progress >= 0.6)
    fxEl.style.opacity = showFx ? '1' : '0'

    if (knobEl) {
      knobEl.setAttribute('data-shape', cfg.knobShape || 'pill')
      knobEl.style.opacity = isOff || cfg.style === 'codex' ? '0' : '0.92'
    }

    if (valueSpan) {
      const tint = resolveEffortColor(effort, progress, cfg.accent)
      valueSpan.style.color = tint ?? ''
      valueSpan.style.fontWeight = tint ? '600' : ''
    }
  }

  function enhanceOpenEffortRow() {
    scanTimer = null
    if (disposed || effortStore.getSnapshot().enabled !== true || !activeBindings) return
    const info = extractCurrentModelAndEfforts(activeBindings.directory)
    if (!info) return
    const row = findEffortMenuRow()
    if (!row) return

    ensureEffortStyles()
    const { efforts, currentEffort } = info
    const currentIdx = resolveEffortIndex(efforts, currentEffort)

    let bg = row.querySelector('.dsh-tweakeroo-effort-bg')
    let fillEl
    let fxEl
    let knobEl
    if (!bg) {
      row.setAttribute(TRACK_ATTR, '1')
      bg = document.createElement('div')
      bg.className = 'dsh-tweakeroo-effort-bg'
      fillEl = document.createElement('div')
      fillEl.className = 'dsh-tweakeroo-effort-fill'
      fxEl = document.createElement('div')
      fxEl.className = 'dsh-tweakeroo-effort-fx'
      knobEl = document.createElement('span')
      knobEl.className = 'dsh-tweakeroo-effort-knob'
      fillEl.appendChild(fxEl)
      fillEl.appendChild(knobEl)
      bg.appendChild(fillEl)
      row.insertBefore(bg, row.firstChild)

      let dragState = null
      row.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return
        if (activeBindings?.locked) return
        const latest = extractCurrentModelAndEfforts(activeBindings.directory)
        if (!latest) return
        const rect = row.getBoundingClientRect()
        dragState = {
          active: true,
          moved: false,
          pointerId: e.pointerId,
          startX: e.clientX,
          left: rect.left,
          width: Math.max(1, rect.width),
          info: latest,
          chosenIdx: resolveEffortIndex(latest.efforts, latest.currentEffort),
        }
      })
      row.addEventListener('pointermove', (e) => {
        if (!dragState || !dragState.active) return
        if (!dragState.moved) {
          if (Math.abs(e.clientX - dragState.startX) < 5) return
          dragState.moved = true
          try { row.setPointerCapture?.(dragState.pointerId) } catch { /* ignore */ }
          fillEl.style.transition = 'none'
        }
        const ratio = Math.max(0, Math.min(1, (e.clientX - dragState.left) / dragState.width))
        const nextIdx = effortIndexFromRatio(dragState.info.efforts, ratio)
        dragState.chosenIdx = nextIdx
        paintTrack(row, bg, fillEl, fxEl, knobEl, findValueSpan(row), dragState.info.efforts, nextIdx, ratio)
      })
      const finish = () => {
        if (!dragState || !dragState.active) return
        const d = dragState
        dragState = null
        if (!d.moved) return
        try { row.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
        fillEl.style.transition = 'width 190ms cubic-bezier(0.32, 1.35, 0.56, 1), opacity 160ms ease, box-shadow 200ms ease'
        const chosenEffort = d.info.efforts[d.chosenIdx]
        paintTrack(row, bg, fillEl, fxEl, knobEl, findValueSpan(row), d.info.efforts, d.chosenIdx)
        if (chosenEffort && chosenEffort !== d.info.currentEffort && typeof activeBindings?.select === 'function') {
          void activeBindings.select({
            provider: d.info.provider,
            model: d.info.model,
            reasoningEffort: chosenEffort,
          })
        }
        const swallowClick = (ev) => {
          ev.stopPropagation()
          ev.preventDefault()
        }
        row.addEventListener('click', swallowClick, { capture: true, once: true })
        setTimeout(() => row.removeEventListener('click', swallowClick, { capture: true }), 80)
      }
      row.addEventListener('pointerup', finish)
      row.addEventListener('pointercancel', finish)
    } else {
      fillEl = bg.querySelector('.dsh-tweakeroo-effort-fill')
      fxEl = bg.querySelector('.dsh-tweakeroo-effort-fx')
      knobEl = bg.querySelector('.dsh-tweakeroo-effort-knob')
    }

    if (fillEl && fxEl) {
      paintTrack(row, bg, fillEl, fxEl, knobEl, findValueSpan(row), efforts, currentIdx)
    }
  }

  function onDocClick() {
    if (disposed || effortStore.getSnapshot().enabled !== true) return
    if (scanTimer !== null) clearTimeout(scanTimer)
    scanTimer = setTimeout(enhanceOpenEffortRow, 45)
  }

  function createModelWrapper(Inner) {
    if (!React || typeof React.createElement !== 'function') return Inner
    const h = React.createElement
    return function TweakerooModelSelectWrapper(props) {
      if (props && props.directory && typeof props.select === 'function') {
        activeBindings = { directory: props.directory, select: props.select, locked: Boolean(props.locked) }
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
      if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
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
    if (restoreSwap) return
    const entries = slots.entries('conversation.input.model') || []
    const target = entries.find((entry) => typeof entry?.component === 'function')
    if (!target) return
    const originalComponent = target.component
    const wrapped = createModelWrapper(originalComponent)
    target.component = wrapped
    restoreSwap = () => {
      if (target.component === wrapped) target.component = originalComponent
    }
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
    if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
    if (restoreSwap) {
      const r = restoreSwap
      restoreSwap = null
      r()
    }
    activeBindings = null
    removeEffortStyles()
  }
}
