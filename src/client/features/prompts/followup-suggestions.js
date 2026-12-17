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
    return { enabled: value?.followupSuggestions === true, count: normalizeFollowupCount(value?.followupCount) }
  } catch {
    return { enabled: false, count: FOLLOWUP_SUGGESTIONS_DEFAULTS.followupCount }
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
      const payload = await response.json().catch(() => null)
      sharedSignal.throwIfAborted()
      if (!response.ok || payload?.ok !== true || !Array.isArray(payload.items)) return null
      const items = dedupeItems(payload.items, request.count)
      const result = { items, usage: payload.usage, reused: payload.reused === true }
      cacheSet(key, result)
      return items.length ? result : null
    })
  } catch { return null }
}

function localeStrings() {
  return t('demo.locale') === 'en'
    ? { label: 'Suggested', refresh: 'Refresh suggestions', loading: 'Loading suggestions…', failed: 'Suggestions unavailable' }
    : { label: '追问建议', refresh: '刷新建议', loading: '正在生成建议…', failed: '建议暂不可用' }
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
    const settings = {
      enabled: settingsSnapshot?.followupSuggestions === true,
      count: normalizeFollowupCount(settingsSnapshot?.followupCount),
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
    return R.createElement(SuggestionRow, { key, cacheKey: key, request, inputActions: props.inputActions, useInput: props.useInput })
  }

  function SuggestionRow({ cacheKey: key, request, inputActions, useInput }) {
    const draft = useInput(snapshot => snapshot?.draft)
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
        if (next) setBatch(next)
        else setError(localeStrings().failed)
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
      if (next) setBatch(next)
      else setError(localeStrings().failed)
    }
    const hide = () => {
      lifetime.current?.abort()
      dismissed.add(key)
      if (dismissed.size > FOLLOWUP_CACHE_LIMIT) dismissed.delete(dismissed.values().next().value)
      setHidden(true)
    }
    const usage = batch && followupUsageLabel(batch.usage, batch.reused)
    const icon = (label, path, onClick, disabled = false, detail = '') => R.createElement('button', {
      type: 'button', onClick, disabled, 'aria-label': label, 'aria-description': detail || undefined,
      title: detail ? `${label} · ${detail}` : label,
      style: { display: 'grid', placeItems: 'center', width: 28, height: 32, padding: 0, border: 0, borderRadius: 8, background: 'transparent', color: 'var(--dsw-alias-label-secondary, inherit)', cursor: disabled ? 'wait' : 'pointer' },
    }, R.createElement('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, R.createElement('path', { d: path })))
    return R.createElement('div', { ref: compactSuggestionEdges, style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: 0 }, 'aria-label': strings.label },
      ...items.map((item, index) => R.createElement('button', {
        key: `${key}:${index}`, type: 'button', disabled: typeof draft !== 'string', onClick: () => insert(item),
        style: { minHeight: 32, maxWidth: '100%', overflowWrap: 'anywhere', borderRadius: 10, padding: '5px 11px', border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))', background: 'var(--dsw-alias-bg-layer-1, transparent)', color: 'var(--dsw-alias-label-primary, inherit)', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
      }, item)),
      loading && !items.length ? R.createElement('span', { role: 'status', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, inherit)' } }, strings.loading) : null,
      R.createElement('div', { style: { display: 'inline-flex', alignItems: 'center' } },
        icon(strings.refresh, 'M13.5 2.5v4h-4M13.3 6.5a5.5 5.5 0 1 0 0 3', refresh, refreshing || loading, usage),
        icon(t('followups.dismiss'), 'M3.5 3.5l9 9m0-9-9 9', hide),
      ),
      refreshing ? R.createElement('span', { role: 'status', style: { fontSize: 12 } }, strings.loading) : null,
      error ? R.createElement('span', { role: 'status', style: { fontSize: 12 } }, error) : null,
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
