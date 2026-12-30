// Selection follow-up entry point and floating composer (MIT).
import { apiGet, apiOrigin, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'
import { followupOptions } from '../../../host/services/followup-options.js'
import { followupUsageLabel } from './followup-suggestions.js'
import { PROMPT_POLISH_API } from './polish-engine.js'
import { createDomSelect } from '../../ui/primitives/select.js'

export const SELECTION_FOLLOWUP_API = '/plugins/tweakeroo/selection-followup'
export const SELECTION_FOLLOWUP_MODES = Object.freeze(['selection', 'recent', 'all', 'cache'])
export const SELECTION_FOLLOWUP_LIMITS = Object.freeze({ chars: 24000, turns: 80 })
const STYLE_ID = 'dsh-tweakeroo-selection-followup-style'
const CLEANUP_KEY = '__dshTweakerooSelectionFollowupCleanup'
const SF_MARGIN = 12
const SF_MIN_WIDTH = 420
const SF_AUTO_HEIGHT = 560
const SF_EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw']
const MESSAGES = {
  zh: { ask: '追问', title: '划词追问', selection: '仅选中', recent: '近五轮', all: '全部', send: '发送', cancel: '取消', close: '关闭', pin: '固定窗口', unpin: '取消固定', modelLabel: '追问模型', modelAuto: '跟随', placeholder: '继续追问…', loading: '正在回答…', failed: '请求失败', empty: '请输入问题' },
  en: { ask: 'Follow up', title: 'Ask about selection', selection: 'Selection', recent: 'Last 5 turns', all: 'All', send: 'Send', cancel: 'Stop', close: 'Close', pin: 'Pin window', unpin: 'Unpin window', modelLabel: 'Follow-up model', modelAuto: 'Auto', placeholder: 'Ask a follow-up…', loading: 'Answering…', failed: 'Request failed', empty: 'Enter a question' },
}
const sfPinIconSvg = pinned => `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M10 1.7l3.2 2.2-2.3 4.2.6 3.5-.8 1.1-8.2-5.7.8-1.1 3.5-.6Z" fill="${pinned ? 'currentColor' : 'none'}"/><path d="M6.6 9.9l-3 4.3" stroke-linecap="round"/></svg>`
const SF_CLOSE_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
const SF_SEND_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.2 1.8L7.3 8.7"/><path d="M14.2 1.8L9.6 14.2l-2.3-5.5L1.8 6.4l12.4-4.6Z"/></svg>'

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
.dsh-twk-sf-action { padding:5px 10px; border:0; border-radius:0; background:transparent; color:var(--dsw-alias-label-primary,inherit); font:var(--dsw-font-xs-13,13px/20px var(--dsw-font-family,system-ui,sans-serif)); white-space:nowrap; cursor:pointer }
.dsh-twk-sf-action:focus-visible { background:var(--dsw-alias-button-floating-hover,var(--dsw-alias-interactive-bg-hover)) }
@media(hover:hover){.dsh-twk-sf-action:hover{background:var(--dsw-alias-button-floating-hover,var(--dsw-alias-interactive-bg-hover))}}
.dsh-twk-sf {
  --sf-blue:var(--dsw-alias-brand-primary,var(--ds-accent-primary,#4d6bfe));
  position:fixed; z-index:2147483000; box-sizing:border-box; display:flex; flex-direction:column; overflow:visible;
  padding:16px; border:0; border-radius:18px; corner-shape:round;
  color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-bg-layer-2,#fff);
  box-shadow:0 1px 6px color-mix(in srgb,var(--sf-blue) 14%,transparent),0 10px 32px color-mix(in srgb,var(--sf-blue) 16%,transparent);
  font:14px/1.5 var(--dsw-font-family,system-ui,sans-serif); animation:dsh-twk-sf-in 150ms cubic-bezier(.22,1,.36,1);
}
.dsh-twk-sf[hidden],.dsh-twk-sf [hidden] { display:none !important; }
.dsh-twk-sf:has([data-resize]:is(:hover,:active)) { box-shadow:0 0 8px color-mix(in srgb,var(--sf-blue) 26%,transparent),0 10px 32px color-mix(in srgb,var(--sf-blue) 22%,transparent) }
.dsh-twk-sf [data-resize] { position:absolute; width:20px; height:20px; touch-action:none; user-select:none }
.dsh-twk-sf [data-resize*="n"] { top:-5px }
.dsh-twk-sf [data-resize*="s"] { bottom:-5px }
.dsh-twk-sf [data-resize*="w"] { left:-5px }
.dsh-twk-sf [data-resize*="e"] { right:-5px }
.dsh-twk-sf :is([data-resize="n"],[data-resize="s"]) { left:15px; right:15px; width:auto; height:12px }
.dsh-twk-sf :is([data-resize="e"],[data-resize="w"]) { top:15px; bottom:15px; height:auto; width:12px }
.dsh-twk-sf [data-body] { display:flex; flex-direction:column; flex:1 1 auto; min-height:0; min-width:0 }
.dsh-twk-sf [data-body] > * { min-width:0 }
.dsh-twk-sf :is(header,footer,nav,[data-quote],[data-usage],[data-error],textarea) { flex:none }
.dsh-twk-sf header { display:flex; align-items:center; justify-content:space-between; gap:8px; font-weight:600; cursor:grab; user-select:none; touch-action:none }
.dsh-twk-sf header:active { cursor:grabbing }
.dsh-twk-sf [data-head-actions] { display:inline-flex; align-items:center; gap:6px; flex-shrink:0 }
.dsh-twk-sf header button { width:28px; height:28px; min-height:28px; padding:0; border-radius:50%; display:inline-grid; place-items:center; cursor:pointer; color:var(--dsw-alias-label-secondary,inherit); transition:background-color 140ms ease,color 140ms ease,border-color 140ms ease }
.dsh-twk-sf header button:hover { background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12)); color:var(--dsw-alias-label-primary,inherit) }
.dsh-twk-sf [data-pin][aria-pressed="true"] { color:var(--ds-accent-primary,#4d6bfe); border-color:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 45%,transparent); background:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 13%,transparent) }
.dsh-twk-sf [data-usage] { font-size:11.5px; margin-top:6px; color:var(--dsw-alias-label-secondary,inherit); font-variant-numeric:tabular-nums }
.dsh-twk-sf [data-usage]:empty { margin-top:0 }
.dsh-twk-sf pre,.dsh-twk-sf code { font:12.5px/1.5 ui-monospace,monospace; background:#8882; padding:2px 4px; border-radius:5px }
.dsh-twk-sf pre { padding:8px; overflow:auto }
.dsh-twk-sf [data-quote] { min-height:1.5em; max-height:74px; overflow:auto; margin-top:10px; padding:2px 10px; border-inline-start:3px solid var(--ds-accent-primary,#4d6bfe); font-size:13px; overflow-wrap:anywhere; white-space:pre-wrap }
.dsh-twk-sf nav,.dsh-twk-sf footer { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px }
.dsh-twk-sf footer { flex-wrap:nowrap; justify-content:flex-end; align-items:center; gap:5px }
.dsh-twk-sf [data-options] { display:flex; flex:1 1 auto; gap:5px; margin-inline-end:auto; min-width:0; flex-wrap:nowrap; align-items:center }
.dsh-twk-sf select:hover:not(:disabled) { background-color:var(--dsw-alias-interactive-bg-hover,#8882) }
.dsh-twk-sf option { background:var(--dsw-alias-bg-layer-2,Canvas); color:var(--dsw-alias-label-primary,CanvasText) }
.dsh-twk-sf select:disabled { opacity:.6; cursor:default }
.dsh-twk-sf button[data-send] { display:inline-flex; align-items:center; justify-content:center; gap:5px; flex-shrink:0; white-space:nowrap; color:white; background:var(--ds-accent-primary,#3655dd); border-color:transparent }
.dsh-twk-sf button[data-stop] { flex-shrink:0; white-space:nowrap }
.dsh-twk-sf nav button { font-size:12px; padding:4px 10px; min-height:30px }
.dsh-twk-sf [data-error] { max-height:4.5em; overflow:auto; font-size:12px; overflow-wrap:anywhere; color:var(--dsw-alias-state-error-primary,#b42318) }
.dsh-twk-sf button { min-height:36px; padding:6px 11px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:10px; color:inherit; background:transparent; cursor:pointer; font:inherit; }
.dsh-twk-sf :is(button,select):focus-visible { outline:2px solid var(--sf-blue); outline-offset:2px; }
.dsh-twk-sf textarea { display:block; box-sizing:border-box; width:100%; min-height:76px; max-height:180px; resize:vertical; padding:10px 12px; border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24)); border-radius:12px; color:inherit; background:transparent; font:inherit; }
.dsh-twk-sf textarea:focus-visible { outline:2px solid transparent; border-color:var(--sf-blue); box-shadow:0 0 0 3px color-mix(in srgb,var(--sf-blue) 13%,transparent) }
.dsh-twk-sf [data-answer] { flex:1 1 auto; min-height:0; overflow:auto; overscroll-behavior:contain; white-space:pre-wrap; overflow-wrap:anywhere; margin:10px 0; }
.dsh-twk-sf [data-answer]:empty { margin-bottom:0 }
.dsh-twk-sf [data-speaker=user] { margin:8px 0 6px auto; padding:6px 10px; width:fit-content; max-width:88%; border-radius:10px; background:var(--dsw-alias-interactive-bg-hover,#8882); }
.dsh-twk-sf [data-active="true"] { color:var(--dsw-alias-label-primary,inherit); background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12)); }
@media(max-height:540px) {
  .dsh-twk-sf { padding-block:10px }
  .dsh-twk-sf [data-body] { margin:-4px; padding:4px; overflow:auto; scrollbar-width:none }
  .dsh-twk-sf [data-quote] { max-height:40px }
  .dsh-twk-sf [data-answer]:not(:empty) { min-height:48px }
  .dsh-twk-sf textarea { min-height:48px; max-height:20vh; padding-block:6px }
}
@media(prefers-reduced-motion:no-preference){.dsh-twk-sf,.dsh-twk-sf textarea{transition:box-shadow 150ms ease,border-color 150ms ease}}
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

function readModelCatalog(ctx, sessionId) {
  const dirSnap = serviceOf(ctx, 'modelDirectories')?.directoryFor?.(sessionId)?.store?.getSnapshot?.()
  if (!dirSnap || typeof dirSnap !== 'object') return null
  const sel = dirSnap.current ?? dirSnap.selection ?? dirSnap.selected
  const current = sel?.provider && sel?.model ? { provider: sel.provider, model: sel.model } : null
  const groups = Array.isArray(dirSnap.groups)
    ? dirSnap.groups
    : (Array.isArray(dirSnap.providers) ? dirSnap.providers : (Array.isArray(dirSnap.catalog?.providers) ? dirSnap.catalog.providers : []))
  const models = []
  for (const g of groups) {
    const provider = g?.id || g?.provider
    if (!provider) continue
    const providerName = g?.name || provider
    for (const m of (Array.isArray(g?.models) ? g.models : [])) {
      const model = m?.id || m?.model
      if (!model) continue
      const rawEfforts = m?.reasoning?.efforts ?? m?.reasoning?.levels ?? m?.efforts
      const efforts = Array.isArray(rawEfforts)
        ? rawEfforts.flatMap((e) => {
          const id = typeof e === 'string' ? e : (e?.id ?? e?.value ?? '')
          return id ? [{ id, name: typeof e === 'string' ? id : (e?.name ?? e?.label ?? id) }] : []
        })
        : null
      models.push({ provider, providerName, model, name: m?.name || model, efforts })
    }
  }
  return { current, models }
}

function formatEffortLabel(id, customName) {
  if (id === 'lowest') return t('followups.lowestShort')
  if (id === 'inherit') return t('followups.inheritShort')
  if (customName) return customName
  const fallback = { low: t('followups.low'), medium: t('followups.medium'), high: t('followups.high') }
  return fallback[id] || id
}

// An empty edge moves the panel. When resizing, keep the opposite edge fixed.
export function selectionPanelRect(win, rect, edge = '', dx = 0, dy = 0) {
  function axis(viewport, start, size, minimum, delta, near, far) {
    const limit = Math.max(SF_MARGIN, viewport - SF_MARGIN)
    const length = Math.min(limit - SF_MARGIN, Math.max(minimum, size))
    const offset = Math.max(SF_MARGIN, Math.min(start + (edge ? 0 : delta), limit - length))
    if (edge.includes(near)) {
      const end = offset + length
      const next = Math.min(end - SF_MARGIN, Math.max(minimum, length - delta))
      return [end - next, next]
    }
    if (edge.includes(far)) return [offset, Math.min(limit - offset, Math.max(minimum, length + delta))]
    return [offset, length]
  }
  const [left, width] = axis(win.innerWidth, rect.left, rect.width ?? SF_MIN_WIDTH, SF_MIN_WIDTH, dx, 'w', 'e')
  const [top, height] = axis(win.innerHeight, rect.top, rect.height ?? SF_AUTO_HEIGHT, rect.minHeight ?? SF_AUTO_HEIGHT, dy, 'n', 's')
  return { left, top, width, height }
}

function initialSelectionPanelRect(win, anchor, others, height) {
  let rect = selectionPanelRect(win, {
    left: (anchor?.right ?? win.innerWidth) + 10, top: (anchor?.bottom ?? win.innerHeight) + 10,
    height, minHeight: height,
  })
  for (let i = 0; i < 6; i++) {
    const clash = others.some((other) => {
      const ox = parseFloat(other.style.left)
      const oy = parseFloat(other.style.top)
      return Math.abs(ox - rect.left) < 18 && Math.abs(oy - rect.top) < 18
    })
    if (!clash) break
    rect = selectionPanelRect(win, { ...rect, minHeight: height }, '', 24, 24)
  }
  return rect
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
  let remoteCatalog = null
  let remoteFetch = null
  const windows = new Set()
  const settings = () => followupOptions((settingsStore.getSnapshot?.() ?? settingsStore.get?.())?.selectionOptions, true)
  function strings() { return localeMessages() }

  function resolveCatalog(sessionId) {
    const local = readModelCatalog(ctx, sessionId)
    if (local?.models?.length) return local
    return remoteCatalog ? { current: local?.current || null, models: remoteCatalog } : local
  }

  function ensureRemoteCatalog() {
    if (remoteCatalog || remoteFetch || typeof win.fetch !== 'function') return
    remoteFetch = apiGet(PROMPT_POLISH_API, win.fetch.bind(win), win).then((res) => {
      if (Array.isArray(res?.models) && res.models.length) {
        remoteCatalog = res.models
        for (const w of windows) w.refreshModelChoices?.()
      }
    }).catch(() => {}).finally(() => { remoteFetch = null })
  }

  function createWindow(sessionId, selected, rect) {
    const text = clampSelectionText(selected)
    if (!sessionId || !text || !enabled || disposed) return null
    const opts = settings()
    const initialModelValue = opts.mode === 'custom' && opts.provider && opts.model
      ? JSON.stringify([opts.provider, opts.model])
      : ''
    const state = {
      sessionId, selection: text,
      contextMode: 'selection', history: [], controller: null, requestId: 0,
      phase: 'idle', error: '', asked: false, pinned: false,
      options: opts, effort: opts.effort, maxTokens: opts.maxTokens, modelValue: initialModelValue,
      effortSupported: true, anchor: rect,
    }
    state.contextMode = state.options.mode === 'cache' ? 'cache' : state.options.context

    const panel = doc.createElement('section')
    panel.className = 'dsh-twk-sf'
    panel.hidden = false
    panel.setAttribute('role', 'dialog')
    panel.style.zIndex = String(2147483000 + (++topOrder))
    panel.innerHTML = `<header data-header><span data-title></span><span data-head-actions><button data-pin type="button"></button><button data-close type="button"></button></span></header>
      <div data-body>
        <div data-quote></div><nav data-modes></nav><div data-answer aria-live="polite"></div>
        <textarea maxlength="4000" data-question></textarea><div data-usage></div><div data-error role="status"></div>
      </div>
      <footer data-actions></footer>`
    const $ = (selector) => panel.querySelector(selector)
    const header = $('[data-header]')
    const input = $('[data-question]')
    const thread = $('[data-answer]')
    const error = $('[data-error]')
    const stats = $('[data-usage]')
    const pinBtn = $('[data-pin]')
    const closeBtn = $('[data-close]')
    closeBtn.innerHTML = SF_CLOSE_ICON_SVG
    const overrides = doc.createElement('div')
    overrides.setAttribute('data-options', '')
    const modelCtrl = createDomSelect(doc, win, {
      ariaLabel: strings().modelLabel,
      maxWidth: 112,
      menuMinWidth: 210,
      size: 'sm',
      onChange: (val) => {
        state.modelValue = val
        syncEffortChoices(resolveCatalog(state.sessionId))
        renderLabels()
      },
    })
    modelCtrl.el.setAttribute('data-model', '')
    const effortCtrl = createDomSelect(doc, win, {
      ariaLabel: t('followups.effort'),
      maxWidth: 82,
      menuMinWidth: 136,
      size: 'sm',
      onChange: (val) => { state.effort = val },
    })
    effortCtrl.el.setAttribute('data-effort', '')
    const limitCtrl = createDomSelect(doc, win, {
      ariaLabel: t('followups.maxTokens'),
      maxWidth: 102,
      menuMinWidth: 132,
      size: 'sm',
      onChange: (val) => { state.maxTokens = Number(val) },
    })
    limitCtrl.el.setAttribute('data-limit', '')
    overrides.append(modelCtrl.el, effortCtrl.el, limitCtrl.el)

    function bringToFront() {
      panel.style.zIndex = String(2147483000 + (++topOrder))
    }

    function syncEffortChoices(catalog) {
      let target = catalog?.current || null
      if (state.modelValue) {
        try {
          const [provider, model] = JSON.parse(state.modelValue)
          if (provider && model) target = { provider, model }
        } catch { /* ignore */ }
      }
      const entry = target && catalog?.models?.find(m => m.provider === target.provider && m.model === target.model)
      let rawChoices
      if (entry && Array.isArray(entry.efforts)) {
        if (entry.efforts.length === 0) {
          state.effortSupported = false
          rawChoices = [['inherit', formatEffortLabel('inherit')]]
        } else {
          state.effortSupported = true
          const seen = new Set(['inherit'])
          rawChoices = [
            ['inherit', formatEffortLabel('inherit')],
            ...entry.efforts.flatMap(e => {
              if (seen.has(e.id)) return []
              seen.add(e.id)
              return [[e.id, formatEffortLabel(e.id, e.name)]]
            }),
          ]
        }
      } else {
        state.effortSupported = true
        rawChoices = ['inherit', 'low', 'medium', 'high'].map(id => [id, formatEffortLabel(id)])
      }
      const ids = rawChoices.map(([id]) => id)
      if (!ids.includes(state.effort)) state.effort = ids.includes(state.options.effort) ? state.options.effort : 'inherit'
      effortCtrl.setGroups(
        [{ label: '', options: rawChoices.map(([id, label]) => ({ value: id, label })) }],
        state.effort,
        t('followups.effort'),
      )
    }

    function refreshModelChoices() {
      const words = strings()
      const catalog = resolveCatalog(state.sessionId)
      const currentEntry = catalog?.current && catalog.models?.find(m => m.provider === catalog.current.provider && m.model === catalog.current.model)
      const autoLabel = currentEntry ? `${words.modelAuto} (${currentEntry.name})` : words.modelAuto
      const groups = [{ label: '', options: [{ value: '', label: autoLabel }] }]
      const byProvider = new Map()
      const knownValues = new Set([''])
      for (const m of (catalog?.models || [])) {
        const value = JSON.stringify([m.provider, m.model])
        knownValues.add(value)
        const groupKey = m.providerName || m.provider
        let grp = byProvider.get(groupKey)
        if (!grp) {
          grp = { label: groupKey, options: [] }
          byProvider.set(groupKey, grp)
        }
        grp.options.push({ value, label: m.name || m.model })
      }
      for (const grp of byProvider.values()) groups.push(grp)
      if (state.modelValue && !knownValues.has(state.modelValue)) {
        try {
          const [, m] = JSON.parse(state.modelValue)
          groups[0].options.push({ value: state.modelValue, label: m })
        } catch { state.modelValue = '' }
      }
      modelCtrl.setGroups(groups, state.modelValue, words.modelLabel)
      syncEffortChoices(catalog)
      if (!catalog?.models?.length) ensureRemoteCatalog()
    }

    function resetOverrides() {
      refreshModelChoices()
      const caps = new Set([256, 512, 1024, 2048, 4096, 8192, 16384, 32768, state.options.maxTokens])
      limitCtrl.setGroups(
        [{ label: '', options: [...caps].sort((a, b) => a - b).map(n => ({ value: String(n), label: `${n} tokens` })) }],
        String(state.maxTokens),
        t('followups.maxTokens'),
      )
    }

    function renderLabels() {
      const words = strings()
      panel.setAttribute('aria-label', words.title)
      $('[data-title]').textContent = words.title
      input.placeholder = words.placeholder
      input.setAttribute('aria-label', words.placeholder)
      input.readOnly = state.phase === 'loading'
      const lockedByCache = state.contextMode === 'cache'
      modelCtrl.disabled = input.readOnly || lockedByCache
      modelCtrl.setValue(lockedByCache ? '' : state.modelValue)
      effortCtrl.disabled = input.readOnly || lockedByCache || !state.effortSupported
      effortCtrl.setValue(lockedByCache || !state.effortSupported ? 'inherit' : state.effort)
      limitCtrl.disabled = input.readOnly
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
      stop.textContent = words.cancel
      stop.hidden = state.phase !== 'loading'
      send.hidden = !stop.hidden
      error.style.color = state.error ? '' : 'inherit'
      sendText.textContent = words.send
      send.setAttribute('aria-label', words.send)
      const pinLabel = state.pinned ? words.unpin : words.pin
      pinBtn.setAttribute('aria-pressed', String(state.pinned))
      pinBtn.setAttribute('title', pinLabel)
      pinBtn.setAttribute('aria-label', pinLabel)
      pinBtn.innerHTML = sfPinIconSvg(state.pinned)
      closeBtn.setAttribute('title', words.close)
      closeBtn.setAttribute('aria-label', words.close)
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
      heightObserver?.disconnect()
      modelCtrl.dispose()
      effortCtrl.dispose()
      limitCtrl.dispose()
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
    const sendText = doc.createElement('span')
    const sendIcon = doc.createElement('span')
    sendIcon.setAttribute('aria-hidden', 'true')
    sendIcon.style.cssText = 'display:inline-flex;align-items:center'
    sendIcon.innerHTML = SF_SEND_ICON_SVG
    send.append(sendText, sendIcon)
    actions.append(overrides, stop, send)

    pinBtn.addEventListener('click', () => {
      state.pinned = !state.pinned
      renderLabels()
    })
    closeBtn.addEventListener('click', close)
    panel.addEventListener('pointerdown', bringToFront, true)

    let frame, manualFrame = null
    function setSize(width, height = 0) {
      const available = Math.max(0, win.innerHeight - 2 * SF_MARGIN)
      panel.style.width = `${Math.max(0, Math.min(width, win.innerWidth - 2 * SF_MARGIN))}px`
      // Short content sets the initial height. A vertical drag can extend the normal cap.
      panel.style.minHeight = height ? `${Math.min(height, available)}px` : ''
      panel.style.maxHeight = `${Math.min(Math.max(height, SF_AUTO_HEIGHT), available)}px`
    }
    function setPosition(next) {
      frame = next
      panel.style.left = `${next.left}px`
      panel.style.top = `${next.top}px`
    }

    function startDrag(event, edge = '') {
      if (event.button !== 0 || event.isPrimary === false || dragCleanup || event.target?.closest?.('button')) return
      event.preventDefault()
      const vertical = edge.includes('n') || edge.includes('s')
      const height = panel.offsetHeight || frame.height
      const origin = { ...frame, height, minHeight: height }
      if (vertical && manualFrame?.height) {
        // Measure once per gesture, without the previous resize or the opening transform.
        setSize(origin.width)
        origin.minHeight = panel.offsetHeight || SF_AUTO_HEIGHT
        setSize(origin.width, manualFrame.height)
      }
      const { currentTarget: handle, pointerId, clientX, clientY } = event
      const follow = edge && thread.scrollHeight - thread.scrollTop - thread.clientHeight < 24
      const gesture = new AbortController()
      const options = { capture: true, signal: gesture.signal }
      handle.setPointerCapture?.(pointerId)
      doc.addEventListener('pointermove', (move) => {
        if (move.pointerId !== pointerId) return
        const next = selectionPanelRect(win, origin, edge, move.clientX - clientX, move.clientY - clientY)
        manualFrame = { ...next, height: vertical ? next.height : manualFrame?.height }
        setSize(next.width, manualFrame.height)
        setPosition(next)
      }, options)
      const onUp = (end) => {
        if (end.pointerId === pointerId) dragCleanup?.()
      }
      dragCleanup = () => {
        dragCleanup = null
        gesture.abort()
        if (handle.hasPointerCapture?.(pointerId)) handle.releasePointerCapture(pointerId)
        keepVisible()
        if (follow) thread.scrollTop = thread.scrollHeight
      }
      doc.addEventListener('pointerup', onUp, options)
      doc.addEventListener('pointercancel', onUp, options)
      handle.addEventListener('lostpointercapture', onUp, options)
      win.addEventListener('blur', dragCleanup, { signal: gesture.signal })
    }
    header.addEventListener('pointerdown', startDrag)
    for (const edge of SF_EDGES) {
      const handle = doc.createElement('span')
      handle.setAttribute('data-resize', edge)
      handle.setAttribute('aria-hidden', 'true')
      handle.style.cursor = `${edge}-resize`
      handle.addEventListener('pointerdown', event => startDrag(event, edge))
      panel.append(handle)
    }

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
      if (state.contextMode === 'cache') {
        request.options = followupOptions({ ...state.options, mode: 'cache', effort: 'inherit', maxTokens: state.maxTokens }, true)
      } else if (state.modelValue) {
        let provider = '', model = ''
        try { [provider, model] = JSON.parse(state.modelValue) } catch { /* ignore */ }
        request.options = followupOptions({
          ...state.options, mode: 'custom', provider, model,
          effort: state.effortSupported ? state.effort : 'inherit',
          maxTokens: state.maxTokens,
        }, true)
      } else {
        request.options = followupOptions({
          ...state.options,
          mode: state.options.mode === 'custom' ? 'compact' : state.options.mode,
          provider: '', model: '',
          effort: state.effortSupported ? state.effort : 'inherit',
          maxTokens: state.maxTokens,
        }, true)
      }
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

    function reposition(others = []) {
      dragCleanup?.()
      setSize(manualFrame?.width ?? SF_MIN_WIDTH, manualFrame?.height)
      const height = panel.offsetHeight || manualFrame?.height || SF_AUTO_HEIGHT
      setPosition(manualFrame
        ? selectionPanelRect(win, { ...manualFrame, height, minHeight: height })
        : initialSelectionPanelRect(win, state.anchor, others, height))
    }

    // Keep the composer visible if streaming text grows a compact panel near the bottom.
    function keepVisible() {
      if (dragCleanup || panel.hidden) return
      const height = panel.offsetHeight
      const top = Math.max(SF_MARGIN, win.innerHeight - height - SF_MARGIN)
      if (frame.top > top) setPosition({ ...frame, top, height })
    }
    const heightObserver = win.ResizeObserver && new win.ResizeObserver(keepVisible)
    $('[data-quote]').textContent = text
    resetOverrides()
    const winEntry = { panel, state, input, close, reposition, refreshModelChoices }
    const otherPanels = [...windows].map(w => w.panel)
    renderLabels()
    doc.body.append(panel)
    reposition(otherPanels)
    heightObserver?.observe(panel)
    windows.add(winEntry)
    input.focus({ preventScroll: true })
    return winEntry
  }

  const isSticky = w => w.state.asked || w.state.pinned

  function presentSelection(sessionId, selected, rect) {
    for (const w of [...windows]) {
      if (!isSticky(w) && w.state.phase !== 'loading' && !w.input.value.trim()) w.close()
    }
    createWindow(sessionId, selected, rect)
  }

  function onPointerDown(event) {
    if (event.target?.closest?.('.dsh-tk-select-menu')) return
    for (const w of [...windows]) {
      if (!isSticky(w) && !w.panel.contains(event.target) && w.state.phase !== 'loading' && !w.input.value.trim()) {
        w.close()
      }
    }
  }
  function repositionAll() {
    for (const w of windows) w.reposition()
  }
  function onKeyDown(event) {
    if (event.key !== 'Escape') return
    if (doc.querySelector?.('.dsh-tk-select-menu')) return
    for (const w of [...windows]) {
      if (!isSticky(w)) w.close()
    }
  }
  function SelectionAction(props) {
    return R.createElement('button', {
      type: 'button', 'aria-label': strings().title,
      className: 'dsh-twk-sf-action',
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
      if (!isSticky(w) && !sameOptions(w.state.options, nextOpts)) w.close()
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
      if (!isSticky(w) && w.state.sessionId && activeId !== w.state.sessionId) w.close()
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
