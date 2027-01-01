import { lstatSync, readdirSync, realpathSync, unlinkSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

// alpha.1 already had an internal deleteSession implementation; only alpha.2
// exposed the native UI capability through canDeleteSessions.
function hostOwnsDelete(registry) {
  return !!registry && typeof registry.deleteSession === 'function' && 'canDeleteSessions' in registry
}

const generation = /^session(?:\.v[1-9]\d*)?\.jsonl(?:\.zstd)?$/

// Accept only the Host's dedicated, non-linked JSONL directory. Never remove a
// directory recursively: attachments, lease files and unknown artifacts stay put.
function logFiles(store, snapshot, id) {
  const path = snapshot?.location?.path
  if (snapshot?.header?.id !== id || snapshot.location?.kind !== 'jsonl' ||
      !path || !isAbsolute(path) || !generation.test(basename(path))) return null
  const dir = dirname(path)
  const root = store.root ?? store.config?.root
  if (!root || !isAbsolute(root) || basename(dir) !== id || dirname(dirname(dir)) !== resolve(root)) return null
  if ([dirname(dir), dir].some(p => !lstatSync(p).isDirectory())) return null
  if (realpathSync(dir) !== join(realpathSync(root), basename(dirname(dir)), id)) return null
  const files = readdirSync(dir).filter(name => generation.test(name)).map(name => join(dir, name))
  if (!files.includes(path) || files.some(file => !lstatSync(file).isFile())) return null
  // Remove obsolete generations first so a failure never revives an older log.
  return [...files.filter(file => file !== path), path]
}

/**
 * Permanently delete a confirmed archived session after acquiring the workspace
 * operation lock and store write lease to prevent races with session restore.
 */
export async function deleteArchivedSession({ sessionId: id, confirmed }, { registry, sessions, store, cache, removed }, signal) {
  if (confirmed !== true || typeof id !== 'string' || !/^[\w-][\w.-]{0,199}$/.test(id)) return { error: 'invalid' }
  // New hosts own the authorization, live-handle release and cascading deletion.
  // Refuse legacy requests even if the native backend reports delete unsupported.
  if (hostOwnsDelete(registry)) return { error: 'unsupported' }
  if (!registry?.enqueueOperation || !registry.list || !registry.unarchiveSession ||
      !sessions?.get || !store?.stat || !store.acquireWriteLease) return { error: 'unsupported' }
  let deleted = false
  let cleanupFailed = false
  let owners = []
  try {
    // Serialize with restore and archive on the Host, not just in this browser.
    const result = await registry.enqueueOperation(async () => {
      const check = () => hostOwnsDelete(registry)
        ? { error: 'unsupported' }
        : !registry.archivedSessionIds.includes(id)
        ? { error: 'stale' }
        : sessions.get(id) ? { error: 'busy', reason: 'loaded' } : null
      const blocked = check()
      if (blocked) return blocked
      const before = await store.stat(id, { signal })
      if (!logFiles(store, before, id)) return { error: 'unsupported' }
      owners = registry.list().filter(ws => ws.sessionIds.includes(id))
      if (owners.some(ws => !ws.detachSession)) return { error: 'unsupported' }
      let lease
      try {
        lease = await store.acquireWriteLease(before.header)
      } catch (err) {
        const owned = err?.name === 'SessionAlreadyOwnedError' ||
          ['EBUSY', 'EAGAIN', 'EWOULDBLOCK'].includes(err?.code)
        return owned ? { error: 'busy', reason: 'lease' } : { error: 'failed', reason: 'lease' }
      }
      try {
        const current = await store.stat(id, { signal })
        if (!current || current.revision !== before.revision || current.location?.path !== before.location.path) return { error: 'stale' }
        const files = logFiles(store, current, id)
        if (!files) return { error: 'unsupported' }
        signal?.throwIfAborted()
        const recheck = check()
        if (recheck) return recheck
        for (const file of files) unlinkSync(file)
        deleted = true
        store.coldLogMemo?.delete(id)
        registry.headers?.delete(id)
        registry.sessionPaths?.delete(id)
        return { deleted: true }
      } finally { await lease.release() }
    })
    if (!deleted) return result
  } catch {
    if (!deleted) return { error: 'failed' }
    cleanupFailed = true
  }
  // Public registry operations enqueue their own writes. Run them outside the
  // critical section; one failed cleanup must not suppress the others.
  const cleanup = [() => removed(id), () => cache?.table?.delete(id),
    () => registry.unarchiveSession(id),
    ...owners.map(ws => () => ws.detachSession(id))]
  const results = await Promise.allSettled(cleanup.map(async run => run()))
  return cleanupFailed || results.some(r => r.status === 'rejected') ? { deleted: true, error: 'cleanup' } : { deleted: true }
}
