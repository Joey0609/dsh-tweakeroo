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
export const DSH_DRAFT_SUBMITTED_TAG = 'dsh-draft-submitted'
export const MAX_PASTE_BYTES = Math.floor(3.5 * 1024 * 1024)

export const DEFAULT_PASTE_DOCK_SETTINGS = Object.freeze({
  enabled: false,
  minChars: 800,
  minLines: 15,
  badgeFormat: 'at-path',
  submitMode: 'inline', // 'inline' (replace 【字段N】 with pasted text on submit) | 'file-path' (replace with ## "<first50>": <filePath>)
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

const sharedTextEncoder = typeof TextEncoder === 'function' ? new TextEncoder() : null

export function utf8ByteLength(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  if (sharedTextEncoder) {
    return sharedTextEncoder.encode(text).length
  }
  if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
    return Buffer.byteLength(text, 'utf8')
  }
  return text.length * 3
}

export function exceedsMaxPasteBytes(text, maxBytes = MAX_PASTE_BYTES) {
  if (typeof text !== 'string' || text.length === 0) return false
  // Every UTF-16 code unit maps to [1, 3] UTF-8 bytes (surrogate pairs: 2 units -> 4 bytes).
  if (text.length > maxBytes) return true
  if (text.length * 3 <= maxBytes) return false
  return utf8ByteLength(text) > maxBytes
}

export function isBusySubmitPhase(phase) {
  return phase === 'sending' || phase === 'submitting' || phase === 'adjudicating'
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

function collapsePreviewSnippet(raw, maxChars = 50) {
  if (typeof raw !== 'string' || raw.length === 0) return ''
  const trimmed = raw.trim()
  if (trimmed.length === 0) return ''
  let out = ''
  let count = 0
  let pendingSpace = false
  let truncated = false
  for (const ch of trimmed) {
    if (/\s/.test(ch)) {
      if (count > 0) pendingSpace = true
      continue
    }
    if (pendingSpace) {
      if (count >= maxChars) {
        truncated = true
        break
      }
      out += ' '
      count += 1
      pendingSpace = false
    }
    if (count >= maxChars) {
      truncated = true
      break
    }
    out += ch
    count += 1
  }
  return truncated ? `${out}...` : out
}

export function formatFilePathReplacement(entry) {
  const snippet = collapsePreviewSnippet(String(entry?.text ?? ''), 50)
    || collapsePreviewSnippet(String(entry?.title ?? entry?.filename ?? ''), 50)
  const escaped = snippet.replace(/"/g, '\\"')
  const filePath = entry?.filePath || entry?.relPath || entry?.filename || ''
  return `## "${escaped}": ${filePath}`
}

/**
 * Project a Lexical EditorState to DSH's detect-coordinate text (each atomic
 * chip/quote/command counts as one U+FFFC, paragraphs separated by '\n').
 */
export function readDetectTextFromEditorState(editorState) {
  if (!editorState || typeof editorState.toJSON !== 'function') return null
  try {
    const json = editorState.toJSON()
    const root = json?.root
    if (!root || !Array.isArray(root.children)) return null
    let detect = ''
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.type === 'reference-chip' || node.type === 'command-chip' || node.type === 'quote') {
        detect += '\uFFFC'
        return
      }
      if (node.type === 'linebreak') {
        detect += '\n'
        return
      }
      if (typeof node.text === 'string') {
        detect += node.text
        return
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child)
      }
    }
    root.children.forEach((block, idx) => {
      if (idx > 0) detect += '\n'
      walk(block)
    })
    return detect
  } catch {
    return null
  }
}

/**
 * Compute a single detect-coordinate replacement span for expanding a Paste Dock
 * card so `inputActions.insertText` applies it as one PASTE_TAG undo step while
 * preserving native DSH chips wherever possible.
 */
export function computeExpandEditSpan(detectText, badge, content, fallbackFullDraft) {
  const text = typeof content === 'string' ? content : ''
  if (typeof detectText !== 'string') return null
  if (badge) {
    const firstIdx = detectText.indexOf(badge)
    if (firstIdx !== -1) {
      const lastIdx = detectText.lastIndexOf(badge)
      const end = lastIdx + badge.length
      if (firstIdx === lastIdx) {
        return { start: firstIdx, end, text }
      }
      const middle = detectText.slice(firstIdx, end)
      if (!middle.includes('\uFFFC')) {
        return { start: firstIdx, end, text: middle.split(badge).join(text) }
      }
      const fullNext = expandEntryIntoDraft(
        typeof fallbackFullDraft === 'string' ? fallbackFullDraft : detectText,
        badge,
        text,
      )
      return { start: 0, end: detectText.length, text: fullNext }
    }
  }
  const appendText = detectText.length > 0 ? `\n\n${text}` : text
  return { start: detectText.length, end: detectText.length, text: appendText }
}

export function readLiveDraft(keyboard, fallbackDraft = '') {
  try {
    const snapshotDraft = keyboard?.snapshot?.draft
    if (typeof snapshotDraft === 'string') return snapshotDraft
  } catch { /* fall back to React draft */ }
  return typeof fallbackDraft === 'string' ? fallbackDraft : ''
}

export function wrapKeyboardForSubmit(kb, onBeforeSubmit, onAfterSubmit) {
  if (!kb || typeof kb.submit !== 'function') return kb
  const invokeSubmit = (target, mode, trigger) => {
    let token
    try {
      token = onBeforeSubmit?.(target, mode, trigger)
    } catch { /* never block send */ }
    const finish = (resolvedToken) => {
      if (resolvedToken && resolvedToken.skip === true) return undefined
      let result
      let caughtErr = null
      let threw = false
      try {
        result = target.submit(mode, trigger)
      } catch (err) {
        caughtErr = err
        threw = true
      }
      try {
        onAfterSubmit?.(resolvedToken, target, caughtErr)
      } catch { /* isolate */ }
      if (threw) throw caughtErr
      return result
    }
    if (token && typeof token.then === 'function') {
      return token.then(
        (resolved) => finish(resolved),
        () => finish(undefined),
      )
    }
    return finish(token)
  }
  // Lexical Enter/Ctrl+Enter handlers run inside an active editor update.
  // Calling inputActions.setDraft() there throws/defer the nested discrete
  // update, so the submit would read the unexpanded draft. Defer both the
  // expansion and the submit to the next microtask after that update commits.
  const submit = (target, mode, trigger) => {
    let updating = false
    try { updating = target?.editor?._updating === true } catch { /* ignore */ }
    if (updating) {
      queueMicrotask(() => {
        void invokeSubmit(target, mode, trigger)
      })
      return
    }
    return invokeSubmit(target, mode, trigger)
  }
  const wrappedSubmit = (mode, trigger) => submit(kb, mode, trigger)
  if (typeof Proxy === 'function') {
    const boundCache = new Map()
    return new Proxy(kb, {
      get(target, prop) {
        if (prop === 'submit') return wrappedSubmit
        const value = Reflect.get(target, prop, target)
        if (typeof value !== 'function') return value
        const cached = boundCache.get(prop)
        if (cached && cached.raw === value) return cached.bound
        const bound = value.bind(target)
        boundCache.set(prop, { raw: value, bound })
        return bound
      },
    })
  }
  const wrapped = Object.create(kb)
  wrapped.submit = wrappedSubmit
  return wrapped
}

