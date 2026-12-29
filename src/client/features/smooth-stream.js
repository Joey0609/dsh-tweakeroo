// Standalone built-in smooth-streaming engine for dsh-tweakeroo.
// Assistant-step takeover and restoration: see THIRD_PARTY_NOTICES.md.
// - Adaptive rAF typewriter pacing on `conversation.chat.node` (`assistant-step`)
// - CSS Custom Highlight API logarithmic fade-in (zero DOM mutation)
// - Optional content growth animation; the host always owns the viewport
// - Per-reasoning-block disclosure and an interruptible closing transition
// - Default OFF (`enabled: false`): zero cost and zero slot swap until enabled.

import { isReactComponent, serviceOf } from '../core/services.js'
import { advanceRevealCount, advanceStreamFrame, streamBoundary } from './stream-pacing.js'

export { advanceRevealCount }

export const TWEAKEROO_SMOOTH_STREAM_KEY = 'dsh-tweakeroo:smooth-stream'

export const DEFAULT_SMOOTH_STREAM_SETTINGS = Object.freeze({
  enabled: false,
  logarithmicFade: true,
  controlScroll: true,
  thinkRunning: 'expanded',
  thinkSettled: 'collapsed',
  motionPreference: 'auto',
})

const FADE_BUCKETS = 12
const FADE_DURATION_MS = 280
const FADE_STYLE_ATTR = 'data-dsh-tweakeroo-fade-style'

