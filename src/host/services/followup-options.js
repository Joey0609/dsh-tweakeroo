// Pure client/host contract. Never infer an opt-in to sending the full prefix.
export function followupOptions(raw, selection = false) {
  const number = (value, fallback, min, max) => Number.isSafeInteger(value) ? Math.max(min, Math.min(value, max)) : fallback
  const id = value => typeof value === 'string' && value.length <= 256 ? value.trim() : ''
  const effort = typeof raw?.effort === 'string' ? raw.effort.trim() : ''
  return {
    mode: ['cache', 'custom'].includes(raw?.mode) ? raw.mode : 'compact',
    provider: id(raw?.provider), model: id(raw?.model),
    effort: /^[a-zA-Z0-9_-]{1,64}$/.test(effort) ? effort : 'lowest',
    maxTokens: number(raw?.maxTokens, selection ? 4096 : 320, 64, selection ? 32768 : 8192),
    timeoutMs: number(raw?.timeoutMs, selection ? 120000 : 30000, 5000, 300000),
    maxContextChars: number(raw?.maxContextChars, selection ? 24000 : 1200, 128, selection ? 48000 : 12000),
    context: selection && ['recent', 'all'].includes(raw?.context) ? raw.context : 'selection',
  }
}
