// Reservation indicator adapted from dsh-context 0.101.1, Copyright 2025 bowenliang123
// (Apache-2.0). Modified to resolve only DSH's native, route-specific pressure limit.
import { setImmediate } from 'node:timers/promises'
import { addContextMessage, contextSurfaceWeights } from './context-weights.js'

const SURFACE_TYPES = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result'])
const PAGE_SIZE = 256

function total(report) {
  return report ? Object.values(report.weights).reduce((sum, count) => sum + count, 0) : 0
}

// BasicCompactionEngine exposes its resolved config read-only. Other engines
// need not have one. Never guess a threshold or call a compaction operation.
export function contextReserve(config, route) {
  const capacity = route?.contextWindow
  if (!Number.isSafeInteger(capacity) || capacity <= 0) return null
  if (typeof route.provider !== 'string' || !route.provider || typeof route.model !== 'string' || !route.model) return null
  if (config?.auto !== true || !Array.isArray(config.modelPolicies) || typeof config.retainTail !== 'boolean') return null
  const target = config.modelPolicies.find(p => p?.provider === route.provider && p.model === route.model)
  const ratio = target?.thresholdRatio ?? config.thresholdRatio
  const headroom = target?.headroomTokens ?? config.headroomTokens
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 1 || !Number.isSafeInteger(headroom) || headroom < 0) return null
  const trigger = Math.floor(Math.min(capacity * ratio, capacity - headroom))
  if (trigger <= 0 || trigger >= capacity) return null
  if (target?.retainTail ?? config.retainTail) {
    const keep = target?.retainTokens ?? (target?.retainRatio == null ? config.retainTokens : undefined)
    // With ratio retention the output budget can only lower this upper bound.
    const upper = keep ?? Math.floor(capacity * (target?.retainRatio ?? config.retainRatio))
    if (!Number.isSafeInteger(upper) || upper < 0 || upper >= trigger) return null
  }
  if (!(target?.summarizationProvider ?? config.summarizationProvider)) {
    const room = capacity - trigger
    const max = target?.maxTokens ?? config.maxTokens
    const min = target?.minSummaryTokens ?? config.minSummaryTokens
    if (!Number.isSafeInteger(max) || !Number.isSafeInteger(min) || min <= 0
        || Math.min(max, Math.floor(room - Math.min(32768, room / 4))) < min) return null
  }
  return { capacity, trigger }
}

function contextReport(weights, getCompaction, readRoute) {
  if (!weights) return null
  try {
    const config = getCompaction?.()?.config
    const reserve = config && contextReserve(config, readRoute())
    if (reserve) return { weights, reserve }
  } catch { /* A missing or different compaction engine must not affect the counts. */ }
  return { weights }
}

// Compare in contextBreakdown's raw message units, before the Client scales to
// pressure. Normal live sessions and older Clients need no history read.
export async function sessionContextReport({ getSession, getSessionQuery, getTokenMeter, getCompaction }, sessionId, messageTokens, signal) {
  let meter, live = null
  try {
    meter = getTokenMeter?.()
    const session = getSession?.(sessionId)
    live = contextReport(contextSurfaceWeights(session?.deriveMessages?.(), meter), getCompaction, () => session.requestContext?.())
  } catch { /* The live Session can close while the panel opens. */ }
  const known = total(live)
  if (live && (messageTokens === undefined || known === messageTokens)) return live
  if (known > messageTokens) return null // A newer turn has overtaken the Client.

  try {
    const observed = await observedContextReport(getSessionQuery?.(), sessionId, meter, signal, getCompaction)
    if (!observed || messageTokens === undefined) return observed ?? live
    // Both describe the whole surface. Never merge overlapping categories or
    // replace a useful partial result with a smaller or over-budget snapshot.
    const covered = total(observed)
    return covered > known && covered <= messageTokens ? observed : live
  } catch {
    return live // Keep confirmed counts; never send session errors or content.
  }
}

// Retain positions and sparse prices, and match outstanding tools to results
// across page boundaries. None of the call identifiers leave this observation.
export async function observedContextReport(query, sessionId, meter, signal, getCompaction) {
  if (!query?.observeSession) return null
  signal.throwIfAborted()
  const cut = await query.observeSession(sessionId, { signal, projectionMode: 'none' })
  try {
    signal.throwIfAborted()
    if (cut?.header?.id !== sessionId || !Number.isSafeInteger(cut.cursor) || cut.cursor < -1 || !cut.data?.readEvents) return null
    const nodes = []
    const names = new Map()
    let route
    const end = cut.cursor + 1
    for (let from = 0; from < end; from += PAGE_SIZE) {
      if (from) await setImmediate(undefined, { signal })
      const to = Math.min(from + PAGE_SIZE, end)
      const events = await cut.data.readEvents(from, to)
      signal.throwIfAborted()
      if (events.length !== to - from) return null
      for (const [index, event] of events.entries()) {
        if (event?.seq !== from + index) return null
        if (event.type === 'request/context') route = event.data
        if (event.type === 'tool/call' && event.data?.callId) names.set(event.data.callId, event.data.name)
        const op = event.surfaceOp
        if (op === undefined || !SURFACE_TYPES.has(event.type)) continue
        const message = event.type === 'user/message' ? event.data : event.data?.message
        const node = { seq: event.seq, weights: {} }
        const id = message?.source?.callId
        addContextMessage(node.weights, message, meter, names.get(id))
        if (event.type === 'tool/result') names.delete(id)
        if (op === 'append') {
          nodes.push(node)
        } else if (op?.op === 'replace') {
          // An earlier summary can precede a retained tail with smaller seqs.
          // Match both endpoints in surface order, including empty/system nodes.
          const first = nodes.findIndex(item => item.seq === op.startSeq)
          const last = nodes.findIndex(item => item.seq === op.endSeq)
          if (first < 0 || last < first) return null
          nodes.splice(first, last - first + 1, node)
        } else return null
      }
    }
    const totals = contextSurfaceWeights([])
    for (const { weights } of nodes) {
      for (const [key, tokens] of Object.entries(weights)) totals[key] += tokens
    }
    return contextReport(totals, getCompaction, () => route)
  } finally {
    cut?.[Symbol.dispose]?.()
  }
}
