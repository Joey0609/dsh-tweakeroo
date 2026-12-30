// Message grouping adapted from dsh-context 0.101.1, Copyright 2025 bowenliang123
// (Apache-2.0). Modified for retained DSH messages and a numeric-only response.
// Shared by the local Host endpoint and the Chat-window fallback. Only these
// numeric buckets cross the boundary; no message, call ID or attachment does.
export const CONTEXT_WEIGHTS_ROUTE = '/plugins/tweakeroo/context-weights'
export const CONTEXT_WEIGHT_KEYS = ['user', 'injected', 'skills', 'assistant', 'results']

// Classify the whole message, including its role, attachments and tool calls.
// A tool returning quoted skill text must not be mistaken for a skill load.
function contextMessageBucket({ role, source, content }, toolName) {
  switch (role) {
    case 'user': {
      const kind = source?.kind
      if (kind === 'skill-catalog' || kind === 'skill-invocation') return 'skills'
      const injected = typeof source?.form === 'string' || (typeof kind === 'string' && kind !== '' && kind !== 'user')
      return injected ? 'injected' : 'user'
    }
    case 'developer': return 'injected'
    case 'assistant': return 'assistant'
    case 'tool': {
      if (toolName != null && toolName !== 'skill') return 'results'
      const first = content.find(block => block?.type === 'text' && typeof block.text === 'string' && block.text)
      return first && /<skill_content\s+name="[^"]+"/.test(first.text) ? 'skills' : 'results'
    }
    default: return null // System prompts are already in contextBreakdown.
  }
}

// DSH's fixed-density estimate: one role frame, plus one frame per block.
// Chat blocks and Session blocks use different spellings for tool arguments.
export function addContextMessage(weights, message, meter, toolName) {
  if (!Array.isArray(message?.content)) return
  const group = contextMessageBucket(message, toolName)
  if (!group) return
  let cost = 0
  for (const block of message.content) {
    const type = block?.type ?? block?.kind
    if (type === 'text' || type === 'reasoning') {
      if (typeof block.text !== 'string' || (!block.text && !meter)) continue
      cost += 4 + Math.ceil(block.text.length / 4)
    } else if (type === 'tool-call' && group === 'assistant') {
      const args = block.arguments ?? block.argsRaw
      if (typeof block.name !== 'string' || typeof args !== 'string') continue
      cost += 4 + Math.ceil(block.name.length / 4) + Math.ceil(args.length / 4)
    } else if (meter?.estimateMessage && typeof type === 'string') {
      // Let the Host price references and extensions without reading their data.
      try {
        const size = meter.estimateMessage({ ...message, content: [block] }) - 4
        if (Number.isSafeInteger(size) && size > 0) cost += size
      } catch { /* Keep the remaining priced blocks. */ }
    }
  }
  // Empty developer/assistant events have a surface position but no message.
  const empty = !message.content.length && (message.role === 'user' || message.role === 'tool')
  if (cost || empty) weights[group] = (weights[group] ?? 0) + 4 + cost
}

export function contextSurfaceWeights(messages, meter) {
  if (!messages) return null
  const weights = Object.fromEntries(CONTEXT_WEIGHT_KEYS.map(key => [key, 0]))
  const names = new Map()
  for (const message of messages) {
    if (message?.role === 'assistant' && Array.isArray(message.content)) {
      for (const block of message.content) {
        const id = block?.id ?? block?.callId
        if (block?.type === 'tool-call' && id) names.set(id, block.name)
      }
    }
    const id = message?.source?.callId
    addContextMessage(weights, message, meter, names.get(id))
    if (message?.role === 'tool') names.delete(id)
  }
  return weights
}
