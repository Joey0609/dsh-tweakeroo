// Follow-up suggestions for the newest closed Turn in the native Turn-tail slot.
import { apiOrigin, serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'
import { followupOptions } from '../../../host/services/followup-options.js'
import { shareSuggestion } from '../../../host/services/followup-requests.js'

export const FOLLOWUP_SUGGESTIONS_API = '/plugins/tweakeroo/followup-suggestions'
export const FOLLOWUP_SUGGESTIONS_DEFAULTS = Object.freeze({ followupSuggestions: false, followupCount: 3 })
const FOLLOWUP_CACHE_LIMIT = 40
const FOLLOWUP_CACHE = new Map()
const FOLLOWUP_IN_FLIGHT = new Map()

export function normalizeFollowupCount(value) {
  const count = Number(value)
  return Number.isFinite(count) ? Math.max(1, Math.min(3, Math.trunc(count))) : FOLLOWUP_SUGGESTIONS_DEFAULTS.followupCount
}

export function isLatestClosedTurn(turnRecord, timeline) {
  const turn = turnRecord?.turn
  const order = timeline?.turnOrder
  return turnRecord?.status === 'closed'
    && Number.isInteger(turn)
    && Array.isArray(order)
    && order.length > 0
    && order[order.length - 1] === turn
}

export function followupRequestKey(sessionId, turn, seq) {
  return `${String(sessionId ?? '')}|${String(turn ?? '')}|${String(seq ?? '')}`
}

export function mergeSuggestionIntoDraft(draft, suggestion) {
  const current = typeof draft === 'string' ? draft : ''
  const next = typeof suggestion === 'string' ? suggestion.trim() : ''
  if (!next) return current
  if (!current) return next
  return `${current}${/\s$/.test(current) ? '' : '\n'}${next}`
}

export function createFollowupRequest({ sessionId, turn, seq, count, refresh = false }) {
  if (!sessionId || !Number.isInteger(turn) || !Number.isFinite(seq)) return null
  return { sessionId, turn, seq, count: normalizeFollowupCount(count), refresh: refresh === true }
}

function readSettings(store) {
  try {
    const value = store?.get?.() ?? store?.getSnapshot?.() ?? {}
    return { enabled: value?.followupSuggestions === true }
  } catch {
    return { enabled: false }
  }
}

function cacheGet(key) {
  const value = FOLLOWUP_CACHE.get(key)
  if (!value) return undefined
  FOLLOWUP_CACHE.delete(key)
  FOLLOWUP_CACHE.set(key, value)
  return value
}

function cacheSet(key, result) {
  if (!result.items.length) return
  FOLLOWUP_CACHE.delete(key)
  FOLLOWUP_CACHE.set(key, { items: result.items, reused: true })
  while (FOLLOWUP_CACHE.size > FOLLOWUP_CACHE_LIMIT) FOLLOWUP_CACHE.delete(FOLLOWUP_CACHE.keys().next().value)
}

function dedupeItems(items, count) {
  const seen = new Set()
  return items.flatMap((item) => {
    if (typeof item !== 'string') return []
    const text = item.trim()
    const normalized = text.toLocaleLowerCase()
    if (!text || seen.has(normalized)) return []
    seen.add(normalized)
    return [text]
  }).slice(0, count)
}

export function followupUsageLabel(usage, reused) {
  if (reused) return ''
  if (!Number.isSafeInteger(usage?.read) || !Number.isSafeInteger(usage?.total)) return t('followups.unknown')
  const ratio = usage.total ? ` · ${(100 * usage.read / usage.total).toFixed(1)}%` : ''
  return `${t('followups.hit')} ${usage.read.toLocaleString()} / ${usage.total.toLocaleString()} tokens${ratio}`
}

function suggestionCacheKey(request) {
  return JSON.stringify([request.sessionId, request.turn, request.seq, request.count, request.options])
}

function suggestionFailure(reason, request, status) {
  const en = t('demo.locale') === 'en'
  const detail = String(reason || '').trim()
  const contextErrors = {
    'Invalid turn coordinates': '轮次或事件序号无效',
    'Closing event not found': '未读取到本轮结尾事件',
    'Turn ended without a closing reply': '本轮没有可用的结尾回复（turn/end）',
    'Closing reply interrupted': '本轮回复已中断',
    'No assistant message in session context': '会话上下文中没有助手消息',
    'Closing reply differs from latest assistant message': '本轮结尾回复与上下文中最后一条助手消息的 ID 不一致',
    'New user message after closing reply': '本轮回复后已有新的用户消息',
    'Closing reply contains no text': '本轮助手回复没有可提取的正文',
  }
  const known = {
    'No valid suggestions': en ? 'No valid suggestions in the model output' : '模型输出中没有可解析的追问建议',
    'Empty model response': en ? 'Model returned no text' : '模型没有返回正文',
    'Tool calls are disabled for follow-ups': en ? 'Model requested a tool instead of suggestions' : '模型请求调用工具，追问建议不支持工具调用',
    'Session unavailable': en ? 'Session unavailable' : '无法读取当前会话',
    'Session prefix unavailable': en ? 'Session prefix unavailable' : '无法获取会话前缀',
    'No configured model': en ? 'No configured model' : '未找到可用的追问模型',
    'Too many requests': en ? 'Too many concurrent requests' : '同时生成追问的请求过多',
  }
  let message = Object.hasOwn(known, detail) ? known[detail] : detail
  if (Object.hasOwn(contextErrors, detail) || /^(Expected assistant\/message, received |Closing reply belongs to turn )/.test(detail)) {
    const cause = en ? detail : contextErrors[detail] ?? detail.replace('Expected assistant/message, received ', '预期助手回复，实际事件为 ').replace('Closing reply belongs to turn ', '结尾回复实际所属轮次：')
    message = `${cause} (turn=${request.turn}, seq=${request.seq})`
  } else if (/^max-tokens: \d+$/.test(detail)) {
    message = `${en ? 'Output limit reached' : '已达到输出上限'} (${detail})`
  } else if (/^The operation was aborted due to timeout\.?$/i.test(detail)) {
    const seconds = request.options.timeoutMs / 1000
    message = en ? `Request timed out after ${seconds}s` : `请求超时（${seconds} 秒）`
  }
  // Provider diagnostics may include a credential or a signed request URL.
  message = message.replace(/\bBearer\s+\S+|\bsk-[\w-]{8,}/gi, '[redacted]')
    .replace(/(\b(?:api[-_]?key|access_token|token|secret|password|authorization)\b["']?\s*[:=]\s*["']?)[^\s&"',}]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ').slice(0, 500)
  const prefix = en ? 'Follow-up failed' : '追问生成失败'
  return { error: `${prefix}${status ? ` (HTTP ${status})` : ''}: ${message}` }
}

async function requestSuggestions(fetcher, request, signal) {
  const key = suggestionCacheKey(request)
  const flightKey = request.refresh ? `${key}|refresh` : key
  if (!request.refresh) {
    const cached = cacheGet(key)
    if (cached) return cached
  }
  try {
    return await shareSuggestion(FOLLOWUP_IN_FLIGHT, flightKey, signal, async sharedSignal => {
      const response = await fetcher(`${apiOrigin()}${FOLLOWUP_SUGGESTIONS_API}`, {
        method: 'POST',
        signal: sharedSignal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      const en = t('demo.locale') === 'en'
      let payload
      try { payload = await response.json() } catch (error) {
        const detail = error?.name === 'SyntaxError' ? (en ? 'Invalid JSON response' : '接口未返回有效 JSON') : error.message
        return suggestionFailure(detail, request, response.status)
      }
      sharedSignal.throwIfAborted()
      if (!response.ok || payload?.ok !== true || !Array.isArray(payload.items)) {
        const reason = payload?.error?.message || (typeof payload?.error === 'string' && payload.error) || payload?.message
        return suggestionFailure(reason || (en ? 'Invalid suggestion response' : '追问接口响应结构异常'), request, response.status)
      }
      const items = dedupeItems(payload.items, request.count)
      if (!items.length) return suggestionFailure(`${en ? 'No usable suggestions in response' : '接口未返回有效建议'} (items=${payload.items.length}, turn=${request.turn}, seq=${request.seq})`, request)
      const result = { items, usage: payload.usage, reused: payload.reused === true }
      cacheSet(key, result)
      return result
    })
  } catch (error) { return suggestionFailure(error?.message || String(error), request) }
}

function localeStrings() {
  return t('demo.locale') === 'en'
    ? { label: 'Suggested', refresh: 'Refresh suggestions', loading: 'Loading suggestions…' }
    : { label: '追问建议', refresh: '刷新建议', loading: '正在生成建议…' }
}

// DSH puts a 16px flex gap between turn-tail entries. Offset only our own
// adjacent edges, leaving the host, the meter and other slot items untouched.
function compactSuggestionEdges(row) {
  const parent = row?.parentElement
  if (!parent?.matches('[data-turn-tail]')) return
  const gap = parseFloat(row.ownerDocument.defaultView.getComputedStyle(parent).rowGap)
  if (!(gap > 6)) return
  const offset = `${-Math.min(10, gap - 6)}px`
  row.style.marginBlockStart = row.previousElementSibling ? offset : ''
  row.style.marginBlockEnd = row.nextElementSibling ? offset : ''
}

export function handleFollowupKey(event, editor, ghost, actions, text, dismiss) {
  if (event.defaultPrevented || event.target !== editor || event.isComposing || event.keyCode === 229 ||
      event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || !['Tab', 'Escape'].includes(event.key) ||
      !ghost.isConnected || editor.hasAttribute('data-composer-composing') || editor.getAttribute('aria-disabled') === 'true' ||
      editor.getAttribute('contenteditable') !== 'true' || editor.textContent?.replace(/[\u200b\ufeff]/g, '') ||
      ghost.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false) return
  if (event.key === 'Tab') {
    if (!actions?.captureInsertion || !actions.insertText?.(text, actions.captureInsertion())) return
  }
  event.preventDefault()
  event.stopPropagation()
  dismiss()
}

export function installFollowupSuggestions(ctx, settingsStore, fetchFn, R = React) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots || typeof slots.register !== 'function' || !R?.createElement || !settingsStore) return () => {}

  let disposed = false
  let disposeRegistration = null
  const fetcher = fetchFn || globalThis.fetch
  const dismissed = new Set()
  const mounted = new Set()
  function cancelRows() {
    for (const controller of mounted) controller.abort()
    mounted.clear()
  }

  function FollowupTail(props) {
    useLocaleRevision(R)
    const settingsSnapshot = typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(
        (notify) => typeof settingsStore.subscribe === 'function' ? settingsStore.subscribe(notify) : () => {},
        () => settingsStore.getSnapshot?.() ?? settingsStore.get?.() ?? {},
      )
      : (settingsStore.getSnapshot?.() ?? settingsStore.get?.() ?? {})
    const chatLatest = typeof props?.useChat === 'function'
      ? props.useChat((snapshot) => isLatestClosedTurn(props.turn, snapshot?.timeline)) === true
      : false
    const inline = settingsSnapshot?.followupPosition === 'input'
    const settings = {
      enabled: settingsSnapshot?.followupSuggestions === true,
      count: inline ? 1 : normalizeFollowupCount(settingsSnapshot?.followupCount),
    }
    const turn = props?.turn?.turn
    const seq = props?.seq
    const sessionId = props?.sessionId
    const request = createFollowupRequest({ sessionId, turn, seq, count: settings.count })
    const active = settings.enabled && chatLatest && request !== null
    if (!active || typeof props.useInput !== 'function') return null
    request.options = followupOptions(settingsSnapshot.suggestionOptions)
    // Changing several preferences must not launch a series of paid requests for an
    // already visible turn. Refresh uses the latest settings, as does the next turn.
    const key = followupRequestKey(sessionId, turn, seq)
    if (dismissed.has(key)) return null
    return R.createElement(SuggestionRow, { key, cacheKey: key, request, inline, inputActions: props.inputActions, useInput: props.useInput })
  }

  // Register only while a suggestion exists. The native placeholder owns layout,
  // and falls back to the ordinary prompt on dismissal or when the turn changes.
  function InputSuggestion({ sessionId, text, dismiss }) {
    R.useEffect(() => {
      const name = 'conversation.input.placeholder'
      const register = () => slots.register({ name, select: owner => owner.sessionId === sessionId ? text : null }, Ghost)
      function Ghost({ inputActions }) {
        const ref = R.useRef(null)
        R.useEffect(() => {
          const ghost = ref.current
          const editor = ghost?.closest('[data-input-scroll]')?.querySelector('[data-composer-input]')
          if (!editor) return
          const keydown = event => handleFollowupKey(event, editor, ghost, inputActions, text, dismiss)
          editor.addEventListener('keydown', keydown, true)
          return () => editor.removeEventListener('keydown', keydown, true)
        }, [inputActions])
        return R.createElement('span', { ref, style: { display: 'flex', alignItems: 'center', gap: 8 } },
          R.createElement('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, text),
          R.createElement('kbd', { style: { flex: 'none', font: 'inherit', fontSize: 11, lineHeight: '16px', border: '1px solid currentColor', borderRadius: 5, paddingInline: 4 } }, 'Tab'))
      }
      return slots.inject ? slots.inject(name, register) : register()
    }, [sessionId, text])
    return null
  }

  function SuggestionTimer() {
    const [seconds, setSeconds] = R.useState(0)
    R.useEffect(() => {
      const start = Date.now()
      const timer = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000))), 1000)
      return () => clearInterval(timer)
    }, [])
    return R.createElement('span', { 'aria-hidden': true, style: { fontVariantNumeric: 'tabular-nums' } }, ` ${seconds}s`)
  }

  function SuggestionRow({ cacheKey: key, request, inline, inputActions, useInput }) {
    const draft = useInput(snapshot => snapshot?.draft)
    const canSuggest = useInput(state => state?.phase === 'plain' && !state.occurrences?.length && !state.attachmentIds?.length)
    const [initialKey] = R.useState(() => suggestionCacheKey(request))
    const [batch, setBatch] = R.useState(() => cacheGet(initialKey))
    const items = batch?.items || []
    const needsModel = request.options.mode === 'custom' && (!request.options.provider || !request.options.model)
    const [loading, setLoading] = R.useState(() => !batch)
    const [refreshing, setRefreshing] = R.useState(false)
    const [error, setError] = R.useState('')
    const [hidden, setHidden] = R.useState(false)
    const lifetime = R.useRef(null)

    R.useEffect(() => {
      const controller = new AbortController()
      lifetime.current = controller
      mounted.add(controller)
      return () => {
        mounted.delete(controller)
        controller.abort()
      }
    }, [key])

    R.useEffect(() => {
      if (needsModel || typeof fetcher !== 'function') {
        setLoading(false)
        return undefined
      }
      const { signal } = lifetime.current
      const cached = cacheGet(initialKey)
      if (cached) {
        setBatch(cached)
        setLoading(false)
        return undefined
      }
      setLoading(true)
      setError('')
      void requestSuggestions(fetcher, request, signal).then((next) => {
        if (signal.aborted) return
        setLoading(false)
        if (next.error) setError(next.error)
        else setBatch(next)
      })
    }, [key])

    const strings = localeStrings()
    if (hidden) return null
    if (needsModel) return R.createElement('span', { role: 'status', style: { fontSize: 12 } }, t('followups.choose'))
    const insert = (text) => {
      if (typeof draft !== 'string') return
      inputActions?.setDraft?.(mergeSuggestionIntoDraft(draft, text))
    }
    const refresh = async () => {
      if (!request || typeof fetcher !== 'function' || refreshing) return
      setRefreshing(true)
      setError('')
      const nextRequest = { ...request, refresh: true }
      const { signal } = lifetime.current
      const next = await requestSuggestions(fetcher, nextRequest, signal)
      if (signal.aborted) return
      setRefreshing(false)
      if (next.error) setError(next.error)
      else setBatch(next)
    }
    const hide = () => {
      lifetime.current?.abort()
      dismissed.add(key)
      if (dismissed.size > FOLLOWUP_CACHE_LIMIT) dismissed.delete(dismissed.values().next().value)
      setHidden(true)
    }
    if (inline && !error && !refreshing) {
      return items[0] && draft === '' && canSuggest
        ? R.createElement(InputSuggestion, { sessionId: request.sessionId, text: items[0], dismiss: hide })
        : null
    }
    const usage = batch && followupUsageLabel(batch.usage, batch.reused)
    const icon = (label, path, onClick, disabled = false, detail = '') => R.createElement('button', {
      type: 'button', onClick, disabled, 'aria-label': label, 'aria-description': detail || undefined,
      title: detail ? `${label} · ${detail}` : label,
      style: { display: 'grid', placeItems: 'center', width: 28, height: 32, padding: 0, border: 0, borderRadius: 8, background: 'transparent', color: 'var(--dsw-alias-label-secondary, inherit)', cursor: disabled ? 'wait' : 'pointer' },
    }, R.createElement('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, R.createElement('path', { d: path })))
    return R.createElement('div', { ref: compactSuggestionEdges, style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: 0 }, 'aria-label': strings.label },
      ...(inline ? [] : items).map((item, index) => R.createElement('button', {
        key: `${key}:${index}`, type: 'button', disabled: typeof draft !== 'string', onClick: () => insert(item),
        style: { minHeight: 32, maxWidth: '100%', overflowWrap: 'anywhere', borderRadius: 10, padding: '5px 11px', border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))', background: 'var(--dsw-alias-bg-layer-1, transparent)', color: 'var(--dsw-alias-label-primary, inherit)', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
      }, item)),
      loading && !items.length ? R.createElement('span', { role: 'status', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, inherit)' } }, strings.loading, R.createElement(SuggestionTimer)) : null,
      R.createElement('div', { style: { display: 'inline-flex', alignItems: 'center' } },
        icon(strings.refresh, 'M13.5 2.5v4h-4M13.3 6.5a5.5 5.5 0 1 0 0 3', refresh, refreshing || loading, usage),
        icon(t('followups.dismiss'), 'M3.5 3.5l9 9m0-9-9 9', hide),
      ),
      refreshing ? R.createElement('span', { role: 'status', style: { fontSize: 12 } }, strings.loading, R.createElement(SuggestionTimer)) : null,
      error ? R.createElement('span', { role: 'status', style: { fontSize: 12, minWidth: 0, overflowWrap: 'anywhere' } }, error) : null,
    )
  }

  const sync = () => {
    if (disposed) return
    const enabled = readSettings(settingsStore).enabled
    if (enabled && !disposeRegistration) {
      const register = () => slots.register({ name: 'conversation.chat.turnTail', id: 'tweakeroo-followup-suggestions', order: 50 }, FollowupTail)
      try { disposeRegistration = typeof slots.inject === 'function' ? slots.inject('conversation.chat.turnTail', register) : register() } catch { disposeRegistration = null }
    } else if (!enabled && disposeRegistration) {
      cancelRows()
      try { disposeRegistration() } catch { /* ignore */ }
      disposeRegistration = null
    }
  }
  const unsubscribe = typeof settingsStore.subscribe === 'function' ? settingsStore.subscribe(sync) : () => {}
  sync()
  return () => {
    if (disposed) return
    disposed = true
    cancelRows()
    try { unsubscribe() } catch { /* ignore */ }
    try { disposeRegistration?.() } catch { /* ignore */ }
    disposeRegistration = null
    FOLLOWUP_CACHE.clear()
    dismissed.clear()
  }
}
