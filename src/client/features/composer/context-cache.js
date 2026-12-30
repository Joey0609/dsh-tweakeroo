import { requestContextWeights } from './context-meter.js'

// One cache belongs to one mounted session trigger, outside its popover. DSH
// retains the projection object until a new version arrives. Equal token totals
// alone cannot identify a revision (a replacement can cost exactly as much).
export function createContextCache(sessionId, request) {
  let saved = null
  let active = null

  function peek(breakdown) {
    if (!(breakdown?.messageTokens > 0)) return { breakdown, state: 'aggregate' }
    return saved?.breakdown === breakdown ? saved : null
  }

  function watch(breakdown, notify) {
    if (active && active.breakdown !== breakdown) active.cancel()
    if (saved && saved.breakdown !== breakdown) saved = null
    const hit = peek(breakdown)
    if (hit) notify(hit)
    if (hit?.state === 'ready' || hit?.state === 'aggregate') return

    // Retain partial numbers while retrying, but never pin a failure or the
    // (potentially paginated) Chat fallback in the cache.
    if (!active) {
      const controller = new AbortController()
      const listeners = new Set()
      const job = { breakdown, listeners, cancel() {
        controller.abort()
        listeners.clear()
        if (active === job) active = null
      } }
      active = job
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)])
      const budget = breakdown.messageTokens
      requestContextWeights(sessionId, budget, signal, request).then(result => {
        if (job !== active) return
        active = null
        if (result) {
          const covered = Object.values(result.weights).reduce((sum, n) => sum + n, 0)
          if (covered > (saved?.covered ?? 0)) {
            saved = { breakdown, ...result, covered, state: covered === budget ? 'ready' : 'partial' }
          }
        }
        // Cancelled jobs exited above. The only remaining abort is the timeout.
        const frame = saved ?? { breakdown, state: 'chat', timedOut: signal.aborted }
        for (const update of listeners) update(frame)
        listeners.clear()
      })
    }
    const job = active
    job.listeners.add(notify)
    return () => {
      job.listeners.delete(notify)
      if (job.listeners.size === 0 && active === job) job.cancel()
    }
  }

  return { peek, watch }
}