function normalizeSmoothStreamSettings(p) {
  if (!p || typeof p !== 'object') return { ...DEFAULT_SMOOTH_STREAM_SETTINGS }
  return {
    enabled: p.enabled === true,
    logarithmicFade: typeof p.logarithmicFade === 'boolean'
      ? p.logarithmicFade
      : DEFAULT_SMOOTH_STREAM_SETTINGS.logarithmicFade,
    controlScroll: typeof p.controlScroll === 'boolean'
      ? p.controlScroll
      : DEFAULT_SMOOTH_STREAM_SETTINGS.controlScroll,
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

export const STREAM_FADE_CHARS = 18

export function streamFadeBucket(elapsed) {
  return Math.floor(Math.min(1, Math.max(0, elapsed / FADE_DURATION_MS)) * (FADE_BUCKETS - 1))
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

function findLastTextNode(root) {
  let node = root
  while (node) {
    if (node.nodeType === 3) {
      if (node.nodeValue?.trim()) return node
    } else if (node.lastChild && !node.matches?.('button, textarea, [aria-hidden="true"], style, script')) {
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

function useStreamMotion(preference, live) {
  const media = React.useMemo(() => live && preference === 'auto' && typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null, [live, preference])
  const [, refresh] = React.useState(0)
  React.useEffect(() => {
    if (!media) return
    const change = () => refresh(n => n + 1)
    media.addEventListener?.('change', change)
    return () => media.removeEventListener?.('change', change)
  }, [media])
  return live && preference !== 'force-reduced' && !media?.matches && typeof requestAnimationFrame === 'function'
}

function useStreamReveal(id, text, enabled) {
  const useCommit = React.useLayoutEffect ?? React.useEffect
  const [, refresh] = React.useState(0)
  const cursor = React.useMemo(() => ({ text: '', shown: 0, frame: null }), [id])
  // A correction or rewind is authoritative. Never animate stale positions into it.
  const reset = !enabled || (text !== cursor.text && !text.startsWith(cursor.text))
  const shown = reset ? text.length : !cursor.text ? streamBoundary(text, 1) : cursor.shown

  useCommit(() => {
    if (!enabled) return
    let clock = {}
    let last
    const tick = now => {
      cursor.frame = null
      const next = advanceStreamFrame(clock, cursor.shown, cursor.text, now - last)
      last = now
      if (next !== cursor.shown) {
        cursor.shown = next
        refresh(n => n + 1)
      }
      if (cursor.shown < cursor.text.length) cursor.frame = requestAnimationFrame(tick)
    }
    cursor.wake = () => {
      if (cursor.shown >= cursor.text.length) {
        if (cursor.frame !== null) cancelAnimationFrame(cursor.frame)
        cursor.frame = null
      } else if (cursor.frame === null) {
        clock = {}
        last = performance.now()
        cursor.frame = requestAnimationFrame(tick)
      }
    }
    return () => {
      if (cursor.frame !== null) cancelAnimationFrame(cursor.frame)
      cursor.frame = null
      cursor.wake = null
    }
  }, [cursor, enabled])

  // Publish committed props without restarting the loop on every network packet.
  useCommit(() => {
    if (reset || !cursor.text) cursor.shown = shown
    cursor.text = text
    cursor.wake?.()
  }, [cursor, text, enabled, reset, shown])
  return shown
}

const STREAM_GROWTH_MS = 145

// Keep a ceiling *between* commits, including while idle. Otherwise the host can
// follow the full new height before our resize callback rolls it back, making a
// layout change look like a reader scrolling up. A ceiling still allows the
// reasoning row to shrink naturally. Nothing here moves either scrollport.
export function createStreamGrowth(height, {
  visible, measure, limit, glide, release, now = () => globalThis.performance.now(),
}) {
  let live = true, disposed = false, cancel = null
  let observed = height, closeBy = 0
  limit(height)

  function stop() {
    const previous = cancel
    cancel = null
    previous?.()
  }
  function dispose() {
    if (disposed) return
    disposed = true
    stop()
    release()
  }
  function commit(next, active) {
    if (disposed) return
    if (active === undefined) {
      observed = next
      // A queued resize can predate the flush. During close, trust the current
      // layout so real image loads and line wraps still retarget the glide.
      if (!live && measure) next = measure()
    } else {
      // Allow one additional glide for late layout, never a rolling timeout.
      if (live && !active) closeBy = now() + 2 * STREAM_GROWTH_MS
      live = active
      // A rebound to the last observed size won't trigger another resize,
      // even across a brief tool flush. max-height still allows natural shrink.
      if (live) next = Math.max(next, observed)
    }
    if (next !== height) {
      const from = cancel ? Math.min(height, visible()) : height
      stop()
      height = next
      limit(next)
      const duration = live ? STREAM_GROWTH_MS : Math.min(STREAM_GROWTH_MS, closeBy - now())
      if (next - from >= 0.5 && duration > 0) {
        const abort = glide(from, next, () => {
          if (cancel !== abort) return
          cancel = null
          // Finish may precede resize delivery. Reconcile before unmasking.
          if (!live) commit(measure?.() ?? height, false)
        }, duration)
        cancel = abort
      }
    }
    if (!live && !cancel) dispose()
  }
  return { commit, dispose }
}

function streamMotionReduced(root, preference) {
  return preference === 'force-reduced' || (preference === 'auto'
    && root?.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

function useStreamGrowth(outer, inner, id, tailId, active, motion) {
  const useCommit = React.useLayoutEffect ?? React.useEffect
  const growth = React.useRef(null)
  useCommit(() => () => growth.current?.dispose(), [id])
  useCommit(() => {
    if (!active && !growth.current) return
    const box = outer.current
    const body = inner.current
    if (!box?.animate || !body || typeof ResizeObserver !== 'function' || streamMotionReduced(body, motion)) {
      growth.current?.dispose()
      return
    }
    // Measure on entry, handoff and final reconciliation, never per token.
    const measure = () => body.getBoundingClientRect().height
    if (growth.current) {
      growth.current.commit(measure(), active)
      return
    }
    const observer = new ResizeObserver(([entry]) => controller.commit(entry.contentRect.height))
    box.style.display = 'flow-root'
    box.style.overflowY = 'clip'
    const controller = createStreamGrowth(measure(), {
      measure,
      visible: () => box.getBoundingClientRect().height,
      limit: height => { box.style.maxHeight = `${height}px` },
      glide(from, to, finish, duration) {
        let animation
        try {
          animation = box.animate({ maxHeight: [`${from}px`, `${to}px`] },
            { duration, easing: 'cubic-bezier(.2,.75,.3,1)', fill: 'backwards' })
        } catch { return null }
        animation.onfinish = animation.oncancel = finish
        return () => {
          animation.onfinish = animation.oncancel = null
          animation.cancel()
        }
      },
      release() {
        observer.disconnect()
        box.style.maxHeight = box.style.overflowY = ''
        box.style.display = 'contents'
        growth.current = null
      },
    })
    growth.current = controller
    observer.observe(body)
  }, [outer, inner, id, tailId, active, motion])
}

// Share the CSS buckets, never their ranges. Each increment ages independently,
// even if a later packet replaces the native Markdown renderer's text node.
function useStreamFade(root, enabled, id, visible) {
  const useCommit = React.useLayoutEffect ?? React.useEffect
  const append = React.useRef(null)
  const prior = React.useRef(null)
  useCommit(() => {
    if (!enabled || !root.current || typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return
    ensureFadeStylesheet()
    let frame = null
    let spans = []
    function remove(span) {
      if (!span.name) return
      const group = CSS.highlights.get(span.name)
      if (group?.delete(span.range) && !group.size) CSS.highlights.delete(span.name)
    }
    function paint(now) {
      frame = null
      spans = spans.filter(span => {
        const age = now - span.start
        if (age >= FADE_DURATION_MS || !span.node.isConnected) { remove(span); return false }
        const name = `tweakeroo-fade-${streamFadeBucket(age)}`
        if (span.name !== name) {
          remove(span)
          span.name = name
          const group = CSS.highlights.get(name)
          if (group) group.add(span.range)
          else CSS.highlights.set(name, new Highlight(span.range))
        }
        return true
      })
      if (spans.length) frame = requestAnimationFrame(paint)
    }
    append.current = (text, previous) => {
      const delta = text.startsWith(previous) ? text.length - previous.length : 0
      const node = findLastTextNode(root.current)
      const value = node?.nodeValue || ''
      // Updating a live Text node can collapse its Ranges. Restore those offsets
      // only while the corresponding prefix is still present.
      spans = spans.filter(span => {
        if (!delta || !span.node.isConnected || span.node.nodeValue.slice(span.offset, span.end) !== span.piece) {
          remove(span)
          return false
        }
        if (span.node === node && span.range.collapsed) {
          span.range.setStart(node, span.offset)
          span.range.setEnd(node, span.end)
        }
        return true
      })
      if (!delta || !value || !text.slice(-128).includes(value.trimEnd().slice(-8))) return
      const offset = Math.max(0, value.length - Math.min(delta, STREAM_FADE_CHARS))
      const range = document.createRange()
      range.setStart(node, offset)
      range.setEnd(node, value.length)
      const start = performance.now()
      spans.push({ node, range, piece: value.slice(offset), offset, end: value.length, start })
      if (frame !== null) cancelAnimationFrame(frame)
      paint(start)
    }
    return () => {
      append.current = null
      if (frame !== null) cancelAnimationFrame(frame)
      spans.forEach(remove)
    }
  }, [root, enabled, id])
  useCommit(() => {
    const previous = prior.current?.id === id ? prior.current.visible : ''
    prior.current = { id, visible }
    if (visible !== previous) append.current?.(visible, previous)
  }, [visible, id])
}

function cancelThoughtFold(row) {
  const animation = row.animation
  if (!animation) return
  row.animation = null
  animation.onfinish = animation.oncancel = null
  animation.cancel()
}

// DisclosureRow unmounts the body as soon as its native state closes. Keep it
// mounted just for the exit, clipping this row down to its own header height.
// The markup is optional: unknown/hidden rows always fall back to native state.
function animateThoughtFold(root, row, count, motion, setExpanded) {
  if (!root || typeof setExpanded !== 'function' || streamMotionReduced(root, motion)) return false
  const elements = root.querySelectorAll?.('[data-variant="think"]')
  const element = elements?.length === count && elements[row.index]
  if (!element?.animate) return false
  const header = element.querySelector('[data-disclosure-header]')
  const rect = element.getBoundingClientRect()
  // The same commit may flush unrevealed reasoning and start the reply. Fold
  // from what was visible inside our own growth box, not the flushed text.
  const box = root.parentElement
  const available = box?.style.maxHeight ? box.getBoundingClientRect().bottom - rect.top : Infinity
  const from = available < rect.height ? available : rect.height
  const to = header?.getBoundingClientRect().height
  if (!(to > 0 && from > to)) return false
  try {
    const animation = element.animate({ height: [`${from}px`, `${to}px`], overflow: ['clip', 'clip'] },
      { duration: 180, easing: 'cubic-bezier(.25,.75,.25,1)', fill: 'both' })
    row.animation = animation
    animation.onfinish = animation.oncancel = () => {
      if (row.animation === animation) setExpanded(false)
    }
    return true
  } catch { return false }
}

function useThoughtPolicy(nativeUseDisclosure, root, stepId, managed, count, thinking, prefs, motion) {
  const useCommit = React.useLayoutEffect ?? React.useEffect
  // DSH invokes the zero-argument Hook once per nonblank reasoning block, in
  // block order. Assign positions on commit (never during speculative renders).
  // A new row count refreshes the Hook prop on all memoized ReasoningRows.
  const rows = React.useMemo(() => [], [stepId, count])
  return React.useMemo(() => {
    if (typeof nativeUseDisclosure !== 'function') return nativeUseDisclosure
    return function usePolicyDisclosure() {
      const disclosure = nativeUseDisclosure()
      const { expanded, setExpanded, toggle } = disclosure
      const row = React.useRef({}).current
      useCommit(() => {
        const free = rows.indexOf(null)
        const index = free < 0 ? rows.length : free
        row.index = index
        rows[index] = row
        return () => { rows[index] = null }
      }, [rows])
      useCommit(() => () => cancelThoughtFold(row), [stepId])
      useCommit(() => {
        if (row.animation && (!expanded || motion === 'force-reduced')) {
          cancelThoughtFold(row)
          if (expanded && prefs.enabled) setExpanded(false)
        }
        // The assistant can still be running after this specific row is done.
        const phase = !managed ? null : thinking && row.index === count - 1 ? 'thinking' : 'finished'
        if (row.stepId === stepId && row.phase === phase) return
        row.stepId = stepId
        row.phase = phase
        if (!phase || typeof setExpanded !== 'function') return
        const open = (phase === 'thinking' ? prefs.thinkRunning : prefs.thinkSettled) === 'expanded'
        if (open) cancelThoughtFold(row)
        if (expanded === open || row.animation) return
        if (!open && animateThoughtFold(root.current, row, count, motion, setExpanded)) return
        setExpanded(open)
      }, [stepId, managed, count, thinking, prefs, motion, expanded, setExpanded])
      const onToggle = React.useCallback(() => {
        // A click during an automatic exit keeps this row open. Never let its
        // old completion callback close a subsequently reopened row.
        if (row.animation) return cancelThoughtFold(row)
        if (expanded && animateThoughtFold(root.current, row, count, motion, setExpanded)) return
        toggle()
      }, [row, root, count, motion, expanded, setExpanded, toggle])
      return { ...disclosure, toggle: onToggle }
    }
  }, [nativeUseDisclosure, rows, root, stepId, managed, count, thinking, prefs, motion])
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
    const isTextTail = (tailBlock?.kind === 'text' || tailBlock?.kind === 'reasoning') && typeof tailBlock.text === 'string'
    const ownsTail = props.groupPart === 'reasoning' ? tailBlock?.kind === 'reasoning'
      : props.groupPart === 'response' ? tailBlock?.kind === 'text' : true
    const streamMotion = useStreamMotion(prefs.motionPreference, prefs.enabled && streaming)
    const activeSmoothing = streamMotion && isTextTail && ownsTail
    const tailId = `${stepId}:${tailIndex}:${tailBlock?.kind}`
    const targetText = isTextTail ? tailBlock.text : ''
    // A packet can split a surrogate pair. Keep its leading half in the host data.
    const complete = activeSmoothing ? targetText.replace(/[\uD800-\uDBFF]$/, '') : targetText
    const shown = useStreamReveal(tailId, complete, activeSmoothing)
    const visible = targetText.slice(0, shown)
    const outerRef = React.useRef(null)
    const rootRef = React.useRef(null)
    const streamedStepRef = React.useRef(null)
    const foldMotion = !prefs.enabled || (streaming && !streamMotion) ? 'force-reduced' : prefs.motionPreference
    const fadeEnabled = activeSmoothing && prefs.logarithmicFade
    useStreamGrowth(outerRef, rootRef, stepId, tailId, activeSmoothing && prefs.controlScroll,
      prefs.controlScroll ? foldMotion : 'force-reduced')
    useStreamFade(rootRef, fadeEnabled, tailId, visible)

    // Match AssistantMarkdown: only a nonblank reasoning block at the *physical*
    // tail can be live, even when this seat renders just the reasoning group.
    const tailThought = tailBlock?.kind === 'reasoning' && /\S/.test(visible)
    const count = React.useMemo(() => {
      let n = tailThought ? 1 : 0
      for (let i = 0; i < tailIndex; i++) {
        if (blocks[i]?.kind === 'reasoning' && /\S/.test(blocks[i].text)) n++
      }
      return n
    }, [blocks, tailIndex, tailThought])
    const managed = prefs.enabled && props.groupPart !== 'response' && (streaming || streamedStepRef.current === stepId)
    React.useEffect(() => {
      if (!prefs.enabled || streamedStepRef.current !== stepId) streamedStepRef.current = null
      if (prefs.enabled && streaming) streamedStepRef.current = stepId
    }, [prefs.enabled, streaming, stepId])
    const nativeUseDisclosure = props?.useDisclosure
    const policyUseDisclosure = useThoughtPolicy(nativeUseDisclosure, rootRef, stepId, managed, count,
      streaming && tailThought, prefs, foldMotion)

    const effectiveProps = React.useMemo(() => {
      const withDisclosure = policyUseDisclosure === nativeUseDisclosure ? props
        : { ...props, useDisclosure: policyUseDisclosure }
      if (!activeSmoothing || shown >= targetText.length || !blocks) return withDisclosure
      const nextBlocks = blocks.slice()
      nextBlocks[tailIndex] = { ...tailBlock, text: visible }
      return {
        ...withDisclosure,
        node: {
          ...node,
          data: { ...data, blocks: nextBlocks },
        },
      }
    }, [props, activeSmoothing, blocks, tailIndex, tailBlock, targetText, shown, visible, node, data, nativeUseDisclosure, policyUseDisclosure])

    return h(
      'div',
      // The growth effect owns the box through the final batch, even when this
      // render switches to a tool/image or flushes all remaining text.
      { ref: outerRef, style: { display: 'contents' } },
      h('div', { ref: rootRef, className: fadeEnabled ? 'dsh-tweakeroo-smooth-scope' : undefined },
        h(Inner, effectiveProps)),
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
