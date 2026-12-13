// Shared Cordis service resolution and HTTP helpers for dsh-tweakeroo client.

// React.memo / React.forwardRef components are objects with $$typeof/type/render,
// not plain functions; treat both function and memo/forwardRef components as wrappable.
export function isReactComponent(value) {
  if (typeof value === 'function') return true
  if (value !== null && typeof value === 'object') {
    return '$$typeof' in value || typeof value.type === 'function' || typeof value.render === 'function'
  }
  return false
}

export function serviceOf(ctx, serviceName) {
  if (ctx === null || ctx === undefined) return undefined
  try {
    const reflected = ctx.reflect?.get?.(serviceName, false)
    if (reflected !== undefined && reflected !== null) return reflected
  } catch {
    // Fall through to ctx.get / direct property lookup.
  }
  try {
    const fetched = ctx.get?.(serviceName)
    if (fetched !== undefined && fetched !== null) return fetched
  } catch {
    // Fall through to direct property lookup.
  }
  try {
    return ctx[serviceName]
  } catch {
    return undefined
  }
}

export function apiOrigin(win) {
  const w = win ?? (typeof window !== 'undefined' ? window : undefined)
  return typeof w?.location?.origin === 'string' && w.location.origin !== 'null'
    ? w.location.origin
    : ''
}

export async function apiGet(path, fetchFn, win) {
  const w = win ?? (typeof window !== 'undefined' ? window : undefined)
  const fetcher = typeof fetchFn === 'function'
    ? fetchFn
    : (typeof w?.fetch === 'function' ? w.fetch.bind(w) : (typeof fetch === 'function' ? fetch : null))
  if (!fetcher) return null
  try {
    const res = await fetcher(`${apiOrigin(w)}${path}`, { method: 'GET' })
    if (!res || !res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function apiPost(path, body, fetchFn, win) {
  const w = win ?? (typeof window !== 'undefined' ? window : undefined)
  const fetcher = typeof fetchFn === 'function'
    ? fetchFn
    : (typeof w?.fetch === 'function' ? w.fetch.bind(w) : (typeof fetch === 'function' ? fetch : null))
  if (!fetcher) return null
  try {
    const res = await fetcher(`${apiOrigin(w)}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    })
    if (!res || !res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}
