// Category shares and bar rounding adapted from dsh-context 0.101.1.
// Copyright 2025 bowenliang123 (Apache-2.0). Modified to use DSH's native totals and local weights.
import { localPluginRequest } from '../../core/services.js'
import { addContextMessage, CONTEXT_WEIGHT_KEYS, CONTEXT_WEIGHTS_ROUTE, contextSurfaceWeights } from '../../../host/services/context-weights.js'

const validMeterCount = n => Number.isSafeInteger(n) && n >= 0

// Only the report needs these counts. DSH formats its own dock reading.
export function contextReading(pressure) {
  if (!pressure) return null
  const { contextWindow: capacity, projectedTokens, pressureTokens } = pressure
  const projected = projectedTokens != null
  const used = projected ? projectedTokens : pressureTokens
  if (!validMeterCount(capacity) || capacity === 0 || !validMeterCount(used)) return null
  const inside = Math.min(capacity, used)
  return { capacity, used, projected, free: capacity - inside, over: used - inside }
}

export function contextUsagePercent(reading) {
  const tenths = Math.min(1000, Math.round(1000 * reading.used / reading.capacity))
  return `${Math.trunc(tenths / 10)}.${tenths % 10}`
}

// A Chat snapshot is only a last resort (offline, remote or an older Host).
// Locate the most recent landed checkpoint first: a Chat marker reports the
// discarded size, never the price of the replacement message.
function chatCutoff(rows) {
  let floor = -1
  for (const row of rows) {
    if (!row) continue
    const { kind, data } = row
    if (kind !== 'compaction' && !(kind === 'manual-compaction' && data?.compaction)) continue
    const marker = kind === 'manual-compaction' ? data.compaction : data
    if (marker?.kind === 'compaction-progress') continue
    const position = marker?.seq ?? row.anchorSeq
    if (!validMeterCount(position)) return null
    floor = Math.max(floor, position)
  }
  return floor
}

export function contextMessageWeights(nodes) {
  if (typeof nodes?.values !== 'function') return null
  const rows = Array.from(nodes.values()) // includes hidden inputs omitted by Chat.order
  const floor = chatCutoff(rows)
  if (floor === null) return null
  const totals = contextSurfaceWeights([])
  const charge = (role, content, source, toolName) => addContextMessage(totals, { role, content, source }, null, toolName)
  const mentioned = new Set()
  const tools = new Map()
  for (const item of rows) {
    const data = item?.data
    if (!data) continue
    const { root, blocks, finalNode } = data
    if (floor >= 0) {
      const at = finalNode?.seq ?? root?.seq ?? data.seq ?? item.anchorSeq
      if (!validMeterCount(at) || at <= floor) continue
    }
    switch (item.kind) {
      case 'user': case 'steering':
        charge('user', data.content, data.source)
        break
      case 'context': case 'turn-trigger':
        charge(data.role === 'developer' ? 'developer' : 'user', data.content, data.source ?? { kind: item.kind })
        break
      case 'assistant-step': {
        if (!Array.isArray(blocks) || data.status === 'running') break
        if (data.status === 'interrupted' && !validMeterCount(finalNode?.seq)) break
        charge('assistant', blocks.filter(block => {
          if ((block?.kind ?? block?.type) !== 'tool-call' || !block.callId) return true
          if (mentioned.has(block.callId)) return false
          mentioned.add(block.callId)
          return true
        }))
        break
      }
      case 'tool-call': {
        if (!root?.callId || root.parentCallId) break
        const id = root.callId
        const record = tools.get(id) ?? {}
        if (root.kind === 'tool-result') {
          record.call = root.call ?? record.call
          if (Array.isArray(root.content)) record.output = root.content
        } else if (root.phase === 'start') record.call ??= root
        tools.set(id, record)
        break
      }
    }
  }
  // A tool can occur as an assistant block, a standalone card, or both.
  for (const [id, { call, output }] of tools) {
    if (call && !mentioned.has(id)) charge('assistant', [{ type: 'tool-call', name: call.name, arguments: call.argsRaw }])
    if (output) charge('tool', output, undefined, call?.name)
  }
  return totals
}

// Keep the legend in raw estimation units. Only the bar is scaled to pressure;
// a paged Chat fallback cannot stand in for the entire message history.
export function contextComposition({ used }, breakdown, weights) {
  const { systemTokens: system, toolsTokens: tools, messageTokens: messages } = breakdown ?? {}
  const total = system + tools + messages
  if (![system, tools, messages, total].every(validMeterCount) || !total) {
    return { rows: [], missing: used, total: used }
  }
  const amounts = CONTEXT_WEIGHT_KEYS.map(key => weights?.[key] ?? 0)
  const known = amounts.every(validMeterCount) ? amounts.reduce((a, b) => a + b, 0) : Infinity
  const missing = known > messages ? messages : messages - known
  const counts = [system, tools, ...amounts.map(n => known > messages ? 0 : n)]
  const scale = used / total
  const rows = ['system', 'tools', ...CONTEXT_WEIGHT_KEYS].map((key, i) => {
    const tokens = counts[i]
    return { key, tokens: i >= 2 && missing && !tokens ? null : tokens,
      share: Math.round(tokens / total * 100), band: Math.round(tokens * scale) }
  })
  return { rows, total, missing }
}

export async function requestContextWeights(sessionId, messageTokens, signal, request = localPluginRequest) {
  if (!sessionId || !validMeterCount(messageTokens) || messageTokens === 0 || signal.aborted) return null
  try {
    const reply = await request(CONTEXT_WEIGHTS_ROUTE, { sessionId, messageTokens }, false, signal)
    if (signal.aborted || !reply?.ok || !reply.weights) return null
    const numbers = {}
    let remaining = messageTokens
    for (const key of CONTEXT_WEIGHT_KEYS) {
      const value = key === 'skills' && !Object.hasOwn(reply.weights, key) ? 0 : reply.weights[key]
      if (!validMeterCount(value) || value > remaining) return null
      numbers[key] = value
      remaining -= value
    }
    // Older Hosts split some message blocks. Their standalone attachment
    // bucket has no owner information and cannot safely be reassigned.
    for (const [from, to] of [['summary', 'injected'], ['reasoning', 'assistant'], ['calls', 'assistant']]) {
      if (!Object.hasOwn(reply.weights, from)) continue
      const value = reply.weights[from]
      if (!validMeterCount(value) || value > remaining) return null
      numbers[to] += value
      remaining -= value
    }
    if (remaining === messageTokens) return null
    // Keep only validated numbers. Never cache the response or route metadata.
    const { capacity, trigger } = reply.reserve ?? {}
    const result = { weights: numbers }
    if (validMeterCount(capacity) && validMeterCount(trigger) && trigger > 0 && trigger < capacity) {
      result.reserve = { capacity, trigger }
    }
    return result
  } catch {
    return null
  }
}
