// Auto-archive cleaner service.
//
// - Strictly disabled by default (`enabled: false`) so loading the plugin touches nothing.
// - Honors a configurable grace period (default 24h) tracked in ~/.dsh/tweakeroo/archive-seen.json.
// - Supports `dryRun` (default true) for safe preview before deleting.
// - Never touches active or non-archived sessions.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

function dirSizeBytes(targetPath, depth = 0, seen = new Set()) {
  if (depth > 8) return 0
  try {
    const st = lstatSync(targetPath, { bigint: true })
    if (st.isSymbolicLink()) return 0
    if (!st.isDirectory()) return Number(st.size)
    if (st.ino !== 0n) {
      const id = `${st.dev}:${st.ino}`
      if (seen.has(id)) return 0
      seen.add(id)
    }
    let total = 0
    for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue
      total += dirSizeBytes(join(targetPath, entry.name), depth + 1, seen)
    }
    return total
  } catch {
    return 0
  }
}

function writeJsonAtomic(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true })
  const payload = `${JSON.stringify(data, null, 2)}\n`
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    writeFileSync(tmpPath, payload, 'utf8')
    renameSync(tmpPath, filePath)
  } catch {
    writeFileSync(filePath, payload, 'utf8')
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

function findSessionArtifacts(sessionsRoot, archivedSet) {
  const bySessionId = new Map()
  if (!existsSync(sessionsRoot) || archivedSet.size === 0) return bySessionId
  let hasDottedId = false
  for (const sid of archivedSet) {
    if (sid.includes('.')) { hasDottedId = true; break }
  }

  function scanDir(dir, depth) {
    if (depth > 3) return
    let entries = []
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const fullPath = join(dir, entry.name)
      let matchedId = null
      if (archivedSet.has(entry.name)) {
        matchedId = entry.name
      } else if (!hasDottedId) {
        const dot = entry.name.indexOf('.')
        if (dot > 0) {
          const prefix = entry.name.slice(0, dot)
          if (archivedSet.has(prefix)) matchedId = prefix
        }
      } else {
        for (const sid of archivedSet) {
          if (entry.name.startsWith(`${sid}.`)) {
            matchedId = sid
            break
          }
        }
      }
      if (matchedId !== null) {
        if (!bySessionId.has(matchedId)) bySessionId.set(matchedId, [])
        bySessionId.get(matchedId).push({
          path: fullPath,
          bytes: dirSizeBytes(fullPath),
          parentDir: dir,
        })
        continue
      }
      if (entry.isDirectory()) {
        scanDir(fullPath, depth + 1)
      }
    }
  }

  scanDir(sessionsRoot, 0)
  return bySessionId
}

function pruneArchivedFromWorkspaceStore(workspaceJsonPath, deletedSet) {
  if (!existsSync(workspaceJsonPath) || deletedSet.size === 0) return false
  const doc = readJsonSafe(workspaceJsonPath, null)
  if (!doc || typeof doc !== 'object') return false
  let mutated = false

  if (Array.isArray(doc.global?.archivedSessionIds)) {
    const next = doc.global.archivedSessionIds.filter((id) => !deletedSet.has(id))
    if (next.length !== doc.global.archivedSessionIds.length) {
      doc.global.archivedSessionIds = next
      mutated = true
    }
  }
  if (Array.isArray(doc.global?.pinnedSessionIds)) {
    const next = doc.global.pinnedSessionIds.filter((id) => !deletedSet.has(id))
    if (next.length !== doc.global.pinnedSessionIds.length) {
      doc.global.pinnedSessionIds = next
      mutated = true
    }
  }
  const workspacesMap = doc.workspaces && typeof doc.workspaces === 'object' ? doc.workspaces : null
  if (workspacesMap) {
    for (const ws of Object.values(workspacesMap)) {
      if (ws && Array.isArray(ws.sessionIds)) {
        const next = ws.sessionIds.filter((id) => !deletedSet.has(id))
        if (next.length !== ws.sessionIds.length) {
          ws.sessionIds = next
          mutated = true
        }
      }
    }
  }

  if (mutated) {
    writeJsonAtomic(workspaceJsonPath, doc)
  }
  return mutated
}