export function expandPastePlaceholders(draft, entries, submitMode = 'inline') {
  if (typeof draft !== 'string' || !Array.isArray(entries) || entries.length === 0) return draft
  const replacements = new Map()
  const missing = []
  entries.forEach((entry, idx) => {
    if (!entry || typeof entry.badge !== 'string' || entry.badge === '') return
    const fieldNum = entry.fieldIndex ?? (idx + 1)
    const replacement = submitMode === 'file-path'
      ? formatFilePathReplacement(entry)
      : String(entry.text ?? '')
    if (draft.includes(entry.badge)) {
      replacements.set(entry.badge, replacement)
    } else {
      missing.push({ fieldNum, replacement })
    }
  })
  let body = draft
  if (replacements.size > 0) {
    const pattern = [...replacements.keys()]
      .sort((a, b) => b.length - a.length)
      .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|')
    body = draft.replace(new RegExp(pattern, 'g'), (match) => replacements.get(match))
  }
  if (missing.length === 0) return body
  missing.sort((a, b) => a.fieldNum - b.fieldNum)
  const header = missing
    .map((item) => `# Text${item.fieldNum} pasted by the user:\n${item.replacement}`)
    .join('\n')
  return `${header}\n# My request:\n\n${body}`
}

export function expandEntryIntoDraft(draft, badge, content) {
  const cur = typeof draft === 'string' ? draft : ''
  const text = String(content ?? '')
  if (typeof badge === 'string' && badge !== '' && cur.includes(badge)) {
    return cur.split(badge).join(text)
  }
  if (!cur) return text
  return `${cur}\n\n${text}`
}

export function resolveDraftClearAction(submitRecord, now = Date.now()) {
  if (!submitRecord || (now - submitRecord.at) >= 5000) {
    return { clearEntries: false, deleteFiles: false }
  }
  return {
    clearEntries: true,
    deleteFiles: submitRecord.mode !== 'file-path',
  }
}

function readTargetInputState(target) {
  try {
    if (target?.state && typeof target.state.getSnapshot === 'function') {
      return target.state.getSnapshot()
    }
    if (target?.snapshot && typeof target.snapshot === 'object') {
      return target.snapshot
    }
  } catch { /* ignore */ }
  return null
}

/**
 * Track a DSH submit using native Lexical `dsh-draft-submitted` tags and the
 * `SubmitMachine` phase lifecycle (`sending` / `submitting` / `adjudicating`).
 *
 * - Settling with `dsh-draft-submitted` (or busy -> idle with cleared draft)
 *   confirms a real submit success without relying on brittle timeout windows.
 * - Synchronous refusal or async failure (busy -> idle without commit) calls
 *   `onFailure` so callers can restore the pre-expanded draft and avoid retry
 *   duplication.
 */
export function trackPasteSubmitLifecycle(target, options = {}) {
  const {
    preDraft = '',
    expandedDraft = '',
    mode = 'inline',
    onSuccess,
    onFailure,
  } = options
  let settled = false
  let enteredBusy = false
  let hasNativeSignals = false
  let hasEditorListener = false
  let failMicrotaskQueued = false
  const unsubs = []

  const cleanup = () => {
    while (unsubs.length > 0) {
      const fn = unsubs.pop()
      try { fn?.() } catch { /* ignore */ }
    }
  }

  const succeed = () => {
    if (settled) return
    settled = true
    cleanup()
    try { onSuccess?.({ mode }) } catch { /* isolate */ }
  }

  const fail = (currentDraft) => {
    if (settled) return
    settled = true
    cleanup()
    const restoreDraft = typeof currentDraft === 'string'
      ? currentDraft === expandedDraft && expandedDraft !== preDraft
      : expandedDraft !== preDraft
    try { onFailure?.({ mode, preDraft, expandedDraft, restoreDraft }) } catch { /* isolate */ }
  }

  const observeState = (st) => {
    if (settled || !st || typeof st !== 'object') return
    if (isBusySubmitPhase(st.phase)) {
      enteredBusy = true
      return
    }
    if (enteredBusy && typeof st.phase === 'string') {
      if (typeof st.draft === 'string' && st.draft === '' && expandedDraft.trim() !== '') {
        succeed()
      } else if (typeof st.draft === 'string' && st.draft === expandedDraft) {
        fail(st.draft)
      } else if (hasEditorListener) {
        // DSH's DraftEditorRuntime notifies state subscribers from onEditorUpdate()
        // BEFORE later-registered editor update listeners receive `dsh-draft-submitted`.
        // For slash commands with retainSuffixOf (draft !== '' and draft !== expandedDraft),
        // defer failure to a microtask so the same synchronous commit's tag listener wins.
        if (!failMicrotaskQueued) {
          failMicrotaskQueued = true
          const snapshotDraft = st.draft
          queueMicrotask(() => {
            if (settled) return
            const latest = readTargetInputState(target)
            fail(latest?.draft ?? snapshotDraft)
          })
        }
      } else {
        fail(st.draft)
      }
    }
  }

  try {
    if (target?.editor && typeof target.editor.registerUpdateListener === 'function') {
      hasNativeSignals = true
      hasEditorListener = true
      const offEditor = target.editor.registerUpdateListener((payload) => {
        if (settled) return
        if (payload?.tags && typeof payload.tags.has === 'function' && payload.tags.has(DSH_DRAFT_SUBMITTED_TAG)) {
          succeed()
        }
      })
      if (typeof offEditor === 'function') unsubs.push(offEditor)
    }
  } catch { /* ignore */ }

  try {
    if (target?.state && typeof target.state.subscribe === 'function') {
      hasNativeSignals = true
      const offState = target.state.subscribe(() => {
        observeState(readTargetInputState(target))
      })
      if (typeof offState === 'function') unsubs.push(offState)
    }
  } catch { /* ignore */ }

  const afterSubmit = (caughtErr) => {
    if (settled) return { status: 'settled', hasNativeSignals }
    if (caughtErr) {
      const st = readTargetInputState(target)
      fail(st?.draft)
      return { status: 'failed', hasNativeSignals }
    }
    const st = readTargetInputState(target)
    if (st && typeof st.phase === 'string') {
      hasNativeSignals = true
      if (isBusySubmitPhase(st.phase)) {
        enteredBusy = true
        return { status: 'pending', hasNativeSignals }
      }
      if (typeof st.draft === 'string' && st.draft === '' && expandedDraft.trim() !== '') {
        succeed()
        return { status: 'succeeded', hasNativeSignals }
      }
      fail(st.draft)
      return { status: 'failed', hasNativeSignals }
    }
    if (st && typeof st.draft === 'string' && st.draft === '' && expandedDraft.trim() !== '') {
      succeed()
      return { status: 'succeeded', hasNativeSignals }
    }
    return { status: hasNativeSignals ? 'pending' : 'legacy', hasNativeSignals }
  }

  return {
    get settled() { return settled },
    get hasNativeSignals() { return hasNativeSignals },
    afterSubmit,
    cancel: () => {
      if (settled) return
      settled = true
      cleanup()
    },
  }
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
  const liveDraft = readLiveDraft(keyboard, fallbackDraft)
  const expanded = expandPastePlaceholders(liveDraft, entries, submitMode)
  if (expanded !== liveDraft && inputActions && typeof inputActions.setDraft === 'function') {
    inputActions.setDraft(expanded)
  }
  return expanded
}

