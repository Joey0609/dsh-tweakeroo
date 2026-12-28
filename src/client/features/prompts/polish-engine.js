// Clean-room Prompt Polish engine & original Composer UI for dsh-tweakeroo (MIT).
// - Default OFF (`enabled: false`): zero slot registrations, zero style tags, zero listeners.
// - Registers a native toolbar pill button in `conversation.input.right` + a floating
//   editable preview sheet in `conversation.input.overlay` with 3-style switching, Copy,
//   Regenerate, Apply-to-input, and one-click Undo.

import { apiOrigin, serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'

export const TWEAKEROO_PROMPT_POLISH_KEY = 'dsh-tweakeroo:prompt-polish'
export const PROMPT_POLISH_API = '/plugins/tweakeroo/prompt-polish'

const VALID_POLISH_STYLES = new Set(['concise', 'structured', 'engineering'])
const POLISH_STYLE_EL_ID = 'dsh-tweakeroo-prompt-polish-style'
const POLISH_GLOBAL_CLEANUP_KEY = '__dshTweakerooPromptPolishCleanup'

export const DEFAULT_PROMPT_POLISH_SETTINGS = Object.freeze({
  enabled: false,
  style: 'concise',
  provider: '',
  model: '',
  customInstruction: '',
})

function normalizePromptPolishSettings(parsed) {
  if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
  return {
    enabled: parsed.enabled === true,
    style: VALID_POLISH_STYLES.has(parsed.style) ? parsed.style : DEFAULT_PROMPT_POLISH_SETTINGS.style,
    provider: typeof parsed.provider === 'string' ? parsed.provider.trim() : '',
    model: typeof parsed.model === 'string' ? parsed.model.trim() : '',
    customInstruction: typeof parsed.customInstruction === 'string' ? parsed.customInstruction.slice(0, 800) : '',
  }
}

/**
 * Parse serialized prompt-polish preferences, falling back to defaults.
 */
export function parsePromptPolishSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
  try {
    return normalizePromptPolishSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
  }
}

export function createPromptPolishStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
    try {
      return parsePromptPolishSettings(storage.getItem(TWEAKEROO_PROMPT_POLISH_KEY))
    } catch {
      return { ...DEFAULT_PROMPT_POLISH_SETTINGS }
    }
  })()
  const listeners = new Set()
  let disposed = false

  const emit = () => {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function update(patch) {
    if (disposed || !patch || typeof patch !== 'object') return current
    const next = normalizePromptPolishSettings({ ...current, ...patch })
    if (JSON.stringify(next) === JSON.stringify(current)) return current
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_PROMPT_POLISH_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
    return current
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_PROMPT_POLISH_KEY) return
    const next = parsePromptPolishSettings(event.newValue)
    if (JSON.stringify(next) === JSON.stringify(current)) return
    current = next
    emit()
  }
  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => current,
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    update,
    dispose() {
      disposed = true
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

function injectPolishStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(POLISH_STYLE_EL_ID)) return
  const style = document.createElement('style')
  style.id = POLISH_STYLE_EL_ID
  style.textContent = `
@keyframes dsh-twk-polish-spin {
  to { transform: rotate(360deg); }
}
@keyframes dsh-twk-polish-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes dsh-twk-polish-pop {
  from { opacity: 0; transform: translateY(6px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.dsh-twk-polish-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24));
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease;
  white-space: nowrap;
}
.dsh-twk-polish-btn:hover:not(:disabled) {
  background: rgba(99, 102, 241, 0.12);
  border-color: rgba(99, 102, 241, 0.45);
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-twk-polish-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.dsh-twk-polish-spinner {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.6px solid currentColor;
  border-top-color: transparent;
  animation: dsh-twk-polish-spin 0.7s linear infinite;
}
.dsh-twk-polish-overlay {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 120;
  transform-origin: bottom center;
  animation: dsh-twk-polish-pop 160ms cubic-bezier(0.22, 1.2, 0.36, 1);
}
.dsh-twk-polish-sheet {
  width: 100%;
  box-sizing: border-box;
  border-radius: 12px;
  border: 1px solid rgba(99, 102, 241, 0.32);
  background: var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.96)));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(15, 23, 42, 0.16));
  overflow: hidden;
  color: var(--dsw-alias-label-primary, var(--ds-text-primary, inherit));
}
.dsh-twk-polish-shimmer {
  height: 12px;
  border-radius: 6px;
  background: linear-gradient(90deg, rgba(99,102,241,0.08) 25%, rgba(99,102,241,0.20) 50%, rgba(99,102,241,0.08) 75%);
  background-size: 200% 100%;
  animation: dsh-twk-polish-shimmer 1.3s ease-in-out infinite;
}
`
  document.head.appendChild(style)
}

