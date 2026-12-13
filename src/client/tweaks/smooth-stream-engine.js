// Standalone built-in smooth-streaming engine for dsh-tweakeroo.
// Inspired by dsh-smooth-stream & SpookySandwich/dsh-plugin-smooth-stream:
// - Adaptive rAF typewriter pacing on `conversation.chat.node` (`assistant-step`)
// - CSS Custom Highlight API logarithmic fade-in (zero DOM mutation)
// - Optional spring-damped bottom follow scroll (yields immediately when user scrolls up)
// - Thinking block running/settled fold control & reduced-motion preference
// - Default OFF (`enabled: false`): zero cost and zero slot swap until enabled.

import { isReactComponent, serviceOf } from '../services.js'

export const TWEAKEROO_SMOOTH_STREAM_KEY = 'dsh-tweakeroo:smooth-stream'

export const DEFAULT_SMOOTH_STREAM_SETTINGS = Object.freeze({
  enabled: false,
  preset: 'balanced',
  logarithmicFade: true,
  controlScroll: false,
  thinkRunning: 'expanded',
  thinkSettled: 'collapsed',
  motionPreference: 'auto',
})

const PRESET_CPS = Object.freeze({
  realtime: 240,
  balanced: 115,
  silky: 65,
})

const FADE_BUCKETS = 12
const FADE_DURATION_MS = 280
const FADE_STYLE_ATTR = 'data-dsh-tweakeroo-fade-style'

export function parseSmoothStreamSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
    return {
      enabled: p.enabled === true,
      preset: p.preset === 'realtime' || p.preset === 'balanced' || p.preset === 'silky'
        ? p.preset
        : DEFAULT_SMOOTH_STREAM_SETTINGS.preset,
      logarithmicFade: typeof p.logarithmicFade === 'boolean'
        ? p.logarithmicFade
        : DEFAULT_SMOOTH_STREAM_SETTINGS.logarithmicFade,
      controlScroll: p.controlScroll === true,
      thinkRunning: p.thinkRunning === 'collapsed' ? 'collapsed' : 'expanded',
      thinkSettled: p.thinkSettled === 'expanded' ? 'expanded' : 'collapsed',
      motionPreference: p.motionPreference === 'force-smooth' || p.motionPreference === 'force-reduced'
        ? p.motionPreference
        : 'auto',
    }
  } catch {
    return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
  }
}

export function createSmoothStreamStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
    try {
      return parseSmoothStreamSettings(storage.getItem(TWEAKEROO_SMOOTH_STREAM_KEY))
    } catch {
      return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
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
    const next = parseSmoothStreamSettings(JSON.stringify({ ...current, ...patch }))
    const changed = Object.keys(DEFAULT_SMOOTH_STREAM_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_SMOOTH_STREAM_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_SMOOTH_STREAM_KEY) return
    const next = parseSmoothStreamSettings(event.newValue)
    const changed = Object.keys(DEFAULT_SMOOTH_STREAM_SETTINGS).some((k) => next[k] !== current[k])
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

export function advanceRevealCount(shown, target, dtMs, preset) {
  if (shown >= target) return target
  const baseCps = PRESET_CPS[preset] ?? PRESET_CPS.balanced
  const backlog = target - shown
  // Adaptive catch-up pressure: smoothly accelerates when network chunks burst.
  const adaptiveCps = baseCps + Math.min(720, backlog * 2.4)
  const step = Math.max(1, Math.round((adaptiveCps * Math.min(50, Math.max(4, dtMs))) / 1000))
  return Math.min(target, shown + step)
}

function ensureFadeStylesheet() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.head.querySelector(`style[${FADE_STYLE_ATTR}]`)) return
  const rules = []
  for (let i = 0; i < FADE_BUCKETS; i++) {
    const t = i / (FADE_BUCKETS - 1)
    // Logarithmic ease-out alpha curve for silky word emergence.
    const alphaPct = (Math.log1p(t * 9) / Math.log(10) * 100).toFixed(2)
    rules.push(
      `.dsh-tweakeroo-smooth-scope::highlight(tweakeroo-fade-${i}), .dsh-tweakeroo-smooth-scope *::highlight(tweakeroo-fade-${i}) { color: color-mix(in srgb, currentColor ${alphaPct}%, transparent); }`,
    )
  }
  const style = document.createElement('style')
  style.setAttribute(FADE_STYLE_ATTR, '1')
  style.textContent = rules.join('\n')
  document.head.appendChild(style)
}

