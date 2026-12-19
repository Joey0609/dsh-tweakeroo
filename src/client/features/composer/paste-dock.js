// Built-in Paste Dock engine for dsh-tweakeroo.
//
// - Default OFF (`enabled: false`): zero slot swap, zero listeners, zero DOM until enabled.
// - Integrates natively with DSH's Lexical composer (`conversation.composer.bar` -> `inputActions`
//   and `accessory` prop) so large plain-text pastes are saved to `~/.dsh/tweakeroo/paste/`
//   with auto-detected extension, inserted cleanly into Lexical without breaking editor state,
//   and displayed as native-feeling attachment cards inside the composer card.

import { apiPost, isReactComponent, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

export const TWEAKEROO_PASTE_DOCK_KEY = 'dsh-tweakeroo:paste-dock'
const PASTE_DOCK_API = '/plugins/tweakeroo/paste-dock'

export const DEFAULT_PASTE_DOCK_SETTINGS = Object.freeze({
  enabled: false,
  minChars: 800,
  minLines: 15,
  badgeFormat: 'at-path',
  submitMode: 'inline', // 'inline' (replace 【字段N】 with pasted text on submit) | 'file-path' (replace with 【字段N：filePath】)
})

function normalizePasteDockSettings(p) {
  if (!p || typeof p !== 'object') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
  const minChars = typeof p.minChars === 'number' && Number.isFinite(p.minChars) && p.minChars >= 50
    ? Math.round(p.minChars)
    : DEFAULT_PASTE_DOCK_SETTINGS.minChars
  const minLines = typeof p.minLines === 'number' && Number.isFinite(p.minLines) && p.minLines >= 2
    ? Math.round(p.minLines)
    : DEFAULT_PASTE_DOCK_SETTINGS.minLines
  return {
    enabled: p.enabled === true,
    minChars,
    minLines,
    badgeFormat: p.badgeFormat === 'bracket' ? 'bracket' : 'at-path',
    submitMode: p.submitMode === 'file-path' ? 'file-path' : 'inline',
  }
}

/**
 * Parse serialized paste-dock preferences, falling back to defaults.
 */
export function parsePasteDockSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
  try {
    return normalizePasteDockSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_PASTE_DOCK_SETTINGS }
  }
}

export function createPasteDockStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
    try {
      return parsePasteDockSettings(storage.getItem(TWEAKEROO_PASTE_DOCK_KEY))
    } catch {
      return { ...DEFAULT_PASTE_DOCK_SETTINGS }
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
    const next = normalizePasteDockSettings({ ...current, ...patch })
    const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_PASTE_DOCK_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_PASTE_DOCK_KEY) return
    const next = parsePasteDockSettings(event.newValue)
    const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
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

export function shouldInterceptPaste(text, settings) {
  if (!settings || settings.enabled !== true) return false
  if (typeof text !== 'string' || text.length === 0) return false
  const lines = text.split(/\r?\n/).length
  return text.length >= (settings.minChars ?? 800) || lines >= (settings.minLines ?? 15)
}

export function formatPasteBadge(item, badgeFormat) {
  if (badgeFormat === 'bracket') {
    return `[paste: ${item.filename} (${item.lines}L)]`
  }
  return `@${item.relPath}`
}

export function formatFieldPlaceholder(fieldIndex) {
  return `【字段${fieldIndex}】`
}