function removePolishStyles() {
  if (typeof document === 'undefined') return
  const el = document.getElementById(POLISH_STYLE_EL_ID)
  if (el && el.parentNode) el.parentNode.removeChild(el)
}

export function SparkleIcon(R) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 13,
      height: 13,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      style: { flexShrink: 0 },
    },
    h('path', { d: 'M8 1.5L9.55 6.45L14.5 8L9.55 9.55L8 14.5L6.45 9.55L1.5 8L6.45 6.45L8 1.5Z' }),
  )
}

export function estimateDetectLength(inputSnap) {
  if (!inputSnap || typeof inputSnap.draft !== 'string') return null
  let len = inputSnap.draft.length
  if (Array.isArray(inputSnap.occurrences)) {
    for (const occ of inputSnap.occurrences) {
      if (typeof occ?.length === 'number' && occ.length > 1) {
        len -= (occ.length - 1)
      }
    }
  }
  if (inputSnap.phase === 'claimed' && typeof inputSnap.claim?.token === 'string') {
    const tokenLen = inputSnap.claim.token.trimEnd().length
    if (tokenLen > 1) {
      len -= (tokenLen - 1)
    }
  }
  return len >= 0 ? len : null
}

/**
 * Replace the entire composer draft as a single native undo step (PASTE_TAG)
 * via `inputActions.insertText`, falling back cleanly to `setDraft` when the
 * host lacks `insertText`, revision lags, or a quote chip shortens detectLength.
 */
export function replaceDraftUndoable(actions, inputSnap, nextText) {
  if (!actions || typeof nextText !== 'string') return false
  if (inputSnap?.phase && inputSnap.phase !== 'plain' && inputSnap.phase !== 'claimed') {
    return false
  }
  if (typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
    const captured = actions.captureInsertion()
    const revMatches = !inputSnap
      || typeof inputSnap.draftRev !== 'number'
      || typeof captured?.draftRev !== 'number'
      || inputSnap.draftRev === captured.draftRev
    const detectLen = estimateDetectLength(inputSnap)
    if (revMatches && detectLen !== null && captured && typeof captured.draftRev === 'number') {
      if (actions.insertText(nextText, { start: 0, end: detectLen, draftRev: captured.draftRev }) === true) {
        return true
      }
    }
  }
  if (typeof actions.setDraft === 'function') {
    actions.setDraft(nextText)
    return true
  }
  return false
}

function focusComposerForSession(sessionKey) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return
  try {
    const cards = document.querySelectorAll('[data-composer-session]')
    for (const card of cards) {
      if (card.getAttribute?.('data-composer-session') !== sessionKey) continue
      const inputEl = card.querySelector?.('[data-composer-input], [contenteditable="true"]')
      if (inputEl && typeof inputEl.focus === 'function') {
        inputEl.focus({ preventScroll: true })
        return
      }
    }
  } catch { /* ignore */ }
}

