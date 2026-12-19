// Selection follow-up entry point and floating composer (MIT).
import { apiOrigin, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'
import { followupOptions } from '../../../host/services/followup-options.js'
import { followupUsageLabel } from './followup-suggestions.js'

export const SELECTION_FOLLOWUP_API = '/plugins/tweakeroo/selection-followup'
export const SELECTION_FOLLOWUP_MODES = Object.freeze(['selection', 'recent', 'all', 'cache'])
export const SELECTION_FOLLOWUP_LIMITS = Object.freeze({ chars: 24000, turns: 80 })
const STYLE_ID = 'dsh-tweakeroo-selection-followup-style'
const CLEANUP_KEY = '__dshTweakerooSelectionFollowupCleanup'
const MESSAGES = {
  zh: { ask: '追问', title: '划词追问', selection: '仅选中', recent: '近五轮', all: '全部', send: '发送', cancel: '取消', close: '关闭', placeholder: '继续追问…', loading: '正在回答…', failed: '请求失败', empty: '请输入问题' },
  en: { ask: 'Follow up', title: 'Ask about selection', selection: 'Selection', recent: 'Last 5 turns', all: 'All', send: 'Send', cancel: 'Stop', close: 'Close', placeholder: 'Ask a follow-up…', loading: 'Answering…', failed: 'Request failed', empty: 'Enter a question' },
}

export function clampSelectionText(value, maxChars = 2000) {
  return typeof value === 'string' ? value.trim().slice(0, Math.max(0, maxChars)) : ''
}

export function createSelectionFollowupRequest({ sessionId, selection, question, contextMode, history }) {
  return {
    sessionId: String(sessionId || ''),
    selection: clampSelectionText(selection),
    question: clampSelectionText(question, 4000),
    contextMode: SELECTION_FOLLOWUP_MODES.includes(contextMode) ? contextMode : 'selection',
    history: (Array.isArray(history) ? history : []).flatMap((turn) => (
      turn && (turn.role === 'user' || turn.role === 'assistant') && typeof turn.text === 'string'
        ? [{ role: turn.role, text: turn.text.slice(-4000) }]
        : []
    )).slice(-20),
  }
}

function localeMessages() {
  return MESSAGES[t('demo.locale') === 'en' ? 'en' : 'zh']
}

export async function consumeSelectionStream(response, append) {
  const framed = response.headers?.get?.('content-type')?.includes('application/x-ndjson')
  let pending = '', usage = null, done = false
  function consume(text) {
    if (!framed) return append(text)
    const lines = (pending + text).split('\n')
    pending = lines.pop()
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.done) { usage = event.usage; done = true }
      else if (typeof event.text === 'string') append(event.text)
    }
  }
  if (response.body?.getReader) {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    try {
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        consume(decoder.decode(chunk.value, { stream: true }))
      }
      consume(decoder.decode())
    } finally { reader.releaseLock() }
  } else consume(await response.text())
  if (framed && (!done || pending.trim())) throw new Error(localeMessages().failed)
  return usage
}

// No HTML injection, remote images or clickable model-supplied URLs.
export function renderSelectionMarkdown(doc, target, text) {
  target.replaceChildren()
  let code = null
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      code = code ? null : doc.createElement('pre')
      if (code) target.appendChild(code)
      continue
    }
    if (code) { code.append(line + '\n'); continue }
    const header = /^#{1,6}\s+/.test(line)
    const row = doc.createElement(header ? 'strong' : 'div')
    row.style.display = 'block'
    const value = line.replace(/^#{1,6}\s+/, '').replace(/^\s*[-*+]\s+/, '• ')
    if (!value) row.style.minHeight = '0.5em'
    for (const part of value.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)) {
      const tag = part.startsWith('`') && part.endsWith('`') ? 'code' : part.startsWith('**') && part.endsWith('**') ? 'strong' : null
      if (!tag) { row.append(part); continue }
      const span = doc.createElement(tag)
      const trim = tag === 'code' ? 1 : 2
      span.textContent = part.slice(trim, -trim)
      row.appendChild(span)
    }
    target.appendChild(row)
  }
}