function removeFadeStylesheet() {
  if (typeof document === 'undefined' || !document.head) return
  document.head.querySelectorAll(`style[${FADE_STYLE_ATTR}]`).forEach((el) => el.remove())
  if (typeof CSS !== 'undefined' && CSS.highlights) {
    for (let i = 0; i < FADE_BUCKETS; i++) {
      try { CSS.highlights.delete(`tweakeroo-fade-${i}`) } catch { /* ignore */ }
    }
  }
}

function findScrollContainer(el) {
  let cur = el?.parentElement
  while (cur) {
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null
    if (style && /(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight + 8) {
      return cur
    }
    cur = cur.parentElement
  }
  return null
}

function isMotionReduced(preference) {
  if (preference === 'force-smooth') return false
  if (preference === 'force-reduced') return true
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
}

function createSmoothedAssistantWrapper(Inner, smoothStore) {
  if (!React || typeof React.createElement !== 'function') return Inner
  const h = React.createElement

  return function TweakerooSmoothedAssistantStep(props) {
    const prefs = typeof React.useSyncExternalStore === 'function'
      ? React.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
      : smoothStore.getSnapshot()

    const node = props?.node
    const data = node?.data
    const blocks = Array.isArray(data?.blocks) ? data.blocks : null
    const streaming = data?.status === 'streaming'
    const tailIndex = blocks && blocks.length > 0 ? blocks.length - 1 : -1
    const tailBlock = tailIndex >= 0 ? blocks[tailIndex] : null
    const isTextTail = tailBlock && (tailBlock.kind === 'text' || tailBlock.kind === 'reasoning') && typeof tailBlock.text === 'string'
    const targetText = isTextTail ? tailBlock.text : ''

    const reduced = isMotionReduced(prefs.motionPreference)
    const activeSmoothing = prefs.enabled === true && !reduced && isTextTail && streaming

    const shownRef = React.useRef(targetText.length)
    const tailIdRef = React.useRef(`${node?.id ?? ''}:${tailIndex}`)
    const [, setTick] = React.useState(0)
    const rootRef = React.useRef(null)
    const prevStreamingRef = React.useRef(streaming)

    const currentTailId = `${node?.id ?? ''}:${tailIndex}`
    if (tailIdRef.current !== currentTailId) {
      tailIdRef.current = currentTailId
      shownRef.current = activeSmoothing ? 0 : targetText.length
    } else if (!activeSmoothing || targetText.length < shownRef.current) {
      shownRef.current = targetText.length
    }

    // 1. Adaptive rAF typewriter pacing.
    React.useEffect(() => {
      if (!activeSmoothing || shownRef.current >= targetText.length) return
      let rafId = 0
      let lastTs = performance.now()

      const step = (ts) => {
        const dt = ts - lastTs
        lastTs = ts
        const nextShown = advanceRevealCount(shownRef.current, targetText.length, dt, prefs.preset)
        if (nextShown !== shownRef.current) {
          shownRef.current = nextShown
          setTick((n) => (n + 1) % 1000000)
        }
        if (prefs.controlScroll && rootRef.current) {
          const scroller = findScrollContainer(rootRef.current)
          if (scroller) {
            const distFromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
            // Only glide if the user hasn't scrolled away (> 140px up).
            if (distFromBottom > 2 && distFromBottom < 140) {
              scroller.scrollTop += Math.max(1, distFromBottom * 0.25)
            }
          }
        }
        if (shownRef.current < targetText.length) {
          rafId = requestAnimationFrame(step)
        }
      }

      rafId = requestAnimationFrame(step)
      return () => { if (rafId) cancelAnimationFrame(rafId) }
    }, [activeSmoothing, targetText, prefs.preset, prefs.controlScroll])

    // 2. Logarithmic fade via CSS Custom Highlight API on tail text node.
    React.useEffect(() => {
      if (!activeSmoothing || !prefs.logarithmicFade) return
      if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return
      const root = rootRef.current
      if (!root) return
      ensureFadeStylesheet()

      // Find the last non-empty text node inside the streamed block.
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      let lastTextNode = null
      let cur = walker.nextNode()
      while (cur) {
        if (cur.nodeValue && cur.nodeValue.length > 0) lastTextNode = cur
        cur = walker.nextNode()
      }
      if (!lastTextNode) return

      const len = lastTextNode.nodeValue.length
      const fadeChars = Math.min(len, 18)
      if (fadeChars <= 0) return

      const start = performance.now()
      let rafId = 0
      const animateFade = (ts) => {
        const elapsed = ts - start
        const progress = Math.min(1, elapsed / FADE_DURATION_MS)
        for (let b = 0; b < FADE_BUCKETS; b++) {
          try { CSS.highlights.delete(`tweakeroo-fade-${b}`) } catch { /* ignore */ }
        }
        if (progress < 1 && lastTextNode.isConnected) {
          const bucket = Math.min(FADE_BUCKETS - 1, Math.floor(progress * (FADE_BUCKETS - 1)))
          try {
            const range = document.createRange()
            range.setStart(lastTextNode, Math.max(0, len - fadeChars))
            range.setEnd(lastTextNode, len)
            CSS.highlights.set(`tweakeroo-fade-${bucket}`, new Highlight(range))
          } catch {
            // Ignore detached range errors.
          }
          rafId = requestAnimationFrame(animateFade)
        }
      }
      rafId = requestAnimationFrame(animateFade)
      return () => { if (rafId) cancelAnimationFrame(rafId) }
    }, [activeSmoothing, prefs.logarithmicFade, shownRef.current])

    // 3. Thinking disclosure fold policy on stream start/end.
    React.useEffect(() => {
      const wasStreaming = prevStreamingRef.current
      prevStreamingRef.current = streaming
      if (!prefs.enabled || !rootRef.current) return
      const desired = streaming
        ? (!wasStreaming ? prefs.thinkRunning : null)
        : (wasStreaming ? prefs.thinkSettled : null)
      if (!desired) return
      const triggers = rootRef.current.querySelectorAll('button[aria-expanded]')
      for (const btn of triggers) {
        const isExpanded = btn.getAttribute('aria-expanded') === 'true'
        if ((desired === 'expanded' && !isExpanded) || (desired === 'collapsed' && isExpanded)) {
          btn.click()
        }
      }
    }, [streaming, prefs.enabled, prefs.thinkRunning, prefs.thinkSettled])

    const effectiveProps = React.useMemo(() => {
      if (!activeSmoothing || shownRef.current >= targetText.length || !blocks) return props
      const nextBlocks = blocks.slice()
      nextBlocks[tailIndex] = { ...tailBlock, text: targetText.slice(0, shownRef.current) }
      return {
        ...props,
        node: {
          ...node,
          data: { ...data, blocks: nextBlocks },
        },
      }
    }, [props, activeSmoothing, blocks, tailIndex, tailBlock, targetText, shownRef.current, node, data])

    return h(
      'div',
      { ref: rootRef, className: prefs.logarithmicFade ? 'dsh-tweakeroo-smooth-scope' : undefined },
      h(Inner, effectiveProps),
    )
  }
}

export function installSmoothStreamEngine(ctx, smoothStore) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots || typeof slots.inject !== 'function' || typeof slots.entries !== 'function') {
    return () => {}
  }

  let disposed = false
  let restoreSwap = null

  function syncTakeover() {
    if (disposed) return
    const enabled = smoothStore.getSnapshot().enabled === true
    if (!enabled) {
      if (restoreSwap) {
        const r = restoreSwap
        restoreSwap = null
        r()
      }
      removeFadeStylesheet()
      return
    }
    if (restoreSwap) return
    const entries = slots.entries('conversation.chat.node') || []
    const target = entries.find((entry) => entry?.options?.key === 'assistant-step' && isReactComponent(entry.component))
    if (!target) return

    const originalComponent = target.component
    const wrappedComponent = createSmoothedAssistantWrapper(originalComponent, smoothStore)
    target.component = wrappedComponent
    restoreSwap = () => {
      if (target.component === wrappedComponent) {
        target.component = originalComponent
      }
    }
  }

  const unsubSlotInject = slots.inject('conversation.chat.node', () => {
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
      if (key === 'conversation.chat.node') syncTakeover()
    })
    : () => {}
  const unsubStore = smoothStore.subscribe(syncTakeover)
  syncTakeover()

  return () => {
    if (disposed) return
    disposed = true
    unsubStore()
    if (typeof offChanged === 'function') offChanged()
    if (typeof unsubSlotInject === 'function') unsubSlotInject()
    if (restoreSwap) {
      const r = restoreSwap
      restoreSwap = null
      r()
    }
    removeFadeStylesheet()
  }
}