export function createArchiveCleanerService(getSettings, opts = {}) {
  const dshHome = opts.dshHome ?? join(homedir(), '.dsh')
  const workspaceJsonPath = join(dshHome, 'storages', 'workspace.json')
  const sessionsRoot = join(dshHome, 'sessions')
  const seenFilePath = join(dshHome, 'tweakeroo', 'archive-seen.json')
  const nowFn = typeof opts.now === 'function' ? opts.now : () => Date.now()

  let timer = null
  let lastRun = null
  let cachedPreview = null
  let cachedPreviewAt = 0
  let cachedPreviewGrace = null
  const PREVIEW_CACHE_TTL_MS = 10_000
  const EMPTY_PREVIEW = Object.freeze({
    timestamp: 0,
    dryRun: true,
    totalArchived: 0,
    eligibleCount: 0,
    inGraceCount: 0,
    deletedCount: 0,
    reclaimableBytes: 0,
    reclaimedBytes: 0,
    eligible: [],
    inGrace: [],
  })

  function readArchivedSessionIds() {
    const doc = readJsonSafe(workspaceJsonPath, null)
    const ids = doc?.global?.archivedSessionIds
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && id !== '') : []
  }

  function syncSeenMap(archivedIds, now) {
    const raw = readJsonSafe(seenFilePath, {})
    const seen = raw && typeof raw === 'object' ? { ...raw } : {}
    const activeArchived = new Set(archivedIds)
    let changed = false

    for (const id of archivedIds) {
      if (typeof seen[id] !== 'number' || !Number.isFinite(seen[id])) {
        seen[id] = now
        changed = true
      }
    }
    for (const key of Object.keys(seen)) {
      if (!activeArchived.has(key)) {
        delete seen[key]
        changed = true
      }
    }
    if (changed) {
      try { writeJsonAtomic(seenFilePath, seen) } catch { /* ignore */ }
    }
    return seen
  }

  function run({ dryRunOverride, force = false } = {}) {
    const cfg = getSettings()?.autoArchiveCleaner ?? { enabled: false, dryRun: true, graceHours: 24, intervalMinutes: 10 }
    const rawGrace = Number(cfg.graceHours ?? 24)
    const graceHours = Math.max(0, Number.isFinite(rawGrace) ? rawGrace : 24)
    const effectiveDryRun = typeof dryRunOverride === 'boolean' ? dryRunOverride : (force ? false : cfg.dryRun !== false)
    const graceMs = graceHours * 3600 * 1000
    const now = nowFn()

    const archivedIds = readArchivedSessionIds()
    const seen = syncSeenMap(archivedIds, now)
    const archivedSet = new Set(archivedIds)
    const artifacts = findSessionArtifacts(sessionsRoot, archivedSet)

    const eligible = []
    const inGrace = []

    for (const id of archivedIds) {
      const seenAt = seen[id] ?? now
      const ageMs = Math.max(0, now - seenAt)
      const files = artifacts.get(id) ?? []
      const bytes = files.reduce((sum, f) => sum + f.bytes, 0)
      const entry = {
        sessionId: id,
        seenAt,
        ageHours: Number((ageMs / 3600000).toFixed(2)),
        fileCount: files.length,
        bytes,
      }
      if (ageMs >= graceMs) eligible.push({ entry, files })
      else inGrace.push(entry)
    }

    const deletedIds = new Set()
    let reclaimedBytes = 0
    const candidateParentDirs = new Set()

    if (!effectiveDryRun && eligible.length > 0) {
      for (const { entry, files } of eligible) {
        let removedAny = files.length === 0
        for (const f of files) {
          try {
            rmSync(f.path, { recursive: true, force: true })
            reclaimedBytes += f.bytes
            candidateParentDirs.add(f.parentDir)
            removedAny = true
          } catch {
            // Skip locked files safely.
          }
        }
        if (removedAny) deletedIds.add(entry.sessionId)
      }

      // Prune empty session group directories under ~/.dsh/sessions (never recurse).
      for (const parentDir of candidateParentDirs) {
        if (parentDir === sessionsRoot) continue
        try {
          rmdirSync(parentDir)
        } catch {
          // Ignore non-empty, missing, or busy directories.
        }
      }

      if (deletedIds.size > 0) {
        pruneArchivedFromWorkspaceStore(workspaceJsonPath, deletedIds)
        for (const id of deletedIds) delete seen[id]
        try { writeJsonAtomic(seenFilePath, seen) } catch { /* ignore */ }
      }
    }

    const report = {
      timestamp: now,
      dryRun: effectiveDryRun,
      totalArchived: archivedIds.length,
      eligibleCount: eligible.length,
      inGraceCount: inGrace.length,
      deletedCount: deletedIds.size,
      reclaimableBytes: eligible.reduce((sum, item) => sum + item.entry.bytes, 0),
      reclaimedBytes,
      eligible: eligible.map((item) => item.entry).slice(0, 50),
      inGrace: inGrace.slice(0, 20),
    }
    lastRun = report
    cachedPreview = report
    cachedPreviewAt = now
    cachedPreviewGrace = graceHours
    return report
  }

  function syncTimer() {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    const cfg = getSettings()?.autoArchiveCleaner
    if (!cfg || !cfg.enabled) return
    const minutes = Number(cfg.intervalMinutes ?? 10)
    const ms = Math.max(1, Number.isFinite(minutes) ? minutes : 10) * 60 * 1000
    timer = setInterval(() => {
      try { run() } catch { /* isolate periodic errors */ }
    }, ms)
    if (typeof timer.unref === 'function') timer.unref()
  }

  function status({ includePreview = true, forceScan = false } = {}) {
    const cfg = getSettings().autoArchiveCleaner
    if (!includePreview) {
      return {
        config: cfg,
        preview: cachedPreview || EMPTY_PREVIEW,
        lastRun,
      }
    }
    const grace = Number(cfg?.graceHours ?? 24)
    const now = nowFn()
    const fresh = !forceScan
      && cachedPreview !== null
      && cachedPreviewGrace === grace
      && (now - cachedPreviewAt) < PREVIEW_CACHE_TTL_MS
    const preview = fresh ? cachedPreview : run({ dryRunOverride: true })
    return {
      config: cfg,
      preview,
      lastRun,
    }
  }

  function dispose() {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  return { run, status, syncTimer, dispose }
}