function ensureStyles(doc) {
  if (!doc.head || doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
@keyframes dsh-twk-sf-in { from { opacity:0; transform:translateY(5px) scale(.98) } to { opacity:1; transform:translateY(0) scale(1) } }
.dsh-twk-sf { position:fixed; z-index:2147483000; box-sizing:border-box; width:min(420px,calc(100vw - 24px)); max-height:calc(100vh - 24px); overflow:auto; padding:16px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:20px; color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-bg-layer-2,#fff); box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.16)); font:14px/1.5 var(--dsw-font-family,system-ui,sans-serif); animation:dsh-twk-sf-in 150ms cubic-bezier(.22,1,.36,1); }
.dsh-twk-sf[hidden],.dsh-twk-sf [hidden] { display:none; }
.dsh-twk-sf header { display:flex; align-items:center; justify-content:space-between; gap:8px; font-weight:600; cursor:grab; user-select:none; touch-action:none }
.dsh-twk-sf header:active { cursor:grabbing }
.dsh-twk-sf header button { font-size:12px; min-height:28px; padding:3px 9px; cursor:pointer }
.dsh-twk-sf [data-usage] { font-size:11.5px; margin-top:6px; color:var(--dsw-alias-label-secondary,inherit); font-variant-numeric:tabular-nums }
.dsh-twk-sf pre,.dsh-twk-sf code { font:12.5px/1.5 ui-monospace,monospace; background:#8882; padding:2px 4px; border-radius:5px }
.dsh-twk-sf pre { padding:8px; overflow:auto }
.dsh-twk-sf [data-quote] { max-height:74px; overflow:auto; margin:10px 0; padding:2px 10px; border-inline-start:3px solid var(--ds-accent-primary,#4d6bfe); font-size:13px; overflow-wrap:anywhere; white-space:pre-wrap }
.dsh-twk-sf nav,.dsh-twk-sf footer { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px }
.dsh-twk-sf footer { justify-content:flex-end; align-items:center }
.dsh-twk-sf [data-options] { display:flex; gap:6px; margin-inline-end:auto; min-width:0; flex-wrap:wrap }
.dsh-twk-sf select { box-sizing:border-box; min-width:0; max-width:100%; height:34px; padding:0 5px; font:inherit; font-size:12px; background:var(--dsw-alias-bg-layer-2,Canvas); color:inherit; border:1px solid var(--dsw-alias-border-l2,#8884); border-radius:9px; cursor:pointer; transition:background-color 140ms ease,border-color 140ms ease }
.dsh-twk-sf select:hover:not(:disabled) { background-color:var(--dsw-alias-interactive-bg-hover,#8882) }
.dsh-twk-sf option { background:var(--dsw-alias-bg-layer-2,Canvas); color:var(--dsw-alias-label-primary,CanvasText) }
.dsh-twk-sf select:disabled { opacity:.6; cursor:default }
.dsh-twk-sf button[data-send] { color:white; background:var(--ds-accent-primary,#3655dd) }
.dsh-twk-sf nav button { font-size:12px; padding:4px 10px; min-height:30px }
.dsh-twk-sf [data-error] { font-size:12px; overflow-wrap:anywhere }
.dsh-twk-sf button { min-height:36px; padding:6px 11px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:10px; color:inherit; background:transparent; cursor:pointer; font:inherit; }
.dsh-twk-sf :is(button,textarea,select):focus-visible { outline:2px solid var(--dsw-focus-ring-color,#5686fe); outline-offset:2px; }
.dsh-twk-sf textarea { display:block; box-sizing:border-box; width:100%; min-height:76px; max-height:180px; resize:vertical; padding:10px 12px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:12px; color:inherit; background:transparent; font:inherit; }
.dsh-twk-sf [data-answer] { max-height:210px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; margin:10px 0; }
.dsh-twk-sf [data-speaker=user] { margin:8px 0 6px auto; padding:6px 10px; width:fit-content; max-width:88%; border-radius:10px; background:var(--dsw-alias-interactive-bg-hover,#8882); }
.dsh-twk-sf [data-error] { color:var(--dsw-alias-state-error-primary,#b42318); }
.dsh-twk-sf [data-active="true"] { color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12)); }
@media(prefers-reduced-motion:reduce){.dsh-twk-sf{animation:none}.dsh-twk-sf select{transition:none}}
`
  doc.head.appendChild(style)
}

function selectionAnchor(win) {
  const selection = win?.getSelection?.()
  if (!selection?.rangeCount) return null
  const range = selection.getRangeAt(0)
  const rects = range.getClientRects?.()
  const rect = rects?.length ? rects[rects.length - 1] : range.getBoundingClientRect?.()
  if (!rect || !(rect.width || rect.height)) return null
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
}

function sessionIdFrom(ctx) {
  const byId = serviceOf(ctx, 'sessions')?.list?.getSnapshot?.()?.byId
  const current = byId && Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
  return typeof current?.id === 'string' ? current.id : ''
}

function position(element, anchor, win, gap = 10, others = []) {
  const margin = 12
  const width = Math.min(420, Math.max(0, win.innerWidth - margin * 2))
  const height = Math.min(560, Math.max(0, win.innerHeight - margin * 2))
  let left = Math.max(margin, Math.min((anchor?.right ?? win.innerWidth - width - margin) + gap, win.innerWidth - width - margin))
  let top = Math.max(margin, Math.min((anchor?.bottom ?? win.innerHeight - height - margin) + gap, win.innerHeight - height - margin))
  for (let i = 0; i < 6; i++) {
    const clash = others.some((other) => {
      const ox = parseFloat(other.style.left)
      const oy = parseFloat(other.style.top)
      return Number.isFinite(ox) && Number.isFinite(oy) && Math.abs(ox - left) < 18 && Math.abs(oy - top) < 18
    })
    if (!clash) break
    left = Math.max(margin, Math.min(left + 24, win.innerWidth - width - margin))
    top = Math.max(margin, Math.min(top + 24, win.innerHeight - height - margin))
  }
  element.style.left = `${left}px`
  element.style.top = `${top}px`
  element.style.maxHeight = `${height}px`
}

export function installSelectionFollowup(ctx, settingsStore, R = React) {
  if (!ctx || !settingsStore || typeof document === 'undefined' || !document.body || typeof serviceOf(ctx, 'slots')?.inject !== 'function') return () => {}
  const doc = document
  const win = window
  if (typeof win[CLEANUP_KEY] === 'function') { try { win[CLEANUP_KEY]() } catch { /* stale hot reload */ } }
  const slots = serviceOf(ctx, 'slots')
  let enabled = false
  let disposed = false
  let registration = null
  let topOrder = 0
  const windows = new Set()
  const settings = () => followupOptions((settingsStore.getSnapshot?.() ?? settingsStore.get?.())?.selectionOptions, true)
  function strings() { return localeMessages() }

  function createWindow(sessionId, selected, rect) {
    const text = clampSelectionText(selected)
    if (!sessionId || !text || !enabled || disposed) return null
    const state = {
      sessionId, selection: text, original: selected,
      contextMode: 'selection', history: [], controller: null, requestId: 0,
      phase: 'idle', error: '', asked: false, dragged: false,
      options: settings(), effort: 'inherit', anchor: rect,
    }
    state.effort = state.options.effort
    state.contextMode = state.options.mode === 'cache' ? 'cache' : state.options.context

    const panel = doc.createElement('section')
    panel.className = 'dsh-twk-sf'
    panel.hidden = false
    panel.setAttribute('role', 'dialog')
    panel.style.zIndex = String(2147483000 + (++topOrder))
    panel.innerHTML = '<header data-header><span data-title></span><button data-copy type="button"></button></header><div data-quote></div><nav data-modes></nav><div data-answer aria-live="polite"></div><textarea maxlength="4000" data-question></textarea><div data-usage></div><div data-error role="status"></div><footer data-actions></footer>'
    const $ = (selector) => panel.querySelector(selector)
    const header = $('[data-header]')
    const input = $('[data-question]')
    const thread = $('[data-answer]')
    const error = $('[data-error]')
    const stats = $('[data-usage]')
    const copy = $('[data-copy]')
    const overrides = doc.createElement('div')
    overrides.setAttribute('data-options', '')
    const effort = doc.createElement('select')
    const limit = doc.createElement('select')
    overrides.append(effort, limit)

    function bringToFront() {
      panel.style.zIndex = String(2147483000 + (++topOrder))
    }

    function setChoices(select, label, choices, value) {
      select.title = label
      select.setAttribute('aria-label', label)
      select.replaceChildren()
      for (const [id, choiceText] of choices) {
        const option = doc.createElement('option')
        option.value = String(id)
        option.textContent = choiceText
        select.appendChild(option)
      }
      select.value = String(value)
    }

    function resetOverrides() {
      const levels = ['lowest', 'inherit', 'low', 'medium', 'high']
      setChoices(effort, t('followups.effort'), levels.map(level => {
        const name = level === 'lowest' || level === 'inherit' ? `${level}Short` : level
        return [level, `${t('followups.effortShort')} · ${t(`followups.${name}`)}`]
      }), state.options.effort)
      const caps = new Set([256, 512, 1024, 2048, 4096, 8192, 16384, 32768, state.options.maxTokens])
      setChoices(limit, t('followups.maxTokens'), [...caps].sort((a, b) => a - b).map(n => [n, `${n} tokens`]), state.options.maxTokens)
    }

    function renderLabels() {
      const words = strings()
      panel.setAttribute('aria-label', words.title)
      $('[data-title]').textContent = words.title
      input.placeholder = words.placeholder
      input.setAttribute('aria-label', words.placeholder)
      input.readOnly = state.phase === 'loading'
      effort.disabled = input.readOnly || state.contextMode === 'cache'
      effort.value = state.contextMode === 'cache' ? 'inherit' : state.effort
      limit.disabled = input.readOnly
      for (const button of $('[data-modes]').querySelectorAll('button')) {
        const mode = button.getAttribute('data-mode')
        button.hidden = mode === 'cache' && state.options?.mode !== 'cache'
        button.textContent = mode === 'cache' ? t('followups.cache') : words[mode]
        button.disabled = state.phase === 'loading'
        button.setAttribute('data-active', String(state.contextMode === mode))
        button.setAttribute('aria-pressed', String(state.contextMode === mode))
      }
      const actions = $('[data-actions]')
      const stop = actions.querySelector('[data-stop]')
      const send = actions.querySelector('[data-send]')
      const closeBtn = actions.querySelector('[data-close]')
      stop.textContent = words.cancel
      stop.hidden = state.phase !== 'loading'
      send.hidden = !stop.hidden
      error.style.color = state.error ? '' : 'inherit'
      send.textContent = words.send
      closeBtn.textContent = words.close
      error.textContent = state.phase === 'loading' ? words.loading : (state.error || '')
    }

    function cancel() {
      state.requestId++
      if (state.controller) state.controller.abort()
      state.controller = null
      if (state.phase === 'loading') state.phase = 'idle'
      renderLabels()
    }

    let dragCleanup = null
    function close() {
      dragCleanup?.()
      dragCleanup = null
      cancel()
      panel.hidden = true
      panel.remove()
      windows.delete(winEntry)
    }

    const nav = $('[data-modes]')
    for (const mode of SELECTION_FOLLOWUP_MODES) {
      const button = doc.createElement('button')
      button.type = 'button'
      button.setAttribute('data-mode', mode)
      button.addEventListener('click', () => {
        if (state.phase === 'loading') return
        state.contextMode = mode
        renderLabels()
      })
      nav.appendChild(button)
    }
    const actions = $('[data-actions]')
    const stop = doc.createElement('button'); stop.type = 'button'; stop.setAttribute('data-stop', ''); stop.addEventListener('click', cancel)
    const send = doc.createElement('button'); send.type = 'button'; send.setAttribute('data-send', ''); send.addEventListener('click', () => { void submit() })
    const closeButton = doc.createElement('button'); closeButton.type = 'button'; closeButton.setAttribute('data-close', ''); closeButton.addEventListener('click', close)
    actions.append(overrides, stop, send, closeButton)

    effort.addEventListener('change', () => { state.effort = effort.value })
    copy.addEventListener('click', async () => {
      try { await win.navigator.clipboard.writeText(state.original); copy.textContent = t('followups.copied') }
      catch { copy.textContent = t('followups.copyFailed') }
    })
    panel.addEventListener('pointerdown', bringToFront, true)

    header.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target?.closest?.('button')) return
      event.preventDefault()
      bringToFront()
      const rectNow = panel.getBoundingClientRect?.()
      const parsedLeft = parseFloat(panel.style.left)
      const parsedTop = parseFloat(panel.style.top)
      const origLeft = Number.isFinite(parsedLeft) ? parsedLeft : (rectNow?.left ?? 0)
      const origTop = Number.isFinite(parsedTop) ? parsedTop : (rectNow?.top ?? 0)
      const startX = event.clientX
      const startY = event.clientY
      const width = rectNow?.width || Math.min(420, win.innerWidth - 24)
      const height = rectNow?.height || 200
      const onMove = (moveEvent) => {
        const margin = 12
        const maxLeft = Math.max(margin, win.innerWidth - width - margin)
        const maxTop = Math.max(margin, win.innerHeight - height - margin)
        const nextLeft = Math.max(margin, Math.min(origLeft + (moveEvent.clientX - startX), maxLeft))
        const nextTop = Math.max(margin, Math.min(origTop + (moveEvent.clientY - startY), maxTop))
        panel.style.left = `${nextLeft}px`
        panel.style.top = `${nextTop}px`
        state.dragged = true
      }
      const onUp = () => {
        dragCleanup?.()
        dragCleanup = null
      }
      dragCleanup = () => {
        doc.removeEventListener('pointermove', onMove, true)
        doc.removeEventListener('pointerup', onUp, true)
        doc.removeEventListener('pointercancel', onUp, true)
      }
      doc.addEventListener('pointermove', onMove, true)
      doc.addEventListener('pointerup', onUp, true)
      doc.addEventListener('pointercancel', onUp, true)
    })

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault()
        void submit()
      }
    })

    async function submit() {
      if (state.phase === 'loading') return
      const words = strings()
      const request = createSelectionFollowupRequest({
        sessionId: state.sessionId,
        selection: state.selection,
        question: input.value,
        contextMode: state.contextMode,
        history: state.history,
      })
      if (!request.question) { state.error = words.empty; renderLabels(); return }
      if (!request.sessionId || !enabled) return
      request.options = followupOptions({ ...state.options, effort: effort.value, maxTokens: Number(limit.value) }, true)
      if (request.options.mode === 'cache' && request.contextMode !== 'cache') request.options.mode = 'compact'
      if (request.options.mode === 'custom' && (!request.options.provider || !request.options.model)) {
        state.error = t('followups.choose'); renderLabels(); return
      }
      request.streamFormat = 'ndjson'
      cancel()
      state.asked = true
      const requestId = ++state.requestId
      const controller = new AbortController()
      state.controller = controller
      state.phase = 'loading'
      stats.textContent = ''
      state.error = ''
      thread.replaceChildren()
      for (const entry of [...state.history, { role: 'user', text: request.question }]) {
        const row = doc.createElement('div')
        row.setAttribute('data-speaker', entry.role)
        if (entry.role === 'assistant') renderSelectionMarkdown(doc, row, entry.text)
        else row.textContent = entry.text
        thread.appendChild(row)
      }
      const answer = doc.createElement('div')
      thread.appendChild(answer)
      thread.scrollTop = thread.scrollHeight
      renderLabels()
      try {
        const fetcher = win.fetch?.bind(win) || globalThis.fetch
        if (typeof fetcher !== 'function') throw new Error(words.failed)
        const response = await fetcher(`${apiOrigin(win)}${SELECTION_FOLLOWUP_API}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: controller.signal,
        })
        if (requestId !== state.requestId || state.sessionId !== request.sessionId) return
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error || words.failed)
        }
        const usage = await consumeSelectionStream(response, text => {
          if (requestId !== state.requestId || !text) return
          const follow = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 24
          answer.append(text)
          if (follow) thread.scrollTop = thread.scrollHeight
        })
        if (requestId !== state.requestId || state.sessionId !== request.sessionId) return
        state.history = [...state.history, { role: 'user', text: request.question }, { role: 'assistant', text: answer.textContent }].slice(-20)
        stats.textContent = followupUsageLabel(usage)
        renderSelectionMarkdown(doc, answer, answer.textContent)
        state.phase = 'idle'
        state.controller = null
        input.value = ''
        renderLabels()
      } catch (cause) {
        if (requestId !== state.requestId) return
        state.controller = null
        state.phase = cause?.name === 'AbortError' ? 'idle' : 'error'
        state.error = cause?.name === 'AbortError' ? '' : (cause?.message || words.failed)
        renderLabels()
      }
    }

    function reposition() {
      if (state.dragged) {
        const margin = 12
        const width = Math.min(420, Math.max(0, win.innerWidth - margin * 2))
        const height = Math.min(560, Math.max(0, win.innerHeight - margin * 2))
        const left = parseFloat(panel.style.left) || margin
        const top = parseFloat(panel.style.top) || margin
        panel.style.left = `${Math.max(margin, Math.min(left, win.innerWidth - width - margin))}px`
        panel.style.top = `${Math.max(margin, Math.min(top, win.innerHeight - height - margin))}px`
        panel.style.maxHeight = `${height}px`
      } else {
        position(panel, state.anchor, win)
      }
    }

    $('[data-quote]').textContent = text
    copy.textContent = t('followups.copy')
    resetOverrides()
    const winEntry = { panel, state, input, close, reposition }
    const otherPanels = [...windows].map(w => w.panel)
    doc.body.append(panel)
    position(panel, state.anchor, win, 10, otherPanels)
    windows.add(winEntry)
    renderLabels()
    input.focus({ preventScroll: true })
    return winEntry
  }

  function presentSelection(sessionId, selected, rect) {
    for (const w of [...windows]) {
      if (!w.state.asked && w.state.phase !== 'loading' && !w.input.value.trim()) w.close()
    }
    createWindow(sessionId, selected, rect)
  }

  function onPointerDown(event) {
    for (const w of [...windows]) {
      if (!w.state.asked && !w.panel.contains(event.target) && w.state.phase !== 'loading' && !w.input.value.trim()) {
        w.close()
      }
    }
  }
  function repositionAll() {
    for (const w of windows) w.reposition()
  }
  function onKeyDown(event) {
    if (event.key !== 'Escape') return
    for (const w of [...windows]) {
      if (!w.state.asked) w.close()
    }
  }
  function SelectionAction(props) {
    return R.createElement('button', {
      type: 'button', 'aria-label': strings().title,
      style: { background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit', padding: '5px 10px', fontSize: 13 },
      onPointerDown: event => event.preventDefault(),
      onClick: () => {
        const text = props.readText()
        const rect = selectionAnchor(win)
        props.clearSelection()
        props.dismiss()
        if (text) presentSelection(props.sessionId, text, rect)
      },
    }, strings().ask)
  }
  function enableEntry() {
    ensureStyles(doc)
    const name = 'conversation.chat.selection-actions'
    try {
      registration = slots.inject(name, () => slots.register({ name, id: 'tweakeroo-selection-followup', order: 30 }, SelectionAction))
    } catch {
      doc.getElementById(STYLE_ID)?.remove()
      return
    }
    doc.addEventListener('pointerdown', onPointerDown, true)
    doc.addEventListener('keydown', onKeyDown, true)
    win.addEventListener('resize', repositionAll)
  }
  function disableEntry() {
    if (typeof registration === 'function') registration()
    registration = null
    doc.removeEventListener('pointerdown', onPointerDown, true)
    doc.removeEventListener('keydown', onKeyDown, true)
    win.removeEventListener('resize', repositionAll)
    for (const w of [...windows]) w.close()
    doc.getElementById(STYLE_ID)?.remove()
  }
  function sameOptions(a, b) {
    if (a === b) return true
    if (!a || !b) return false
    return a.mode === b.mode && a.context === b.context && a.effort === b.effort &&
      a.maxTokens === b.maxTokens && a.timeout === b.timeout &&
      a.provider === b.provider && a.model === b.model
  }
  function sync() {
    const snapshot = settingsStore.get?.() ?? settingsStore.getSnapshot?.()
    const nextEnabled = snapshot?.selectionFollowup === true
    const nextOpts = settings()
    for (const w of [...windows]) {
      if (!w.state.asked && !sameOptions(w.state.options, nextOpts)) w.close()
    }
    if (nextEnabled === enabled || disposed) return
    enabled = nextEnabled
    if (enabled) enableEntry()
    else disableEntry()
  }
  const unsubscribe = settingsStore.subscribe?.(sync) || (() => {})
  const sessions = serviceOf(ctx, 'sessions')
  const unsubscribeSessions = sessions?.list?.subscribe?.(() => {
    const activeId = sessionIdFrom(ctx)
    for (const w of [...windows]) {
      if (!w.state.asked && w.state.sessionId && activeId !== w.state.sessionId) w.close()
    }
  }) || (() => {})
  const dispose = () => {
    if (disposed) return
    disposed = true
    unsubscribe()
    unsubscribeSessions()
    if (enabled) disableEntry()
    else for (const w of [...windows]) w.close()
    doc.getElementById(STYLE_ID)?.remove()
    if (win[CLEANUP_KEY] === dispose) win[CLEANUP_KEY] = null
  }
  sync()
  win[CLEANUP_KEY] = dispose
  return dispose
}
