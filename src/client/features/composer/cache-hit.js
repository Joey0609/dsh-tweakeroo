import { serviceOf } from '../../core/services.js'

// Match the session UsagePill's disjoint input buckets, excluding generated tokens.
export function preciseCachePercent(usage) {
  if (!usage) return null
  const { uncachedInputTokens, cacheReadTokens, cacheWriteTokens } = usage
  const buckets = [uncachedInputTokens, cacheReadTokens, cacheWriteTokens]
  if (!buckets.every(n => Number.isSafeInteger(n) && n >= 0)) return null
  const total = buckets.reduce((sum, n) => sum + BigInt(n), 0n)
  if (!total) return null
  // Exact half-up rounding. Keep 100.00 exclusive to full hits, as in DSH.
  const units = (BigInt(cacheReadTokens) * 10000n + total / 2n) / total
  if (units === 10000n && (uncachedInputTokens || cacheWriteTokens)) return '99.99'
  return `${units / 100n}.${String(units % 100n).padStart(2, '0')}`
}

// The detailed dialog has a raw percentage in its first <dt>/<dd> fragment;
// unlike the pill label, tooltip and accessible name, it bypasses translation.
function cacheHitDetails(R, pill, percent, nativePercent) {
  const list = pill?.props?.children
  if (!list?.props?.['data-session-stats-usage']) return pill
  const rows = list.props.children
  const first = rows?.[0]
  const pair = first?.props?.children
  if (!Array.isArray(rows) || !Array.isArray(pair) || pair[1]?.type !== 'dd'
      || pair[1].props.children !== `${nativePercent}%`) return pill
  const value = R.cloneElement(pair[1], null, `${percent}%`)
  const row = R.cloneElement(first, null, pair[0], value)
  return R.cloneElement(pill, null, R.cloneElement(list, null, row, ...rows.slice(1)))
}

export function createPreciseUsagePill(R, renderUsage) {
  return function PreciseUsagePill(props) {
    let percent = null
    let nativePercent
    // Delegate the native memo render unchanged on every render (including its
    // hooks). Read the very same projection, scoped to this dock's session.
    const pill = renderUsage({
      ...props,
      useProjection(key, ...args) {
        const value = props.useProjection(key, ...args)
        if (key === 'tokenUsage') percent = preciseCachePercent(value)
        return value
      },
      t(key, params, ...args) {
        if (key === 'stats.cacheHit' && percent !== null) {
          nativePercent = params.percent
          return props.t(key, { ...params, percent }, ...args)
        }
        return props.t(key, params, ...args)
      },
    })
    return nativePercent === undefined ? pill : cacheHitDetails(R, pill, percent, nativePercent)
  }
}

export function installCacheHitPrecision(ctx, store, R = typeof React === 'undefined' ? null : React) {
  const slots = serviceOf(ctx, 'slots')
  if (!R?.cloneElement || !slots?.entries || !slots.register || !slots.subscribe) return () => {}
  const name = 'conversation.composer.dock'
  let current
  let unregister
  function sync() {
    const native = store.getSnapshot().preciseCacheHit === true
      ? slots.entries(name).find(entry => entry.options?.id === 'usage' && entry.locale === 'chat'
        && (entry.options.priority ?? 0) === 0 && typeof entry.component?.type === 'function')
      : undefined
    if (native === current) return
    current = native
    unregister?.()
    unregister = undefined
    if (!native) return
    // Register an override only while enabled. No changes to the original entry,
    // so disabling immediately restores it and leaves other dock entries intact.
    if (slots.entries(name).some(e => e.options?.id === 'usage' && e.options.priority === -1)) {
      current = undefined
      return
    }
    unregister = slots.register({
      name, id: 'usage', priority: -1, order: native.options.order,
      locale: native.locale, inject: native.inject,
    }, createPreciseUsagePill(R, native.component.type))
  }
  const stopDock = slots.subscribe(name, sync)
  const stopSettings = store.subscribe(sync)
  sync()
  return () => {
    stopSettings()
    stopDock()
    unregister?.()
  }
}