export function wrapKeyboardForSubmit(kb, onBeforeSubmit) {
  if (!kb || typeof kb.submit !== 'function') return kb
  // Lexical Enter/Ctrl+Enter handlers run inside an active editor update.
  // Calling inputActions.setDraft() there throws/defer the nested discrete
  // update, so the submit would read the unexpanded draft. Defer both the
  // expansion and the submit to the next microtask after that update commits.
  const submit = (target, mode, trigger) => {
    let updating = false
    try { updating = target?.editor?._updating === true } catch { /* ignore */ }
    if (updating) {
      queueMicrotask(() => {
        try { onBeforeSubmit?.() } catch { /* never block send */ }
        target.submit(mode, trigger)
      })
      return
    }
    try { onBeforeSubmit?.() } catch { /* never block send */ }
    return target.submit(mode, trigger)
  }
  if (typeof Proxy === 'function') {
    return new Proxy(kb, {
      get(target, prop) {
        if (prop === 'submit') {
          return (mode, trigger) => submit(target, mode, trigger)
        }
        const value = Reflect.get(target, prop, target)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
  }
  const wrapped = Object.create(kb)
  wrapped.submit = (mode, trigger) => submit(kb, mode, trigger)
  return wrapped
}

export function expandPastePlaceholders(draft, entries, submitMode = 'inline') {
  if (typeof draft !== 'string' || !Array.isArray(entries) || entries.length === 0) return draft
  const replacements = new Map()
  for (const entry of entries) {
    if (!entry || typeof entry.badge !== 'string' || entry.badge === '') continue
    if (!draft.includes(entry.badge)) continue
    const replacement = submitMode === 'file-path'
      ? `【字段${entry.fieldIndex ?? 1}：${entry.filePath || entry.relPath || entry.filename}】`
      : String(entry.text ?? '')
    replacements.set(entry.badge, replacement)
  }
  if (replacements.size === 0) return draft
  const pattern = [...replacements.keys()]
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  return draft.replace(new RegExp(pattern, 'g'), (match) => replacements.get(match))
}

/**
 * Expand paste placeholders immediately before a composer submit.
 *
 * The React `useInput` draft can lag one render behind the live Lexical
 * projection. A fast interjection (Ctrl/Cmd+Enter or queue-row Steer) can
 * therefore submit the placeholder `【字段N】` before React refreshes the
 * wrapper. Read `keyboard.snapshot.draft` synchronously when available and
 * only fall back to the React draft for older hosts.
 */
export function expandPasteDraftBeforeSubmit(keyboard, inputActions, fallbackDraft, entries, submitMode = 'inline') {
  let liveDraft = fallbackDraft
  try {
    const snapshotDraft = keyboard?.snapshot?.draft
    if (typeof snapshotDraft === 'string') liveDraft = snapshotDraft
  } catch { /* fall back to the React draft */ }
  const expanded = expandPastePlaceholders(liveDraft, entries, submitMode)
  if (expanded !== liveDraft && inputActions && typeof inputActions.setDraft === 'function') {
    inputActions.setDraft(expanded)
  }
  return expanded
}

function currentSessionCwd(ctx) {
  const sessions = serviceOf(ctx, 'sessions')
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || typeof byId !== 'object') return ''
  const active = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
  return typeof active?.cwd === 'string' ? active.cwd : ''
}

function isChatComposerTarget(target) {
  if (!target || typeof target.closest !== 'function') return null
  if (target.closest('[role="dialog"], [aria-modal="true"], [data-dsh-tweakeroo-paste-modal]')) return null
  const dshInput = target.closest('[data-composer-input]')
  if (dshInput) return dshInput
  if (target.tagName === 'TEXTAREA') return target
  const editable = target.closest('[contenteditable="true"]')
  if (editable) return editable
  return null
}

function setTextareaValue(el, nextValue, cursorPos) {
  const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
  if (proto && typeof proto.set === 'function') {
    proto.set.call(el, nextValue)
  } else {
    el.value = nextValue
  }
  if (typeof cursorPos === 'number' && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(cursorPos, cursorPos) } catch { /* ignore */ }
  }
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function insertTextFallback(composer, snippet) {
  if (!composer) return
  if (composer.tagName === 'TEXTAREA') {
    const start = composer.selectionStart ?? composer.value.length
    const end = composer.selectionEnd ?? composer.value.length
    const before = composer.value.slice(0, start)
    const after = composer.value.slice(end)
    const needsLeadSpace = before.length > 0 && !/\s$/.test(before)
    const inserted = `${needsLeadSpace ? ' ' : ''}${snippet} `
    const nextValue = `${before}${inserted}${after}`
    setTextareaValue(composer, nextValue, start + inserted.length)
    return
  }
  composer.focus()
  try {
    document.execCommand('insertText', false, `${snippet} `)
  } catch { /* ignore */ }
}

function replaceTextFallback(composer, badge, replacement) {
  if (!composer) return
  if (composer.tagName === 'TEXTAREA') {
    const val = composer.value || ''
    const idx = val.indexOf(badge)
    if (idx === -1) return
    const next = val.slice(0, idx) + replacement + val.slice(idx + badge.length)
    setTextareaValue(composer, next, idx + replacement.length)
  }
}

function formatCharCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function installPasteDockEngine(ctx, pasteStore) {
  if (typeof document === 'undefined' || !document.body) return () => {}

  // Singleton guard: if a previous instance leaked across hot-reload or failed sync,
  // tear down its paste listener and stray DOM nodes before installing this one.
  const win = typeof window !== 'undefined' ? window : null
  if (win && typeof win.__dshTweakerooPasteDockCleanup === 'function') {
    try { win.__dshTweakerooPasteDockCleanup() } catch { /* ignore */ }
  }
  try {
    for (const stale of document.querySelectorAll('[data-dsh-tweakeroo-paste-dock="1"]')) {
      if (!stale.parentElement?.className?.includes('accessory')) {
        stale.remove()
      }
    }
  } catch { /* ignore */ }

  const slots = serviceOf(ctx, 'slots')
  const MODAL_ATTR = 'data-dsh-tweakeroo-paste-modal'
  let disposed = false
  let listenerBound = false
  let restoreComposerSwap = null
  let activeComposerEl = null
  let modalEl = null
  let lastPasteText = ''
  let lastPasteAt = 0

  // Per-session entries & reactive bridge to DSH's Lexical InputBar
  const entriesBySession = new Map() // sessionKey -> Array<entry>
  const entryListeners = new Set()
  let activeBridge = null // { sessionKey, inputActions, getDraft }

  function emitEntries() {
    for (const fn of [...entryListeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function getEntries(sessionKey) {
    return entriesBySession.get(sessionKey) || []
  }

  function setEntries(sessionKey, nextList) {
    if (!nextList || nextList.length === 0) {
      entriesBySession.delete(sessionKey)
    } else {
      entriesBySession.set(sessionKey, nextList)
    }
    emitEntries()
  }

  function closeModal() {
    if (modalEl) {
      modalEl.remove()
      modalEl = null
    }
  }

  function insertIntoComposer(snippet, capturedSpan, composerEl) {
    const bridge = activeBridge
    if (bridge && bridge.inputActions) {
      const actions = bridge.inputActions
      const draft = typeof bridge.getDraft === 'function' ? bridge.getDraft() : ''
      const needsLeadSpace = draft.length > 0 && !/\s$/.test(draft)
      const textToInsert = `${needsLeadSpace ? ' ' : ''}${snippet} `
      if (typeof actions.insertText === 'function') {
        if (capturedSpan && actions.insertText(textToInsert, capturedSpan)) {
          return true
        }
        const freshSpan = typeof actions.captureInsertion === 'function' ? actions.captureInsertion() : null
        if (freshSpan && actions.insertText(textToInsert, freshSpan)) {
          return true
        }
      }
      if (typeof actions.setDraft === 'function') {
        actions.setDraft(`${draft}${textToInsert}`)
        return true
      }
    }
    insertTextFallback(composerEl || activeComposerEl, snippet)
    return false
  }

  function replaceBadgeInActiveComposer(sessionKey, badge, replacement) {
    const bridge = activeBridge
    if (bridge && (bridge.sessionKey || '__default__') !== sessionKey) return false
    if (bridge && bridge.inputActions && typeof bridge.inputActions.setDraft === 'function' && typeof bridge.getDraft === 'function') {
      const cur = bridge.getDraft()
      const idx = cur.indexOf(badge)
      if (idx !== -1) {
        const next = cur.slice(0, idx) + replacement + cur.slice(idx + badge.length)
        bridge.inputActions.setDraft(next)
        return true
      }
    }
    if (!bridge) {
      replaceTextFallback(activeComposerEl, badge, replacement)
    }
    return false
  }

  function removeEntry(sessionKey, entry) {
    if (!replaceBadgeInActiveComposer(sessionKey, `${entry.badge} `, '')) {
      replaceBadgeInActiveComposer(sessionKey, entry.badge, '')
    }
    setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
    void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
  }

  function openPreviewModal(sessionKey, entry) {
    closeModal()
    const overlay = document.createElement('div')
    overlay.setAttribute(MODAL_ATTR, '1')
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;',
      'background:rgba(0,0,0,0.42);backdrop-filter:blur(3px);padding:20px;',
    ].join('')
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal()
    })

    const panel = document.createElement('div')
    panel.style.cssText = [
      'width:min(680px, 92vw);max-height:80vh;display:flex;flex-direction:column;gap:10px;',
      'padding:16px;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,0.28);',
      'background:var(--dsw-alias-bg-layer-2, var(--ds-surface-card, #ffffff));',
      'color:var(--dsw-alias-label-primary, var(--ds-text-primary, inherit));',
      'border:1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.22)));',
    ].join('')

    const header = document.createElement('div')
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;'
    const title = document.createElement('div')
    title.style.cssText = 'font-size:14px;font-weight:600;'
    title.textContent = `${entry.filename} (${t('paste.meta', { chars: entry.chars, lines: entry.lines })})`
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.textContent = t('paste.close')
    closeBtn.style.cssText = 'padding:4px 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
    closeBtn.addEventListener('click', closeModal)
    header.appendChild(title)
    header.appendChild(closeBtn)

    const textarea = document.createElement('textarea')
    textarea.value = entry.text
    textarea.style.cssText = [
      'width:100%;height:320px;box-sizing:border-box;padding:10px;border-radius:8px;',
      'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;',
      'resize:vertical;color:inherit;background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08));',
      'border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));',
    ].join('')

    const footer = document.createElement('div')
    footer.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;'
    const pathInfo = document.createElement('span')
    pathInfo.style.cssText = 'font-size:11.5px;opacity:0.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
    pathInfo.textContent = entry.relPath

    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;gap:8px;'

    const expandBtn = document.createElement('button')
    expandBtn.type = 'button'
    expandBtn.textContent = t('paste.expand')
    expandBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
    expandBtn.addEventListener('click', () => {
      replaceBadgeInActiveComposer(sessionKey, entry.badge, textarea.value)
      setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
      void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
      closeModal()
    })

    const saveBtn = document.createElement('button')
    saveBtn.type = 'button'
    saveBtn.textContent = t('paste.save')
    saveBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:none;background:var(--ds-accent-primary, #2563eb);color:#fff;cursor:pointer;font-size:12px;font-weight:500;'
    saveBtn.addEventListener('click', async () => {
      const nextText = textarea.value
      const res = await apiPost(PASTE_DOCK_API, { action: 'update', filePath: entry.filePath, text: nextText })
      if (disposed) return
      if (res && res.ok && res.item) {
        const currentList = getEntries(sessionKey)
        if (currentList.some((item) => item.id === entry.id)) {
          const updated = currentList.map((item) =>
            item.id === entry.id
              ? {
                ...item,
                text: nextText,
                title: res.item.title || item.title,
                chars: res.item.chars,
                lines: res.item.lines,
                preview: res.item.preview,
              }
              : item,
          )
          setEntries(sessionKey, updated)
        }
        if (modalEl === overlay) closeModal()
      }
    })

    actions.appendChild(expandBtn)
    actions.appendChild(saveBtn)
    footer.appendChild(pathInfo)
    footer.appendChild(actions)

    panel.appendChild(header)
    panel.appendChild(textarea)
    panel.appendChild(footer)
    overlay.appendChild(panel)
    document.body.appendChild(overlay)
    modalEl = overlay
  }

  function renderDockReactElement(R, sessionKey, list) {
    if (!R || typeof R.createElement !== 'function' || !list || list.length === 0) return null
    const h = R.createElement
    return h(
      'div',
      {
        'data-dsh-tweakeroo-paste-dock': '1',
        style: {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          padding: 0,
          width: '100%',
          boxSizing: 'border-box',
        },
      },
      list.map((entry) =>
        h(
          'div',
          {
            key: entry.id,
            title: `${entry.filePath}\n${t('paste.meta', { chars: formatCharCount(entry.chars), lines: entry.lines })}\n${entry.preview || ''}`,
            onClick: () => openPreviewModal(sessionKey, entry),
            style: {
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              minWidth: 176,
              maxWidth: 248,
              padding: '8px 28px 8px 8px',
              borderRadius: 12,
              background: 'var(--dsw-alias-bg-layer-2, var(--ds-surface-card, rgba(128,128,128,0.08)))',
              border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.22)))',
              color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
              cursor: 'pointer',
              boxSizing: 'border-box',
            },
          },
          h(
            'div',
            {
              style: {
                width: 36,
                height: 36,
                borderRadius: 8,
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                color: 'var(--dsw-alias-text-secondary, currentColor)',
              },
            },
            h(
              'svg',
              {
                width: 18,
                height: 18,
                viewBox: '0 0 20 20',
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 1.6,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': 'true',
              },
              h('path', { d: 'M6.5 3.5H5a2 2 0 0 0-2 2v1.5M13.5 3.5H15a2 2 0 0 1 2 2v1.5M6.5 16.5H5a2 2 0 0 1-2-2V13M13.5 16.5H15a2 2 0 0 0 2-2V13' }),
              h('path', { d: 'M7.5 8h5M7.5 12h3.5' }),
            ),
          ),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 } },
            h(
              'div',
              {
                style: {
                  fontSize: 13,
                  fontWeight: 500,
                  lineHeight: '18px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                },
              },
              entry.title || entry.filename,
            ),
            h(
              'div',
              {
                style: {
                  fontSize: 11.5,
                  lineHeight: '16px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: 'var(--dsw-alias-text-secondary, rgba(128,128,128,0.85))',
                },
              },
              entry.fieldIndex
                ? `${t('paste.fieldName', { n: entry.fieldIndex })} · ${entry.ext && entry.ext !== 'txt' ? `.${entry.ext}` : t('paste.subtitle')}`
                : (entry.ext && entry.ext !== 'txt'
                  ? `${t('paste.subtitle')} · .${entry.ext}`
                  : t('paste.subtitle')),
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              'aria-label': t('paste.remove'),
              title: t('paste.remove'),
              onClick: (e) => {
                e.stopPropagation()
                removeEntry(sessionKey, entry)
              },
              style: {
                position: 'absolute',
                top: 6,
                right: 6,
                width: 18,
                height: 18,
                padding: 0,
                border: 'none',
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(115,115,125,0.72)',
                color: '#ffffff',
                fontSize: 12,
                lineHeight: 1,
                cursor: 'pointer',
              },
            },
            '×',
          ),
        ),
      ),
    )
  }

  function createComposerWrapper(Inner) {
    if (!React || typeof React.createElement !== 'function') return Inner
    const R = React
    const h = R.createElement
    return function TweakerooPasteDockComposerWrapper(props) {
      const sessionKey = props?.sessionId || '__default__'
      const draft = typeof props?.useInput === 'function'
        ? (props.useInput((s) => s?.draft) ?? '')
        : ''

      const [, setRev] = R.useState ? R.useState(0) : [0, () => {}]
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const bump = () => setRev((n) => n + 1)
          entryListeners.add(bump)
          return () => { entryListeners.delete(bump) }
        }, [])
      }

      const draftRef = R.useRef ? R.useRef(draft) : { current: draft }
      const prevDraftRef = R.useRef ? R.useRef(draft) : { current: draft }
      draftRef.current = draft

      if (props?.inputActions) {
        activeBridge = {
          sessionKey,
          inputActions: props.inputActions,
          getDraft: () => draftRef.current || '',
        }
      }

      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const prevNonEmpty = (prevDraftRef.current || '').trim() !== ''
          prevDraftRef.current = draft
          const list = getEntries(sessionKey)
          if (list.length > 0 && prevNonEmpty && draft.trim() === '') {
            setEntries(sessionKey, [])
          }
        }, [sessionKey, draft])
      }

      const wrappedKeyboard = typeof R.useMemo === 'function'
        ? R.useMemo(() => wrapKeyboardForSubmit(props?.keyboard, () => {
          const curList = getEntries(sessionKey)
          if (curList.length > 0) {
            const modeSetting = pasteStore.getSnapshot().submitMode
            const expanded = expandPasteDraftBeforeSubmit(
              props?.keyboard,
              props?.inputActions,
              draftRef.current || '',
              curList,
              modeSetting,
            )
            draftRef.current = expanded
          }
        }), [props?.keyboard, props?.inputActions, sessionKey])
        : props?.keyboard

      const list = pasteStore.getSnapshot().enabled === true ? getEntries(sessionKey) : []
      if (list.length === 0) {
        return h(Inner, wrappedKeyboard === props?.keyboard ? props : { ...props, keyboard: wrappedKeyboard })
      }

      const dockNode = renderDockReactElement(R, sessionKey, list)
      const combinedAccessory = props.accessory !== undefined && props.accessory !== null
        ? h(R.Fragment, null, props.accessory, dockNode)
        : dockNode
      return h(Inner, { ...props, keyboard: wrappedKeyboard, accessory: combinedAccessory })
    }
  }

  function installComposerWrapper() {
    if (restoreComposerSwap || !slots || typeof slots.entries !== 'function') return
    const entries = slots.entries('conversation.composer.bar') || []
    const target = entries.find((entry) => isReactComponent(entry?.component))
    if (!target) return
    const original = target.component
    const wrapped = createComposerWrapper(original)
    target.component = wrapped
    restoreComposerSwap = () => {
      if (target.component === wrapped) target.component = original
    }
  }

  function uninstallComposerWrapper() {
    if (restoreComposerSwap) {
      const r = restoreComposerSwap
      restoreComposerSwap = null
      r()
    }
    activeBridge = null
  }

  async function onPaste(event) {
    if (disposed) return
    if (event.__dshTweakerooPasteHandled) return
    const settings = pasteStore.getSnapshot()
    if (settings.enabled !== true) return
    const composer = isChatComposerTarget(event.target)
    if (!composer) return
    const cd = event.clipboardData
    if (!cd) return
    // Never intercept image/file pastes.
    if (cd.files && cd.files.length > 0) return
    const text = cd.getData('text/plain')
    if (!shouldInterceptPaste(text, settings)) return

    event.__dshTweakerooPasteHandled = true
    event.preventDefault()
    event.stopPropagation()
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation()
    }

    // Dedup rapid duplicate paste events (e.g. duplicate dispatch or accidental key-repeat).
    const now = Date.now()
    if (text === lastPasteText && now - lastPasteAt < 350) {
      return
    }
    lastPasteText = text
    lastPasteAt = now

    activeComposerEl = composer
    const capturedSpan = activeBridge?.inputActions?.captureInsertion?.() ?? null
    const startSessionKey = activeBridge?.sessionKey || null
    const sessionKey = startSessionKey || '__default__'
    const cwd = currentSessionCwd(ctx)
    const res = await apiPost(PASTE_DOCK_API, { action: 'save', text, cwd })
    const liveSessionKey = activeBridge?.sessionKey || null
    const switchedSession = Boolean(startSessionKey && liveSessionKey !== startSessionKey)
    if (disposed || switchedSession) {
      // Disposed or session changed while saving; delete the orphaned temp file and leave the new composer alone.
      if (res?.ok && res.item?.filePath) {
        void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: res.item.filePath })
      }
      return
    }
    const targetSessionKey = liveSessionKey || sessionKey
    if (!res || !res.ok || !res.item) {
      // Fallback: insert raw text if host save fails so the user never loses clipboard data.
      insertIntoComposer(text, capturedSpan, composer)
      return
    }
    const existing = getEntries(targetSessionKey)
    const usedIndices = new Set(existing.map((e) => e.fieldIndex).filter((n) => typeof n === 'number'))
    let fieldIndex = 1
    while (usedIndices.has(fieldIndex)) fieldIndex++
    const badge = formatFieldPlaceholder(fieldIndex)
    insertIntoComposer(badge, capturedSpan, composer)
    setEntries(targetSessionKey, [...existing, { ...res.item, fieldIndex, badge, text }])
  }

  function syncEnabled() {
    if (disposed) return
    const enabled = pasteStore.getSnapshot().enabled === true
    if (enabled) {
      installComposerWrapper()
      if (!listenerBound) {
        document.addEventListener('paste', onPaste, true)
        listenerBound = true
      }
    } else {
      uninstallComposerWrapper()
      if (listenerBound) {
        document.removeEventListener('paste', onPaste, true)
        listenerBound = false
      }
      entriesBySession.clear()
      emitEntries()
      closeModal()
    }
  }

  const unsubInject = slots && typeof slots.inject === 'function'
    ? slots.inject('conversation.composer.bar', () => {
      syncEnabled()
      return () => { uninstallComposerWrapper() }
    })
    : () => {}
  const offChanged = typeof ctx?.on === 'function'
    ? ctx.on('slots/changed', (key) => {
      if (key === 'conversation.composer.bar') syncEnabled()
    })
    : () => {}
  const unsub = pasteStore.subscribe(syncEnabled)
  syncEnabled()

  const cleanup = () => {
    if (disposed) return
    disposed = true
    if (win && win.__dshTweakerooPasteDockCleanup === cleanup) {
      try { delete win.__dshTweakerooPasteDockCleanup } catch { win.__dshTweakerooPasteDockCleanup = null }
    }
    unsub()
    if (typeof offChanged === 'function') offChanged()
    if (typeof unsubInject === 'function') unsubInject()
    uninstallComposerWrapper()
    if (listenerBound) {
      document.removeEventListener('paste', onPaste, true)
      listenerBound = false
    }
    entriesBySession.clear()
    entryListeners.clear()
    activeComposerEl = null
    closeModal()
  }
  if (win) win.__dshTweakerooPasteDockCleanup = cleanup
  return cleanup
}
