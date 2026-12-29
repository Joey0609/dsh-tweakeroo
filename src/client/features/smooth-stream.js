// Standalone built-in smooth-streaming engine for dsh-tweakeroo.
// Assistant-step takeover and restoration: see THIRD_PARTY_NOTICES.md.
// - Adaptive rAF typewriter pacing on `conversation.chat.node` (`assistant-step`)
// - CSS Custom Highlight API logarithmic fade-in (zero DOM mutation)
// - Optional spring-damped bottom follow scroll (yields immediately when user scrolls up)
// - Thinking block running/settled fold control & reduced-motion preference
// - Default OFF (`enabled: false`): zero cost and zero slot swap until enabled.

import { isReactComponent, serviceOf } from '../core/services.js'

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

function normalizeSmoothStreamSettings(p) {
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
}

/**
 * Parse serialized smooth-stream preferences, falling back to defaults.
 */
export function parseSmoothStreamSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
  try {
    return normalizeSmoothStreamSettings(JSON.parse(raw))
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
    const next = normalizeSmoothStreamSettings({ ...current, ...patch })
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

export const STREAM_FADE_CHARS = 18

export function streamFadeBucket(elapsed) {
  return Math.floor(Math.min(1, elapsed / FADE_DURATION_MS) * (FADE_BUCKETS - 1))
}

export function streamFadeAlpha(bucket) {
  return Math.log1p(bucket / (FADE_BUCKETS - 1) * 9) / Math.log(10)
}

function ensureFadeStylesheet() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.head.querySelector(`style[${FADE_STYLE_ATTR}]`)) return
  const rules = []
  for (let i = 0; i < FADE_BUCKETS; i++) {
    // Logarithmic ease-out alpha curve for silky word emergence.
    const alphaPct = (streamFadeAlpha(i) * 100).toFixed(2)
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

function findLastTextNode(root) {
  let node = root
  while (node) {
    if (node.nodeType === 3) {
      if (node.nodeValue && node.nodeValue.length > 0) return node
    } else if (node.lastChild) {
      node = node.lastChild
      continue
    }
    while (node && node !== root && !node.previousSibling) {
      node = node.parentNode
    }
    if (!node || node === root) return null
    node = node.previousSibling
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
    // DSH's assistant-step contract uses running/settled/interrupted (0.3+).
    // Keep the old streaming spelling for compatibility.
    const streaming = data?.status === 'running' || data?.status === 'streaming'
    const stepId = JSON.stringify([props?.sessionId ?? '', node?.key ?? node?.id ?? '', props?.groupPart ?? ''])
    const tailIndex = blocks && blocks.length > 0 ? blocks.length - 1 : -1
    const tailBlock = tailIndex >= 0 ? blocks[tailIndex] : null
    const isTextTail = tailBlock && (tailBlock.kind === 'text' || tailBlock.kind === 'reasoning') && typeof tailBlock.text === 'string'
    const targetText = isTextTail ? tailBlock.text : ''

    const reduced = isMotionReduced(prefs.motionPreference)
    const activeSmoothing = prefs.enabled === true && !reduced && isTextTail && streaming

    const shownRef = React.useRef(targetText.length)
    const targetLenRef = React.useRef(targetText.length)
    const tailIdRef = React.useRef(`${stepId}:${tailIndex}`)
    const [, setTick] = React.useState(0)
    const rootRef = React.useRef(null)
    const scrollerRef = React.useRef(null)
    const rafRunningRef = React.useRef(false)
    const activeFadeBucketRef = React.useRef(-1)
    const streamedStepRef = React.useRef(null)
    const fadeStartRef = React.useRef(0)
    const fadeTextNodeRef = React.useRef(null)
    const fadeWakeRef = React.useRef(null)
    const lastFadeShownRef = React.useRef(-1)

    targetLenRef.current = targetText.length
    const currentTailId = `${stepId}:${tailIndex}`
    if (tailIdRef.current !== currentTailId) {
      tailIdRef.current = currentTailId
      shownRef.current = activeSmoothing ? 0 : targetText.length
      scrollerRef.current = null
    } else if (!activeSmoothing || targetText.length < shownRef.current) {
      shownRef.current = targetText.length
    }

    // 1. Adaptive rAF typewriter pacing (single continuous loop while catching up;
    //    caches scroll container to avoid getComputedStyle() per frame).
    const needsCatchUp = activeSmoothing && shownRef.current < targetText.length
    React.useEffect(() => {
      if (!needsCatchUp) return
      let rafId = 0
      let lastTs = performance.now()
      let lastRenderTs = 0
      rafRunningRef.current = true
      // Cap React re-renders to ~45fps on very long messages to keep Markdown/highlight snappy.
      const minFrameMs = targetLenRef.current > 4000 ? 28 : 16

      const step = (ts) => {
        const dt = ts - lastTs
        lastTs = ts
        const targetLen = targetLenRef.current
        const nextShown = advanceRevealCount(shownRef.current, targetLen, dt, prefs.preset)
        if (nextShown !== shownRef.current && (ts - lastRenderTs >= minFrameMs || nextShown >= targetLen)) {
          shownRef.current = nextShown
          lastRenderTs = ts
          setTick((n) => (n + 1) % 1000000)
        }
        if (prefs.controlScroll && rootRef.current) {
          let scroller = scrollerRef.current
          if (!scroller || !scroller.isConnected) {
            scroller = findScrollContainer(rootRef.current)
            scrollerRef.current = scroller
          }
          if (scroller) {
            const distFromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
            // Only glide if the user hasn't scrolled away (> 140px up).
            if (distFromBottom > 2 && distFromBottom < 140) {
              scroller.scrollTop += Math.max(1, distFromBottom * 0.25)
            }
          }
        }
        if (shownRef.current < targetLenRef.current) {
          rafId = requestAnimationFrame(step)
        } else {
          rafRunningRef.current = false
        }
      }

      rafId = requestAnimationFrame(step)
      return () => {
        rafRunningRef.current = false
        if (rafId) cancelAnimationFrame(rafId)
      }
    }, [needsCatchUp, prefs.preset, prefs.controlScroll])

    // 2. Logarithmic fade via CSS Custom Highlight API on tail text node.
    //    Single persistent rAF loop while streaming; wakes on reveal progress and
    //    goes idle after FADE_DURATION_MS without tearing down useEffect per tick.
    const fadeEnabled = activeSmoothing && prefs.logarithmicFade
    if (fadeEnabled && lastFadeShownRef.current !== shownRef.current) {
      lastFadeShownRef.current = shownRef.current
      fadeStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now()
      fadeTextNodeRef.current = null
      fadeWakeRef.current?.()
    } else if (!fadeEnabled) {
      lastFadeShownRef.current = -1
    }
    React.useEffect(() => {
      if (!fadeEnabled) return
      if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return
      const root = rootRef.current
      if (!root) return
      ensureFadeStylesheet()

      let rafId = 0
      let running = false
      const range = typeof document !== 'undefined' && document.createRange ? document.createRange() : null
      const clearPrevBucket = () => {
        if (activeFadeBucketRef.current >= 0) {
          try { CSS.highlights.delete(`tweakeroo-fade-${activeFadeBucketRef.current}`) } catch { /* ignore */ }
          activeFadeBucketRef.current = -1
        }
      }

      const animateFade = (ts) => {
        running = false
        let lastTextNode = fadeTextNodeRef.current
        if (!lastTextNode || !lastTextNode.isConnected) {
          lastTextNode = findLastTextNode(root)
          fadeTextNodeRef.current = lastTextNode
        }
        const len = lastTextNode?.nodeValue?.length || 0
        const fadeChars = Math.min(len, STREAM_FADE_CHARS)
        const elapsed = ts - fadeStartRef.current
        if (lastTextNode && fadeChars > 0 && elapsed < FADE_DURATION_MS && lastTextNode.isConnected) {
          const bucket = streamFadeBucket(elapsed)
          if (bucket !== activeFadeBucketRef.current) {
            clearPrevBucket()
            try {
              const r = range || document.createRange()
              r.setStart(lastTextNode, Math.max(0, len - fadeChars))
              r.setEnd(lastTextNode, len)
              CSS.highlights.set(`tweakeroo-fade-${bucket}`, new Highlight(r))
              activeFadeBucketRef.current = bucket
            } catch {
              // Ignore detached range errors.
            }
          }
          running = true
          rafId = requestAnimationFrame(animateFade)
        } else {
          clearPrevBucket()
        }
      }

      const wake = () => {
        if (!running) {
          running = true
          rafId = requestAnimationFrame(animateFade)
        }
      }
      fadeWakeRef.current = wake
      wake()
      return () => {
        fadeWakeRef.current = null
        if (rafId) cancelAnimationFrame(rafId)
        clearPrevBucket()
      }
    }, [fadeEnabled])

    // 3. Use the native per-reasoning-block disclosure Hook rather than clicking
    // DOM controls. The assistant renderer forwards it only to ReasoningRow
    // (including groupPart='reasoning'); tool/other disclosure controls are untouched.
    // A row may mount after streaming begins. Apply its preference once per phase
    // so later chunks and manual clicks never repeatedly force the same state.
    const phase = !prefs.enabled ? null
      : streaming ? 'running'
        : streamedStepRef.current === stepId ? 'settled' : null
    React.useEffect(() => {
      if (!prefs.enabled || streamedStepRef.current !== stepId) streamedStepRef.current = null
      if (prefs.enabled && streaming) streamedStepRef.current = stepId
    }, [prefs.enabled, streaming, stepId])
    const desired = phase === 'running' ? prefs.thinkRunning : prefs.thinkSettled
    const nativeUseDisclosure = props?.useDisclosure
    const policyUseDisclosure = React.useMemo(() => {
      if (typeof nativeUseDisclosure !== 'function') return nativeUseDisclosure
      return function usePolicyDisclosure() {
        const disclosure = nativeUseDisclosure()
        const applied = React.useRef(null)
        React.useEffect(() => {
          if (phase === null) {
            applied.current = null
            return
          }
          if (applied.current?.stepId === stepId && applied.current.phase === phase) return
          if (typeof disclosure?.setExpanded !== 'function') return
          applied.current = { stepId, phase }
          const open = desired === 'expanded'
          if (disclosure.expanded !== open) disclosure.setExpanded(open)
        }, [phase, stepId, desired, disclosure?.expanded, disclosure?.setExpanded])
        return disclosure
      }
    }, [nativeUseDisclosure, phase, stepId, desired])

    const effectiveProps = React.useMemo(() => {
      const withDisclosure = policyUseDisclosure === nativeUseDisclosure ? props
        : { ...props, useDisclosure: policyUseDisclosure }
      if (!activeSmoothing || shownRef.current >= targetText.length || !blocks) return withDisclosure
      const nextBlocks = blocks.slice()
      nextBlocks[tailIndex] = { ...tailBlock, text: targetText.slice(0, shownRef.current) }
      return {
        ...withDisclosure,
        node: {
          ...node,
          data: { ...data, blocks: nextBlocks },
        },
      }
    }, [props, activeSmoothing, blocks, tailIndex, tailBlock, targetText, shownRef.current, node, data, nativeUseDisclosure, policyUseDisclosure])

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