export function serializePasteEntryMeta(entry) {
  if (!entry || typeof entry !== 'object') return null
  const filePath = typeof entry.filePath === 'string' ? entry.filePath.trim() : ''
  const badge = typeof entry.badge === 'string' ? entry.badge : ''
  const fieldIndex = typeof entry.fieldIndex === 'number' && Number.isInteger(entry.fieldIndex) && entry.fieldIndex > 0
    ? entry.fieldIndex
    : null
  if (!filePath || !badge || !fieldIndex) return null
  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : `paste-${fieldIndex}-${Date.now()}`,
    fieldIndex,
    badge,
    filePath,
    relPath: typeof entry.relPath === 'string' && entry.relPath ? entry.relPath : filePath,
    filename: typeof entry.filename === 'string' ? entry.filename : '',
    ext: typeof entry.ext === 'string' ? entry.ext : 'txt',
    title: typeof entry.title === 'string' ? entry.title : '',
    chars: typeof entry.chars === 'number' && Number.isFinite(entry.chars) ? entry.chars : 0,
    lines: typeof entry.lines === 'number' && Number.isFinite(entry.lines) ? entry.lines : 0,
    preview: typeof entry.preview === 'string' ? entry.preview : '',
  }
}

/**
 * Lightweight bridge allowing Prompt Stash to save/restore Paste Dock cards
 * alongside drafts without copying multi-megabyte bodies into localStorage.
 */
export function createPasteDockStashBridge() {
  let impl = null
  const listeners = new Set()
  const stashRefCheckers = new Set()
  const notify = () => {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }
  return {
    attach(nextImpl) {
      impl = nextImpl || null
      notify()
      return () => {
        if (impl === nextImpl) {
          impl = null
          notify()
        }
      }
    },
    notify,
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    registerStashRefChecker(fn) {
      if (typeof fn !== 'function') return () => {}
      stashRefCheckers.add(fn)
      return () => { stashRefCheckers.delete(fn) }
    },
    isFileReferencedInStash(filePath) {
      if (!filePath) return false
      for (const checker of [...stashRefCheckers]) {
        try {
          if (checker(filePath) === true) return true
        } catch { /* isolate */ }
      }
      return false
    },
    isEnabled() {
      return impl ? impl.isEnabled() : false
    },
    snapshot(sessionId) {
      return impl ? impl.snapshot(sessionId) : []
    },
    replaceEntries(sessionId, metaList, options) {
      return impl ? impl.replaceEntries(sessionId, metaList, options) : false
    },
    isFileActive(filePath) {
      return impl ? impl.isFileActive(filePath) : false
    },
    deleteFiles(filePaths) {
      if (impl) impl.deleteFiles(filePaths)
    },
  }
}

function currentSessionCwd(ctx) {
  const sessions = serviceOf(ctx, 'sessions')
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || typeof byId !== 'object') return ''
  const active = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
  return typeof active?.cwd === 'string' ? active.cwd : ''
}