export function installPromptPolishEngine(ctx, polishStore, fetchFn) {
  if (typeof window !== 'undefined' && typeof window[POLISH_GLOBAL_CLEANUP_KEY] === 'function') {
    try { window[POLISH_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
    window[POLISH_GLOBAL_CLEANUP_KEY] = null
  }

  const slots = serviceOf(ctx, 'slots')
  const stateBySession = new Map() // sessionKey -> { phase, style, originalDraft, polished, modelLabel, elapsedMs, error, undoDraft, copied }
  const bridgesBySession = new Map() // sessionKey -> { getDraft, getInput, inputActions }
  const abortBySession = new Map() // sessionKey -> AbortController
  const uiListeners = new Set()
  let activeSessionKey = '__default__'
  let disposed = false
  let disposeOverlayReg = null
  let disposeToolbarReg = null

  const emitUi = () => {
    for (const fn of [...uiListeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  const getSessionState = (sessionKey) => {
    const key = sessionKey || '__default__'
    return stateBySession.get(key) || {
      phase: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
      style: polishStore.getSnapshot().style || 'concise',
      originalDraft: '',
      polished: '',
      modelLabel: '',
      elapsedMs: 0,
      error: '',
      undoDraft: '',
      copied: false,
    }
  }

  const setSessionState = (sessionKey, patch) => {
    const key = sessionKey || '__default__'
    const prev = getSessionState(key)
    stateBySession.set(key, { ...prev, ...patch })
    emitUi()
  }

  const cancelInFlight = (sessionKey) => {
    const key = sessionKey || '__default__'
    const ctrl = abortBySession.get(key)
    if (ctrl) {
      abortBySession.delete(key)
      try { ctrl.abort() } catch { /* ignore */ }
    }
  }

  async function requestPolish(sessionKey, styleOverride, explicitDraft) {
    const key = sessionKey || activeSessionKey || '__default__'
    const bridge = bridgesBySession.get(key)
    const curState = getSessionState(key)
    const liveDraft = typeof explicitDraft === 'string' && explicitDraft.trim() !== ''
      ? explicitDraft.trim()
      : (bridge?.getDraft?.() ?? '').trim()
    const sourceDraft = styleOverride && curState.originalDraft && curState.phase !== 'idle'
      ? curState.originalDraft
      : liveDraft

    if (!sourceDraft) return

    cancelInFlight(key)
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    if (ctrl) abortBySession.set(key, ctrl)

    const cfg = polishStore.getSnapshot()
    const targetStyle = VALID_POLISH_STYLES.has(styleOverride) ? styleOverride : (cfg.style || 'concise')
    setSessionState(key, {
      phase: 'loading',
      style: targetStyle,
      originalDraft: sourceDraft,
      error: '',
      copied: false,
    })

    const fetcher = typeof fetchFn === 'function'
      ? fetchFn
      : (typeof fetch === 'function' ? fetch : null)

    if (!fetcher) {
      setSessionState(key, { phase: 'error', error: t('polish.errorUnavailable') })
      return
    }

    try {
      const res = await fetcher(`${apiOrigin()}${PROMPT_POLISH_API}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: key === '__default__' ? undefined : key,
          draft: sourceDraft,
          style: targetStyle,
          provider: cfg.provider || undefined,
          model: cfg.model || undefined,
          customInstruction: cfg.customInstruction || undefined,
        }),
        ...(ctrl ? { signal: ctrl.signal } : {}),
      })
      const payload = await res.json().catch(() => null)
      if (abortBySession.get(key) === ctrl) abortBySession.delete(key)
      if (!res.ok || !payload || !payload.ok || typeof payload.polished !== 'string') {
        setSessionState(key, {
          phase: 'error',
          error: payload?.error || t('polish.errorGeneric'),
        })
        return
      }
      const modelLabel = payload.model?.model
        ? (payload.model.provider ? `${payload.model.provider}/${payload.model.model}` : payload.model.model)
        : ''
      setSessionState(key, {
        phase: 'ready',
        style: payload.style || targetStyle,
        polished: payload.polished,
        modelLabel,
        elapsedMs: Number(payload.elapsedMs) || 0,
        error: '',
        copied: false,
      })
    } catch (err) {
      if (abortBySession.get(key) === ctrl) abortBySession.delete(key)
      if (err && err.name === 'AbortError') {
        setSessionState(key, { phase: 'idle', error: '' })
        return
      }
      setSessionState(key, {
        phase: 'error',
        error: err instanceof Error ? err.message : t('polish.errorGeneric'),
      })
    }
  }

  function applyPolished(sessionKey, fallbackInputActions, fallbackInputSnap) {
    const key = sessionKey || '__default__'
    const st = getSessionState(key)
    const bridge = bridgesBySession.get(key)
    const actions = fallbackInputActions || bridge?.inputActions || null
    const inputSnap = fallbackInputSnap || bridge?.getInput?.() || null
    if (!st.polished || !actions) return
    const before = (typeof inputSnap?.draft === 'string' ? inputSnap.draft : bridge?.getDraft?.()) || st.originalDraft
    if (st.polished === before) {
      setSessionState(key, { phase: 'idle', undoDraft: '', copied: false })
      focusComposerForSession(key)
      return
    }
    if (!replaceDraftUndoable(actions, inputSnap, st.polished)) return
    setSessionState(key, {
      phase: 'idle',
      undoDraft: before,
      copied: false,
    })
    focusComposerForSession(key)
  }

  function undoPolished(sessionKey, fallbackInputActions, fallbackInputSnap) {
    const key = sessionKey || '__default__'
    const st = getSessionState(key)
    const bridge = bridgesBySession.get(key)
    const actions = fallbackInputActions || bridge?.inputActions || null
    const inputSnap = fallbackInputSnap || bridge?.getInput?.() || null
    if (!st.undoDraft || !actions) return
    if (!replaceDraftUndoable(actions, inputSnap, st.undoDraft)) return
    setSessionState(key, { undoDraft: '' })
    focusComposerForSession(key)
  }

  function closeSheet(sessionKey) {
    const key = sessionKey || '__default__'
    cancelInFlight(key)
    setSessionState(key, { phase: 'idle', error: '', copied: false })
  }

  async function copyPolished(sessionKey) {
    const key = sessionKey || '__default__'
    const st = getSessionState(key)
    if (!st.polished) return
    try {
      await navigator?.clipboard?.writeText?.(st.polished)
      setSessionState(key, { copied: true })
      setTimeout(() => {
        if (!disposed) setSessionState(key, { copied: false })
      }, 1500)
    } catch { /* ignore */ }
  }

  function createToolbarButtonComponent() {
    const R = React
    const h = R.createElement
    return function TweakerooPromptPolishToolbarButton(props) {
      useLocaleRevision(R)
      const sessionKey = props?.sessionId || activeSessionKey || '__default__'
      const inputSnap = typeof props?.useInput === 'function'
        ? props.useInput((s) => s)
        : null
      const liveDraft = typeof inputSnap?.draft === 'string'
        ? inputSnap.draft
        : (bridgesBySession.get(sessionKey)?.getDraft?.() || '')

      const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const bump = () => setRev((n) => n + 1)
          uiListeners.add(bump)
          return () => { uiListeners.delete(bump) }
        }, [])
      }

      const draftRef = R.useRef ? R.useRef(liveDraft) : { current: liveDraft }
      const inputSnapRef = R.useRef ? R.useRef(inputSnap) : { current: inputSnap }
      const prevDraftRef = R.useRef ? R.useRef({ sessionKey, draft: liveDraft }) : { current: { sessionKey, draft: liveDraft } }
      draftRef.current = liveDraft
      inputSnapRef.current = inputSnap
      activeSessionKey = sessionKey

      if (props?.inputActions || typeof props?.useInput === 'function') {
        const existing = bridgesBySession.get(sessionKey)
        bridgesBySession.set(sessionKey, {
          getDraft: () => draftRef.current || '',
          getInput: typeof props?.useInput === 'function'
            ? () => inputSnapRef.current || null
            : (existing?.getInput || (() => null)),
          inputActions: props?.inputActions || existing?.inputActions || null,
        })
      }

      // Clear undo chip once user submits, clears the composer draft, or natively Ctrl+Z reverts to undoDraft.
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const prev = prevDraftRef.current
          const sameSession = prev && prev.sessionKey === sessionKey
          const prevDraft = sameSession ? prev.draft : ''
          const hasNow = liveDraft.trim().length > 0
          const prevNonEmpty = sameSession && prevDraft.trim() !== ''
          prevDraftRef.current = { sessionKey, draft: liveDraft }
          const cur = getSessionState(sessionKey)
          if (
            cur.undoDraft &&
            sameSession &&
            ((prevNonEmpty && !hasNow) || (prevDraft !== cur.undoDraft && liveDraft === cur.undoDraft))
          ) {
            setSessionState(sessionKey, { undoDraft: '' })
          }
        }, [sessionKey, liveDraft])
      }

      if (polishStore.getSnapshot().enabled !== true) return null
      const st = getSessionState(sessionKey)
      const hasDraft = liveDraft.trim().length > 0
      const isLoading = st.phase === 'loading'

      return h(
        'span',
        { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
        st.undoDraft
          ? h(
            'button',
            {
              type: 'button',
              className: 'dsh-twk-polish-btn',
              title: t('polish.undoTooltip'),
              onMouseDown: (e) => { e.preventDefault() },
              onClick: (e) => {
                e.preventDefault()
                e.stopPropagation()
                undoPolished(sessionKey, props?.inputActions, inputSnapRef.current)
              },
            },
            t('polish.undo'),
          )
          : null,
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-twk-polish-btn',
            disabled: !isLoading && !hasDraft,
            title: t('polish.btnTooltip'),
            onMouseDown: (e) => { e.preventDefault() },
            onClick: (e) => {
              e.preventDefault()
              e.stopPropagation()
              if (isLoading) cancelInFlight(sessionKey)
              else void requestPolish(sessionKey, undefined, liveDraft)
            },
          },
          isLoading
            ? h('span', { className: 'dsh-twk-polish-spinner' })
            : SparkleIcon(R),
          h('span', null, isLoading ? t('polish.loadingShort') : t('polish.btnLabel')),
        ),
      )
    }
  }

  function renderPolishSheet(R, sessionKey, st, inputActions, inputSnap) {
    if (!R || typeof R.createElement !== 'function' || st.phase === 'idle') return null
    const h = R.createElement
    const styles = [
      { id: 'concise', label: t('polish.style.concise') },
      { id: 'structured', label: t('polish.style.structured') },
      { id: 'engineering', label: t('polish.style.engineering') },
    ]
    const latencyStr = st.elapsedMs > 0 ? `${(st.elapsedMs / 1000).toFixed(1)}s` : ''
    const metaLabel = [st.modelLabel, latencyStr].filter(Boolean).join(' · ')

    return h(
      'div',
      {
        className: 'dsh-twk-polish-sheet',
        'data-dsh-tweakeroo-polish-sheet': '1',
      },
      // Top accent strip
      h('div', {
        style: {
          height: 2,
          background: 'linear-gradient(90deg, #3b82f6, #6366f1, #06b6d4)',
        },
      }),
      // Header bar
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 12px',
            borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.16))',
            flexWrap: 'wrap',
          },
        },
        h(
          'div',
          { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
          h(
            'span',
            {
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12.5,
                fontWeight: 600,
                color: '#6366f1',
              },
            },
            SparkleIcon(R),
            t('polish.sheetTitle'),
          ),
          // 3-mode quick switcher
          h(
            'div',
            {
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                padding: 2,
                borderRadius: 7,
                background: 'rgba(128,128,128,0.10)',
              },
            },
            styles.map((item) => {
              const active = st.style === item.id
              return h(
                'button',
                {
                  key: item.id,
                  type: 'button',
                  disabled: st.phase === 'loading',
                  onClick: () => {
                    if (st.style !== item.id) void requestPolish(sessionKey, item.id)
                  },
                  style: {
                    padding: '2px 8px',
                    borderRadius: 5,
                    border: 'none',
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 400,
                    cursor: st.phase === 'loading' ? 'wait' : 'pointer',
                    background: active ? 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))' : 'transparent',
                    color: active ? 'var(--dsw-alias-label-primary, inherit)' : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  },
                },
                item.label,
              )
            }),
          ),
        ),
        h(
          'div',
          { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
          metaLabel
            ? h('span', { style: { fontSize: 11, opacity: 0.65 } }, metaLabel)
            : null,
          h(
            'button',
            {
              type: 'button',
              'aria-label': t('polish.close'),
              onClick: () => closeSheet(sessionKey),
              style: {
                width: 22,
                height: 22,
                borderRadius: 6,
                border: 'none',
                background: 'transparent',
                color: 'inherit',
                opacity: 0.65,
                cursor: 'pointer',
                fontSize: 15,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              },
            },
            '×',
          ),
        ),
      ),
      // Content area
      st.phase === 'loading'
        ? h(
          'div',
          { style: { padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 8 } },
          h('div', { className: 'dsh-twk-polish-shimmer', style: { width: '92%' } }),
          h('div', { className: 'dsh-twk-polish-shimmer', style: { width: '76%' } }),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 } },
            h('span', { style: { fontSize: 12, opacity: 0.72 } }, t('polish.loading')),
            h(
              'button',
              {
                type: 'button',
                onClick: () => closeSheet(sessionKey),
                style: {
                  padding: '3px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28))',
                  background: 'transparent',
                  color: 'inherit',
                  fontSize: 12,
                  cursor: 'pointer',
                },
              },
              t('polish.cancel'),
            ),
          ),
        )
        : (st.phase === 'error'
          ? h(
            'div',
            {
              style: {
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 12,
                color: '#dc2626',
              },
            },
            h('span', { style: { flex: 1, wordBreak: 'break-word' } }, st.error || t('polish.errorGeneric')),
            h(
              'button',
              {
                type: 'button',
                onClick: () => void requestPolish(sessionKey, st.style),
                style: {
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: '1px solid rgba(220,38,38,0.35)',
                  background: 'transparent',
                  color: '#dc2626',
                  fontSize: 12,
                  cursor: 'pointer',
                  flexShrink: 0,
                },
              },
              t('polish.retry'),
            ),
          )
          : h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h('textarea', {
              value: st.polished,
              rows: Math.min(9, Math.max(3, st.polished.split('\n').length + 1)),
              onChange: (e) => setSessionState(sessionKey, { polished: e.target.value }),
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 12px',
                border: 'none',
                outline: 'none',
                resize: 'vertical',
                background: 'transparent',
                color: 'inherit',
                fontFamily: 'inherit',
                fontSize: 13,
                lineHeight: 1.55,
              },
            }),
            // Footer actions
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 12px',
                  borderTop: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.14))',
                  background: 'rgba(128,128,128,0.04)',
                },
              },
              h(
                'div',
                { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => void requestPolish(sessionKey, st.style),
                    style: {
                      padding: '4px 10px',
                      borderRadius: 7,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.26))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 12,
                      cursor: 'pointer',
                    },
                  },
                  t('polish.regenerate'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => void copyPolished(sessionKey),
                    style: {
                      padding: '4px 10px',
                      borderRadius: 7,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.26))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 12,
                      cursor: 'pointer',
                    },
                  },
                  st.copied ? t('polish.copied') : t('polish.copy'),
                ),
                h(
                  'span',
                  { style: { fontSize: 11, opacity: 0.6, marginLeft: 4 } },
                  `${st.originalDraft.length} → ${st.polished.length}`,
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => applyPolished(sessionKey, inputActions, inputSnap),
                  style: {
                    padding: '5px 13px',
                    borderRadius: 7,
                    border: 'none',
                    background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  },
                },
                t('polish.apply'),
              ),
            ),
          )),
    )
  }

  function createOverlaySheetComponent() {
    const R = React
    const h = R.createElement
    return function TweakerooPromptPolishOverlay(props) {
      useLocaleRevision(R)
      const sessionKey = props?.sessionId || activeSessionKey || '__default__'
      const inputSnap = typeof props?.useInput === 'function' ? props.useInput((s) => s) : null
      const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const bump = () => setRev((n) => n + 1)
          uiListeners.add(bump)
          return () => { uiListeners.delete(bump) }
        }, [])
      }

      if (polishStore.getSnapshot().enabled !== true) return null
      const st = getSessionState(sessionKey)

      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          if (st.phase === 'idle' || typeof document === 'undefined') return
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              closeSheet(sessionKey)
            }
          }
          document.addEventListener('keydown', onKeyDown, true)
          return () => { document.removeEventListener('keydown', onKeyDown, true) }
        }, [sessionKey, st.phase])
      }

      if (st.phase === 'idle') return null
      return h(
        'div',
        { className: 'dsh-twk-polish-overlay' },
        renderPolishSheet(R, sessionKey, st, props?.inputActions, inputSnap),
      )
    }
  }

  function installOverlaySheet() {
    if (disposeOverlayReg || !slots || typeof slots.register !== 'function' || !React) return
    const Overlay = createOverlaySheetComponent()
    const registerNow = () => {
      try {
        return slots.register(
          {
            name: 'conversation.input.overlay',
            id: 'tweakeroo-prompt-polish-sheet',
            order: 20,
          },
          Overlay,
        )
      } catch {
        return () => {}
      }
    }
    if (typeof slots.inject === 'function') {
      disposeOverlayReg = slots.inject('conversation.input.overlay', registerNow)
    } else {
      disposeOverlayReg = registerNow()
    }
  }

  function uninstallOverlaySheet() {
    if (disposeOverlayReg) {
      const d = disposeOverlayReg
      disposeOverlayReg = null
      try { d() } catch { /* ignore */ }
    }
  }

  function installToolbarButton() {
    if (disposeToolbarReg || !slots || typeof slots.register !== 'function' || !React) return
    const Btn = createToolbarButtonComponent()
    const registerNow = () => {
      try {
        return slots.register(
          {
            name: 'conversation.input.right',
            id: 'tweakeroo-prompt-polish',
            order: 20,
          },
          Btn,
        )
      } catch {
        return () => {}
      }
    }
    if (typeof slots.inject === 'function') {
      disposeToolbarReg = slots.inject('conversation.input.right', registerNow)
    } else {
      disposeToolbarReg = registerNow()
    }
  }

  function uninstallToolbarButton() {
    if (disposeToolbarReg) {
      const d = disposeToolbarReg
      disposeToolbarReg = null
      try { d() } catch { /* ignore */ }
    }
  }

  function syncActive() {
    if (disposed) return
    const cfg = polishStore.getSnapshot()
    if (cfg.enabled) {
      injectPolishStyles()
      installOverlaySheet()
      installToolbarButton()
    } else {
      uninstallToolbarButton()
      uninstallOverlaySheet()
      for (const k of [...abortBySession.keys()]) cancelInFlight(k)
      stateBySession.clear()
      removePolishStyles()
    }
  }

  const unsubStore = polishStore.subscribe(syncActive)
  syncActive()

  const disposeAll = () => {
    if (disposed) return
    disposed = true
    unsubStore()
    uninstallToolbarButton()
    uninstallOverlaySheet()
    for (const k of [...abortBySession.keys()]) cancelInFlight(k)
    stateBySession.clear()
    bridgesBySession.clear()
    uiListeners.clear()
    removePolishStyles()
    if (typeof window !== 'undefined' && window[POLISH_GLOBAL_CLEANUP_KEY] === disposeAll) {
      window[POLISH_GLOBAL_CLEANUP_KEY] = null
    }
  }

  if (typeof window !== 'undefined') {
    window[POLISH_GLOBAL_CLEANUP_KEY] = disposeAll
  }

  return disposeAll
}
