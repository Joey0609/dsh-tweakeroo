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

// These controls cannot open the host model, effort or workspace menus. Their
// clicks still propagate normally; only our document-wide menu scans opt out.
export function isTweakerooPanelEvent(event) {
  return !!event?.target?.closest?.('.tw-ws-picker,[data-tweakeroo-settings]')
}

/**
 * Safely resolve a Cordis service from `ctx.reflect`, `ctx.get`, or direct property access.
 */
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

/**
 * DSH alpha.2 introduced the workspace deletion API together with native
 * composer expansion/Enter behavior. The API shape is a stable generation
 * marker even while the list loads, when deletion is denied, or for a backend
 * with sessionDelete=false. Do not infer legacy support from permission.
 */
export function hostHasNativeSessionActions(ctx) {
  const workspaces = serviceOf(ctx, 'workspaces')
  return typeof workspaces?.deleteSession === 'function'
    || typeof workspaces?.list?.getSnapshot?.()?.capabilities?.sessionDelete === 'boolean'
}

/** A native composer may hide its own button when short or locked. */
export function hasNativeComposerCard(card) {
  return !!(card?.hasAttribute?.('data-composer-expandable') || card?.hasAttribute?.('data-composer-expanded'))
}

/**
 * Return the current window origin when valid, or an empty string for relative requests.
 */
export function apiOrigin(win) {
  const w = win ?? (typeof window !== 'undefined' ? window : undefined)
  return typeof w?.location?.origin === 'string' && w.location.origin !== 'null'
    ? w.location.origin
    : ''
}

/**
 * POST JSON to a local-only plugin endpoint, optionally consuming streamed NDJSON progress frames.
 */
// Local-only editor and storage routes can be absent while the Host still runs an older bundle.
export async function localPluginRequest(path, body, english, signal, onProgress) {
  const response = await fetch(`${apiOrigin()}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  const label = (zh, en) => english ? en : zh
  function fail(message) {
    const error = new Error(message)
    error.status = response.status
    throw error
  }
  if ([404, 405].includes(response.status)) fail(label('插件接口未加载，请完全退出并重启 DSH。', 'Plugin endpoint unavailable. Quit and restart DSH.'))
  if (response.status === 401) fail(label('登录已失效，请重新连接 DSH。', 'Authentication expired. Reconnect to DSH.'))
  if (response.status === 403) fail(label('仅限本机访问', 'Local access only'))
  const streaming = onProgress && response.ok && response.headers.get('content-type')?.startsWith('application/x-ndjson')
  const result = await (streaming ? readPluginProgress(response, onProgress) : response.json()).catch(error => {
    if (signal?.aborted) throw error
    return null
  })
  if (typeof result?.ok !== 'boolean') throw new Error(label(`插件响应无效（HTTP ${response.status}）`, `Invalid plugin response (HTTP ${response.status})`))
  if (!response.ok && result.ok) throw new Error(`HTTP ${response.status}`)
  return result
}

async function readPluginProgress(response, onProgress) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const frames = pending.split('\n')
      pending = done ? '' : frames.pop()
      for (const line of frames) {
        if (!line.trim()) continue
        const frame = JSON.parse(line)
        if (typeof frame?.ok === 'boolean') return frame
        if (frame?.progress) onProgress(frame.progress)
      }
      if (done) return null
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

/**
 * Send a GET request to a plugin API route and return parsed JSON, or `null` on failure.
 */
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

/**
 * Send a JSON POST request to a plugin API route and return parsed JSON, or `null` on failure.
 */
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