export function isChatComposerTarget(target) {
  if (!target) return null
  const el = typeof target.closest === 'function' ? target : target.parentElement
  if (!el || typeof el.closest !== 'function') return null
  if (el.closest('[role="dialog"], [aria-modal="true"], [data-dsh-tweakeroo-paste-modal]')) return null
  const dshInput = el.closest('[data-composer-input]')
  if (dshInput) return dshInput
  if (el.tagName === 'TEXTAREA') return el
  const editable = el.closest('[contenteditable="true"]')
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

export function installPasteDockEngine(ctx, pasteStore, stashBridge = null) {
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
  let lastSessionKey = null
  let modalState = null // { overlay, sessionKey, entryId, onKeyDown }
  let lastPasteText = ''
  let lastPasteAt = 0
  let hydrateTokenSeq = 0

  // Per-session entries, composer bridges, paste commit queues, submit trackers & undoable expand records
  const MAX_UNDO_EXPAND_RECORDS = 30
  const entriesBySession = new Map() // sessionKey -> Array<entry>
  const bridgesBySession = new Map() // sessionKey -> { sessionKey, inputActions, getKeyboard, getDraft, setLocalDraft }
  const pasteQueueBySession = new Map() // sessionKey -> Promise
  const pendingTrackersBySession = new Map() // sessionKey -> tracker
  const activeSubmitSessions = new Set() // sessionKey awaiting async read hydration before submit
  const legacySubmitBySession = new Map() // sessionKey -> { at, mode, entryIds, entries } (only when host lacks native signals)
  const undoExpandRecordsBySession = new Map() // sessionKey -> Array<{ entry, beforeState, afterState, beforeDetectText, afterDetectText, status }>
  const undoListenersBySession = new Map() // sessionKey -> { editor, dispose, lastDetectText }
  const entryListeners = new Set()
  let applyingUndoableExpand = false

  function isFileActive(filePath) {
    if (!filePath) return false
    for (const list of entriesBySession.values()) {
      if (list.some((item) => item?.filePath === filePath)) return true
    }
    for (const records of undoExpandRecordsBySession.values()) {
      if (records.some((rec) => rec.status === 'expanded' && rec.entry?.filePath === filePath)) return true
    }
    return false
  }

  function deleteTempFileIfUnused(filePath) {
    if (typeof filePath !== 'string' || !filePath) return
    if (isFileActive(filePath)) return
    if (stashBridge?.isFileReferencedInStash?.(filePath)) return
    void apiPost(PASTE_DOCK_API, { action: 'delete', filePath })
  }

  function detachUndoListener(sessionKey) {
    const existing = undoListenersBySession.get(sessionKey)
    if (!existing) return
    undoListenersBySession.delete(sessionKey)
    try { existing.dispose?.() } catch { /* ignore */ }
  }

  function flushUndoExpandRecords(sessionKey) {
    const records = undoExpandRecordsBySession.get(sessionKey)
    undoExpandRecordsBySession.delete(sessionKey)
    detachUndoListener(sessionKey)
    if (!records || records.length === 0) return
    for (const rec of records) {
      if (rec.status === 'expanded' && rec.entry?.filePath) {
        deleteTempFileIfUnused(rec.entry.filePath)
      }
    }
  }

  function flushAllUndoExpandRecords() {
    for (const key of [...undoExpandRecordsBySession.keys()]) {
      flushUndoExpandRecords(key)
    }
    for (const key of [...undoListenersBySession.keys()]) {
      detachUndoListener(key)
    }
  }

  function dropUndoRecordsForEntry(sessionKey, entryId) {
    if (!entryId) return
    const records = undoExpandRecordsBySession.get(sessionKey)
    if (!records || records.length === 0) return
    const remaining = records.filter((rec) => rec.entry?.id !== entryId)
    if (remaining.length === 0) {
      undoExpandRecordsBySession.delete(sessionKey)
      detachUndoListener(sessionKey)
    } else if (remaining.length !== records.length) {
      undoExpandRecordsBySession.set(sessionKey, remaining)
    }
  }

  function ensureUndoListener(sessionKey, editor, initialDetectText) {
    if (!editor || typeof editor.registerUpdateListener !== 'function') return false
    const existing = undoListenersBySession.get(sessionKey)
    if (existing && existing.editor === editor) {
      if (typeof initialDetectText === 'string') existing.lastDetectText = initialDetectText
      return true
    }
    if (existing) {
      flushUndoExpandRecords(sessionKey)
    }
    const listenerState = {
      editor,
      dispose: null,
      lastDetectText: typeof initialDetectText === 'string' ? initialDetectText : null,
    }
    const dispose = editor.registerUpdateListener(({ editorState, prevEditorState, tags } = {}) => {
      if (disposed) return
      const currText = readDetectTextFromEditorState(editorState)
        ?? readLiveDraft(getBridge(sessionKey)?.getKeyboard?.(), '')
      const prevText = readDetectTextFromEditorState(prevEditorState) ?? listenerState.lastDetectText
      listenerState.lastDetectText = currText

      if (applyingUndoableExpand) return

      const records = undoExpandRecordsBySession.get(sessionKey)
      if (!records || records.length === 0) {
        detachUndoListener(sessionKey)
        return
      }

      if (tags && typeof tags.has === 'function' && tags.has(DSH_DRAFT_SUBMITTED_TAG)) {
        flushUndoExpandRecords(sessionKey)
        return
      }

      const isHistoric = Boolean(tags && typeof tags.has === 'function' && tags.has('historic'))
      if (isHistoric) {
        for (let i = records.length - 1; i >= 0; i--) {
          const rec = records[i]
          if (rec.status !== 'expanded') continue
          const matchedState = Boolean(rec.beforeState && rec.beforeState !== rec.afterState && editorState === rec.beforeState)
          const matchedText = prevText !== null && currText !== null
            && rec.beforeDetectText !== rec.afterDetectText
            && prevText === rec.afterDetectText && currText === rec.beforeDetectText
          if (matchedState || matchedText) {
            rec.status = 'undone'
            const curEntries = getEntries(sessionKey)
            if (!curEntries.some((item) => item.id === rec.entry.id)) {
              const merged = [...curEntries, rec.entry].sort((a, b) => (a.fieldIndex ?? 0) - (b.fieldIndex ?? 0))
              setEntries(sessionKey, merged)
            }
            return
          }
        }
        for (let i = 0; i < records.length; i++) {
          const rec = records[i]
          if (rec.status !== 'undone') continue
          const matchedState = Boolean(rec.afterState && rec.beforeState !== rec.afterState && editorState === rec.afterState)
          const matchedText = prevText !== null && currText !== null
            && rec.beforeDetectText !== rec.afterDetectText
            && prevText === rec.beforeDetectText && currText === rec.afterDetectText
          if (matchedState || matchedText) {
            rec.status = 'expanded'
            const curEntries = getEntries(sessionKey)
            if (curEntries.some((item) => item.id === rec.entry.id)) {
              setEntries(sessionKey, curEntries.filter((item) => item.id !== rec.entry.id))
            }
            return
          }
        }
        return
      }

      // A non-historic content mutation clears Lexical's redoStack.
      if (prevText !== null && currText !== null && currText !== prevText) {
        const kept = records.filter((rec) => rec.status !== 'undone')
        if (kept.length === 0) {
          undoExpandRecordsBySession.delete(sessionKey)
          detachUndoListener(sessionKey)
        } else if (kept.length !== records.length) {
          undoExpandRecordsBySession.set(sessionKey, kept)
        }
      }
    })
    listenerState.dispose = dispose
    undoListenersBySession.set(sessionKey, listenerState)
    return true
  }

  function emitEntries() {
    for (const fn of [...entryListeners]) {
      try { fn() } catch { /* isolate */ }
    }
    stashBridge?.notify?.()
  }

  function getEntries(sessionKey) {
    return entriesBySession.get(sessionKey) || []
  }

  function closeModal() {
    if (!modalState) return
    const { overlay, onKeyDown } = modalState
    modalState = null
    if (onKeyDown) {
      document.removeEventListener('keydown', onKeyDown, true)
    }
    overlay.remove()
  }

  function setEntries(sessionKey, nextList) {
    if (!nextList || nextList.length === 0) {
      entriesBySession.delete(sessionKey)
    } else {
      entriesBySession.set(sessionKey, nextList)
    }
    if (
      modalState &&
      modalState.sessionKey === sessionKey &&
      !(nextList && nextList.some((item) => item.id === modalState.entryId))
    ) {
      closeModal()
    }
    emitEntries()
  }

  function cancelPendingTracker(sessionKey) {
    const prev = pendingTrackersBySession.get(sessionKey)
    if (prev) {
      pendingTrackersBySession.delete(sessionKey)
      prev.cancel()
    }
  }

  function resolveSessionKeyFromElement(el) {
    if (el && typeof el.closest === 'function') {
      const card = el.closest('[data-composer-session]')
      const cardSession = card?.getAttribute?.('data-composer-session')
      if (cardSession) return cardSession
      const content = el.closest('[data-conversation-session]')
      const contentSession = content?.getAttribute?.('data-conversation-session')
      if (contentSession) return contentSession
    }
    return lastSessionKey || '__default__'
  }

  function getBridge(sessionKey) {
    return bridgesBySession.get(sessionKey) || null
  }

  function insertIntoComposer(sessionKey, snippet, capturedSpan, composerEl) {
    const bridge = getBridge(sessionKey)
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
        const nextDraft = `${draft}${textToInsert}`
        actions.setDraft(nextDraft)
        bridge.setLocalDraft?.(nextDraft)
        return true
      }
    }
    insertTextFallback(composerEl || activeComposerEl, snippet)
    return false
  }

  function replaceBadgeInActiveComposer(sessionKey, badge, replacement) {
    const bridge = getBridge(sessionKey)
    if (bridge && bridge.inputActions && typeof bridge.inputActions.setDraft === 'function' && typeof bridge.getDraft === 'function') {
      const cur = bridge.getDraft()
      const idx = cur.indexOf(badge)
      if (idx !== -1) {
        const next = cur.slice(0, idx) + replacement + cur.slice(idx + badge.length)
        bridge.inputActions.setDraft(next)
        bridge.setLocalDraft?.(next)
        return true
      }
      return false
    }
    if (!bridge && sessionKey === (lastSessionKey || '__default__')) {
      replaceTextFallback(activeComposerEl, badge, replacement)
    }
    return false
  }

  function focusComposer(sessionKey) {
    const bridge = getBridge(sessionKey)
    const editor = bridge?.getKeyboard?.()?.editor
    try {
      const rootEl = typeof editor?.getRootElement === 'function' ? editor.getRootElement() : null
      if (rootEl && typeof rootEl.focus === 'function') {
        rootEl.focus({ preventScroll: true })
      }
      if (typeof editor?.focus === 'function') {
        editor.focus()
        return
      }
    } catch { /* ignore */ }
    if (activeComposerEl && typeof activeComposerEl.focus === 'function') {
      try { activeComposerEl.focus({ preventScroll: true }) } catch { /* ignore */ }
    }
  }

  function expandEntryInActiveComposer(sessionKey, entry, content) {
    const badge = entry?.badge || ''
    const bridge = getBridge(sessionKey)
    if (bridge && bridge.inputActions && typeof bridge.getDraft === 'function') {
      const actions = bridge.inputActions
      const keyboard = bridge.getKeyboard?.()
      const liveState = readTargetInputState(keyboard)
      if (isBusySubmitPhase(liveState?.phase)) return { ok: false, undoable: false }
      const cur = bridge.getDraft()
      const editor = keyboard?.editor

      // Preferred path: single PASTE_TAG edit via inputActions.insertText so native Ctrl+Z / Ctrl+Y works.
      if (typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
        const captured = actions.captureInsertion()
        const beforeState = typeof editor?.getEditorState === 'function' ? editor.getEditorState() : null
        let detectText = readDetectTextFromEditorState(beforeState)
        if (
          detectText === null &&
          typeof cur === 'string' &&
          (!liveState || (
            (!Array.isArray(liveState.occurrences) || liveState.occurrences.length === 0) &&
            liveState.phase !== 'claimed' &&
            (typeof liveState.draftRev !== 'number' || typeof captured?.draftRev !== 'number' || liveState.draftRev === captured.draftRev)
          ))
        ) {
          detectText = cur
        }
        const editSpan = captured && typeof captured.draftRev === 'number'
          ? computeExpandEditSpan(detectText, badge, content, cur)
          : null
        if (editSpan) {
          if (editSpan.start === editSpan.end && editSpan.text === '') {
            return { ok: true, undoable: false }
          }
          let applied = false
          applyingUndoableExpand = true
          try {
            applied = actions.insertText(editSpan.text, {
              start: editSpan.start,
              end: editSpan.end,
              draftRev: captured.draftRev,
            }) === true
          } finally {
            applyingUndoableExpand = false
          }
          if (applied) {
            const afterState = typeof editor?.getEditorState === 'function' ? editor.getEditorState() : null
            const fallbackExpanded = expandEntryIntoDraft(cur, badge, content)
            const afterDetectText = readDetectTextFromEditorState(afterState) ?? readLiveDraft(keyboard, fallbackExpanded)
            bridge.setLocalDraft?.(readLiveDraft(keyboard, fallbackExpanded))
            const stateChanged = (!beforeState || !afterState || beforeState !== afterState)
              && (detectText !== afterDetectText || (beforeState && afterState && beforeState !== afterState))
            const canTrackUndo = stateChanged && ensureUndoListener(sessionKey, editor, afterDetectText)
            if (canTrackUndo && entry) {
              const prevRecords = (undoExpandRecordsBySession.get(sessionKey) || [])
                .filter((rec) => rec.status !== 'undone')
              prevRecords.push({
                entry: { ...entry, _loading: false, _hydratePromise: null },
                beforeState,
                afterState,
                beforeDetectText: detectText,
                afterDetectText,
                status: 'expanded',
              })
              const dropped = []
              while (prevRecords.length > MAX_UNDO_EXPAND_RECORDS) {
                dropped.push(prevRecords.shift())
              }
              undoExpandRecordsBySession.set(sessionKey, prevRecords)
              for (const rec of dropped) {
                if (rec?.status === 'expanded' && rec.entry?.filePath) {
                  deleteTempFileIfUnused(rec.entry.filePath)
                }
              }
              return { ok: true, undoable: true }
            }
            return { ok: true, undoable: false }
          }
        }
      }

      if (typeof actions.setDraft === 'function') {
        const next = expandEntryIntoDraft(cur, badge, content)
        actions.setDraft(next)
        bridge.setLocalDraft?.(next)
        return { ok: true, undoable: false }
      }
    }
    if (!bridge && sessionKey === (lastSessionKey || '__default__') && activeComposerEl && activeComposerEl.tagName === 'TEXTAREA') {
      const next = expandEntryIntoDraft(activeComposerEl.value || '', badge, content)
      setTextareaValue(activeComposerEl, next, next.length)
      return { ok: true, undoable: false }
    }
    return { ok: false, undoable: false }
  }

  function removeEntry(sessionKey, entry) {
    if (!replaceBadgeInActiveComposer(sessionKey, `${entry.badge} `, '')) {
      replaceBadgeInActiveComposer(sessionKey, entry.badge, '')
    }
    dropUndoRecordsForEntry(sessionKey, entry?.id)
    setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
    deleteTempFileIfUnused(entry?.filePath)
  }

  function restoreEntriesFromStash(sessionKey, metaList, options = {}) {
    cancelPendingTracker(sessionKey)
    legacySubmitBySession.delete(sessionKey)
    flushUndoExpandRecords(sessionKey)
    if (!Array.isArray(metaList) || metaList.length === 0) {
      setEntries(sessionKey, [])
      return true
    }
    const token = ++hydrateTokenSeq
    const missingPaths = []
    const staged = []
    const pendingReads = []

    for (const raw of metaList) {
      const meta = serializePasteEntryMeta(raw)
      if (!meta) continue
      const entry = {
        ...meta,
        text: typeof raw?.text === 'string' ? raw.text : '',
        _loading: typeof raw?.text !== 'string',
        _hydrateToken: token,
        _hydratePromise: null,
      }
      if (entry._loading) {
        const readPromise = Promise.resolve(apiPost(PASTE_DOCK_API, { action: 'read', filePath: meta.filePath }))
          .then((res) => {
            if (disposed) return
            const cur = getEntries(sessionKey)
            const target = cur.find((item) => item.id === entry.id && item._hydrateToken === token)
            if (!target) return
            if (res && res.ok && res.item && typeof res.item.text === 'string') {
              const updated = cur.map((item) =>
                item.id === entry.id && item._hydrateToken === token
                  ? {
                    ...item,
                    text: res.item.text,
                    title: res.item.title || item.title,
                    chars: res.item.chars,
                    lines: res.item.lines,
                    preview: res.item.preview,
                    _loading: false,
                    _hydratePromise: null,
                  }
                  : item,
              )
              setEntries(sessionKey, updated)
            } else {
              missingPaths.push(meta.filePath)
              setEntries(sessionKey, cur.filter((item) => !(item.id === entry.id && item._hydrateToken === token)))
            }
          })
          .catch(() => {
            if (disposed) return
            const cur = getEntries(sessionKey)
            if (!cur.some((item) => item.id === entry.id && item._hydrateToken === token)) return
            missingPaths.push(meta.filePath)
            setEntries(sessionKey, cur.filter((item) => !(item.id === entry.id && item._hydrateToken === token)))
          })
        entry._hydratePromise = readPromise
        pendingReads.push(readPromise)
      }
      staged.push(entry)
    }

    setEntries(sessionKey, staged)
    if (pendingReads.length > 0 && typeof options.onMissingFiles === 'function') {
      void Promise.allSettled(pendingReads).then(() => {
        if (!disposed && missingPaths.length > 0) {
          options.onMissingFiles(missingPaths.slice())
        }
      })
    }
    return true
  }

  const detachStashBridge = stashBridge?.attach?.({
    isEnabled: () => !disposed && pasteStore.getSnapshot().enabled === true,
    snapshot: (sessionId) => getEntries(sessionId || '__default__').map(serializePasteEntryMeta).filter(Boolean),
    replaceEntries: (sessionId, metaList, options) => restoreEntriesFromStash(sessionId || '__default__', metaList, options),
    isFileActive,
    deleteFiles: (filePaths) => {
      if (!Array.isArray(filePaths)) return
      for (const filePath of filePaths) {
        if (typeof filePath === 'string' && filePath) {
          void apiPost(PASTE_DOCK_API, { action: 'delete', filePath })
        }
      }
    },
  })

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

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeModal()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)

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
    title.textContent = `${entry.filename} (${t('paste.meta', { chars: formatCharCount(entry.chars), lines: entry.lines })})`
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.textContent = t('paste.close')
    closeBtn.style.cssText = 'padding:4px 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
    closeBtn.addEventListener('click', closeModal)
    header.appendChild(title)
    header.appendChild(closeBtn)

    const textarea = document.createElement('textarea')
    textarea.value = entry._loading ? t('paste.loading') : entry.text
    textarea.disabled = entry._loading === true
    textarea.style.cssText = [
      'width:100%;height:320px;box-sizing:border-box;padding:10px;border-radius:8px;',
      'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;',
      'resize:vertical;color:inherit;background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08));',
      'border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));',
    ].join('')

    const errorBanner = document.createElement('div')
    errorBanner.setAttribute('role', 'alert')
    errorBanner.style.cssText = 'display:none;font-size:12px;color:#ef4444;line-height:1.4;'
    const showError = (msg) => {
      if (!msg) {
        errorBanner.textContent = ''
        errorBanner.style.display = 'none'
      } else {
        errorBanner.textContent = msg
        errorBanner.style.display = 'block'
      }
    }

    const footer = document.createElement('div')
    footer.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;'
    const pathInfo = document.createElement('span')
    pathInfo.style.cssText = 'font-size:11.5px;opacity:0.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
    pathInfo.textContent = entry.relPath

    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;gap:8px;'

    let loading = entry._loading === true
    let saving = false

    const expandBtn = document.createElement('button')
    expandBtn.type = 'button'
    expandBtn.textContent = t('paste.expand')
    expandBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'

    const saveBtn = document.createElement('button')
    saveBtn.type = 'button'
    saveBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:none;background:var(--ds-accent-primary, #2563eb);color:#fff;cursor:pointer;font-size:12px;font-weight:500;'

    const syncControls = () => {
      const busy = loading || saving
      textarea.disabled = busy
      expandBtn.disabled = busy
      saveBtn.disabled = busy
      saveBtn.textContent = saving ? t('paste.saving') : t('paste.save')
    }
    syncControls()

    expandBtn.addEventListener('click', () => {
      if (loading || saving || expandBtn.disabled) return
      const result = expandEntryInActiveComposer(sessionKey, entry, textarea.value)
      if (!result.ok) return
      setEntries(sessionKey, getEntries(sessionKey).filter((item) => item.id !== entry.id))
      if (!result.undoable) {
        deleteTempFileIfUnused(entry.filePath)
      }
      closeModal()
      focusComposer(sessionKey)
    })

    saveBtn.addEventListener('click', async () => {
      if (loading || saving || saveBtn.disabled) return
      const nextText = textarea.value
      if (exceedsMaxPasteBytes(nextText)) {
        showError(t('paste.tooLarge'))
        return
      }
      saving = true
      showError('')
      syncControls()
      try {
        const res = await apiPost(PASTE_DOCK_API, { action: 'update', filePath: entry.filePath, text: nextText })
        if (disposed || modalState?.overlay !== overlay) return
        if (res && res.ok && res.item) {
          dropUndoRecordsForEntry(sessionKey, entry.id)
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
                  _loading: false,
                  _hydratePromise: null,
                }
                : item,
            )
            setEntries(sessionKey, updated)
          }
          if (modalState?.overlay === overlay) closeModal()
        } else {
          showError(t('paste.saveFailed'))
        }
      } finally {
        saving = false
        if (modalState?.overlay === overlay) {
          syncControls()
        }
      }
    })

    if (loading && entry._hydratePromise) {
      void entry._hydratePromise.then(() => {
        if (disposed || modalState?.overlay !== overlay) return
        const latest = getEntries(sessionKey).find((item) => item.id === entry.id)
        if (!latest) {
          closeModal()
          return
        }
        loading = false
        textarea.value = latest.text
        syncControls()
        title.textContent = `${latest.filename} (${t('paste.meta', { chars: formatCharCount(latest.chars), lines: latest.lines })})`
      })
    }

    actions.appendChild(expandBtn)
    actions.appendChild(saveBtn)
    footer.appendChild(pathInfo)
    footer.appendChild(actions)

    panel.appendChild(header)
    panel.appendChild(textarea)
    panel.appendChild(errorBanner)
    panel.appendChild(footer)
    overlay.appendChild(panel)
    document.body.appendChild(overlay)
    modalState = { overlay, sessionKey, entryId: entry.id, onKeyDown }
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

  function clearCommittedEntries(sessionKey, submittedEntries, submittedIds, deleteFiles) {
    const remaining = getEntries(sessionKey).filter((item) => !submittedIds.has(item.id))
    setEntries(sessionKey, remaining)
    flushUndoExpandRecords(sessionKey)
    if (deleteFiles) {
      for (const entry of submittedEntries) {
        deleteTempFileIfUnused(entry?.filePath)
      }
    }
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
      const prevDraftRef = R.useRef ? R.useRef({ sessionKey, draft }) : { current: { sessionKey, draft } }
      const keyboardRef = R.useRef ? R.useRef(props?.keyboard) : { current: props?.keyboard }
      const inputActionsRef = R.useRef ? R.useRef(props?.inputActions) : { current: props?.inputActions }
      draftRef.current = draft
      keyboardRef.current = props?.keyboard
      inputActionsRef.current = props?.inputActions
      const hasInputActions = Boolean(props?.inputActions)

      const bridgeRef = R.useRef ? R.useRef(null) : { current: null }
      if (!bridgeRef.current || bridgeRef.current.sessionKey !== sessionKey) {
        bridgeRef.current = {
          sessionKey,
          get inputActions() { return inputActionsRef.current },
          getKeyboard: () => keyboardRef.current,
          getDraft: () => readLiveDraft(keyboardRef.current, draftRef.current || ''),
          setLocalDraft: (next) => { draftRef.current = next },
        }
      }
      if (hasInputActions) {
        bridgesBySession.set(sessionKey, bridgeRef.current)
        lastSessionKey = sessionKey
      }

      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          const bridge = bridgeRef.current
          if (hasInputActions) {
            bridgesBySession.set(sessionKey, bridge)
            lastSessionKey = sessionKey
          }
          return () => {
            if (bridgesBySession.get(sessionKey) === bridge) {
              bridgesBySession.delete(sessionKey)
            }
          }
        }, [sessionKey, hasInputActions])

        R.useEffect(() => () => {
          if (modalState && modalState.sessionKey === sessionKey) {
            closeModal()
          }
        }, [sessionKey])

        // Legacy fallback ONLY for hosts without native `dsh-draft-submitted` or `phase` signals.
        R.useEffect(() => {
          const prev = prevDraftRef.current
          const sameSession = prev && prev.sessionKey === sessionKey
          const prevNonEmpty = sameSession && (prev.draft || '').trim() !== ''
          prevDraftRef.current = { sessionKey, draft }
          const legacyRecord = legacySubmitBySession.get(sessionKey)
          if (!legacyRecord) return
          if (prevNonEmpty && draft.trim() === '') {
            legacySubmitBySession.delete(sessionKey)
            const action = resolveDraftClearAction(legacyRecord)
            if (action.clearEntries) {
              clearCommittedEntries(sessionKey, legacyRecord.entries, legacyRecord.entryIds, action.deleteFiles)
            }
          }
        }, [sessionKey, draft])
      }

      const wrappedKeyboard = typeof R.useMemo === 'function'
        ? R.useMemo(() => {
          const isSubmitInFlight = (target) => {
            if (activeSubmitSessions.has(sessionKey)) return true
            const existingTracker = pendingTrackersBySession.get(sessionKey)
            if (existingTracker && !existingTracker.settled) return true
            return isBusySubmitPhase(readTargetInputState(target)?.phase)
          }

          const prepareSubmit = (target) => {
            if (isSubmitInFlight(target)) return { skip: true }
            const curList = getEntries(sessionKey)
            if (curList.length === 0) return null
            const pendingHydrations = curList
              .map((item) => item?._hydratePromise)
              .filter((p) => p && typeof p.then === 'function')

            const expandAndTrack = () => {
              if (disposed || isBusySubmitPhase(readTargetInputState(target)?.phase)) return { skip: true }
              const existingTracker = pendingTrackersBySession.get(sessionKey)
              if (existingTracker && !existingTracker.settled) return { skip: true }
              const readyList = getEntries(sessionKey)
              if (readyList.length === 0) return null
              const modeSetting = pasteStore.getSnapshot().submitMode
              const preDraft = readLiveDraft(target, draftRef.current || '')
              const expandedDraft = expandPastePlaceholders(preDraft, readyList, modeSetting)
              const actions = inputActionsRef.current
              let appliedExpandedDraft = expandedDraft
              if (expandedDraft !== preDraft && actions && typeof actions.setDraft === 'function') {
                actions.setDraft(expandedDraft)
                const afterSet = readLiveDraft(target, expandedDraft)
                if (typeof afterSet === 'string' && afterSet !== '') {
                  appliedExpandedDraft = afterSet
                }
              }
              draftRef.current = appliedExpandedDraft
              const submittedEntries = readyList.slice()
              const submittedIds = new Set(submittedEntries.map((item) => item.id))
              cancelPendingTracker(sessionKey)
              legacySubmitBySession.delete(sessionKey)
              const tracker = trackPasteSubmitLifecycle(target, {
                preDraft,
                expandedDraft: appliedExpandedDraft,
                mode: modeSetting,
                onSuccess: ({ mode }) => {
                  if (pendingTrackersBySession.get(sessionKey) === tracker) {
                    pendingTrackersBySession.delete(sessionKey)
                  }
                  legacySubmitBySession.delete(sessionKey)
                  clearCommittedEntries(sessionKey, submittedEntries, submittedIds, mode !== 'file-path')
                },
                onFailure: ({ restoreDraft }) => {
                  if (pendingTrackersBySession.get(sessionKey) === tracker) {
                    pendingTrackersBySession.delete(sessionKey)
                  }
                  legacySubmitBySession.delete(sessionKey)
                  if (restoreDraft) {
                    const liveActions = getBridge(sessionKey)?.inputActions ?? actions
                    const liveDraft = readLiveDraft(target, draftRef.current || '')
                    if (liveDraft === appliedExpandedDraft && liveActions && typeof liveActions.setDraft === 'function') {
                      liveActions.setDraft(preDraft)
                      draftRef.current = preDraft
                    }
                  }
                },
              })
              pendingTrackersBySession.set(sessionKey, tracker)
              return { tracker, mode: modeSetting, entries: submittedEntries, entryIds: submittedIds }
            }

            if (pendingHydrations.length > 0) {
              activeSubmitSessions.add(sessionKey)
              return Promise.allSettled(pendingHydrations)
                .finally(() => { activeSubmitSessions.delete(sessionKey) })
                .then(() => expandAndTrack())
            }
            return expandAndTrack()
          }

          const finalizeSubmit = (token, _target, caughtErr) => {
            if (!token || !token.tracker) return
            const outcome = token.tracker.afterSubmit(caughtErr)
            if (outcome.status === 'legacy') {
              if (pendingTrackersBySession.get(sessionKey) === token.tracker) {
                pendingTrackersBySession.delete(sessionKey)
              }
              token.tracker.cancel()
              legacySubmitBySession.set(sessionKey, {
                at: Date.now(),
                mode: token.mode,
                entries: token.entries,
                entryIds: token.entryIds,
              })
            }
          }

          return wrapKeyboardForSubmit(props?.keyboard, prepareSubmit, finalizeSubmit)
        }, [props?.keyboard, sessionKey])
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
    bridgesBySession.clear()
  }

  function onPaste(event) {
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
    // Respect Host's 4MB JSON limit: let native paste handle oversized payloads cleanly.
    if (exceedsMaxPasteBytes(text)) return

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
    const sessionKey = resolveSessionKeyFromElement(composer)
    const startBridge = getBridge(sessionKey)
    const capturedSpan = startBridge?.inputActions?.captureInsertion?.() ?? null
    const cwd = currentSessionCwd(ctx)
    const savePromise = apiPost(PASTE_DOCK_API, { action: 'save', text, cwd })

    // Serialize commit & badge insertion per session so concurrent pastes keep exact order.
    const prevTail = pasteQueueBySession.get(sessionKey) || Promise.resolve()
    const nextTail = prevTail.catch(() => {}).then(async () => {
      const res = await savePromise
      const liveBridge = getBridge(sessionKey)
      const switchedSession = Boolean(startBridge && !liveBridge)
      const composerAlive = Boolean(liveBridge) || Boolean(composer?.isConnected)
      if (disposed || switchedSession || !composerAlive) {
        // Disposed or session unmounted while saving; delete the orphaned temp file and leave other composers alone.
        if (res?.ok && res.item?.filePath) {
          void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: res.item.filePath })
        }
        return
      }
      if (!res || !res.ok || !res.item) {
        // Fallback: insert raw text if host save fails so the user never loses clipboard data.
        insertIntoComposer(sessionKey, text, capturedSpan, composer)
        return
      }
      const existing = getEntries(sessionKey)
      const undoRecords = undoExpandRecordsBySession.get(sessionKey) || []
      const usedIndices = new Set([
        ...existing.map((e) => e.fieldIndex),
        ...undoRecords.filter((rec) => rec.status === 'expanded').map((rec) => rec.entry?.fieldIndex),
      ].filter((n) => typeof n === 'number'))
      let fieldIndex = 1
      while (usedIndices.has(fieldIndex)) fieldIndex++
      const badge = formatFieldPlaceholder(fieldIndex)
      insertIntoComposer(sessionKey, badge, capturedSpan, composer)
      setEntries(sessionKey, [...existing, { ...res.item, fieldIndex, badge, text }])
    })
    pasteQueueBySession.set(sessionKey, nextTail)
    void nextTail.finally(() => {
      if (pasteQueueBySession.get(sessionKey) === nextTail) {
        pasteQueueBySession.delete(sessionKey)
      }
    })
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
      for (const tracker of pendingTrackersBySession.values()) tracker.cancel()
      pendingTrackersBySession.clear()
      activeSubmitSessions.clear()
      entriesBySession.clear()
      flushAllUndoExpandRecords()
      legacySubmitBySession.clear()
      pasteQueueBySession.clear()
      emitEntries()
      closeModal()
      return
    }
    stashBridge?.notify?.()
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
    detachStashBridge?.()
    uninstallComposerWrapper()
    if (listenerBound) {
      document.removeEventListener('paste', onPaste, true)
      listenerBound = false
    }
    for (const tracker of pendingTrackersBySession.values()) tracker.cancel()
    pendingTrackersBySession.clear()
    activeSubmitSessions.clear()
    entriesBySession.clear()
    flushAllUndoExpandRecords()
    legacySubmitBySession.clear()
    pasteQueueBySession.clear()
    entryListeners.clear()
    activeComposerEl = null
    lastSessionKey = null
    closeModal()
  }
  if (win) win.__dshTweakerooPasteDockCleanup = cleanup
  return cleanup
}
