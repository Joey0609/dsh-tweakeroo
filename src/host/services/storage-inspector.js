import { lstat, opendir, realpath, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { basename, isAbsolute, relative, resolve, sep } from 'node:path'

const MAX_ENTRIES = 1_000_000
const MAX_DEPTH = 24
const MAX_LARGEST = 80
const STORAGE_SNAPSHOT = 'tweakeroo-storage-v1.json'
const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024
const DSH_GROUPS = [
  ['sessions', ['sessions', 'session']], ['attachments', ['attachments', 'attachment', 'uploads']],
  ['cache', ['cache', 'caches', 'http-cache']], ['storage', ['storages', 'storage']],
  ['logs', ['logs', 'log']], ['models', ['models', 'model']], ['plugins', ['plugins', 'plugin']],
]
const WS_GROUPS = [
  ['source', ['src', 'source', 'app', 'lib']], ['tests', ['test', 'tests', '__tests__']],
  ['build', ['dist', 'build', 'out', 'target', '.next', '.output']],
  ['dependencies', ['node_modules', 'vendor', '.pnpm']], ['assets', ['assets', 'public', 'static']],
  ['metadata', ['.git', '.github', '.vscode']],
]

function emptyMap(groups) { return Object.fromEntries([...groups.map(([key]) => [key, 0]), ['other', 0]]) }
function pathParts(rel) { return rel.split(/[\\/]/).filter(Boolean) }
function categoryFor(rel, groups) {
  const parts = pathParts(rel).map((part) => part.toLowerCase())
  if (groups === DSH_GROUPS && parts[0] === 'storages' && parts[1] === 'session_projcache' && parts[2] === 'sessions') return 'projectionCache'
  return groups.find(([, names]) => names.includes(parts[0]))?.[0] || 'other'
}
function aborted(signal) {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : Object.assign(new Error('Scan cancelled'), { name: 'AbortError' })
}
function sessionLogFile(rel) { return /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/i.test(basename(rel)) }

function scanFailure(error) {
  if (['EPERM', 'EACCES'].includes(error?.code)) return 'permission'
  if (['ENOENT', 'ENOTDIR'].includes(error?.code)) return 'changed'
  return 'unreadable'
}

// No file names, session rows or mutable counters in repeated chart frames.
function chartSnapshot({ totals, files, directories, skipped, reasons, incomplete, totalBytes }) {
  return { totals: { ...totals }, files, directories, skipped, reasons: { ...reasons }, incomplete, totalBytes }
}

async function scanRoot(rootPath, groups, signal, report) {
  const totals = emptyMap(groups)
  if (groups === DSH_GROUPS) totals.projectionCache = 0
  const largest = []
  const sessionById = new Map()
  let files = 0
  let directories = 0
  let skipped = 0
  let entriesSeen = 0
  let totalBytes = 0
  let incomplete = false
  const reasons = {}
  const skip = reason => {
    reasons[reason] = (reasons[reason] || 0) + 1
    skipped++
    if (reason !== 'links' && reason !== 'special') incomplete = true
  }
  let nextReport = 0
  const progress = (directory, force = false) => {
    if (!report || (!force && Date.now() < nextReport)) return
    nextReport = Date.now() + 180
    report(directory, chartSnapshot({ totals, files, directories, skipped, reasons, incomplete, totalBytes }))
  }
  progress('', true)
  const root = resolve(rootPath)
  let rootReal
  try {
    const rootStat = await lstat(root)
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('invalid root')
    rootReal = await realpath(root)
  } catch { aborted(signal); return null }

  // Session trees are traversed first so useful session data is retained under the global work cap.
  const stack = [{ path: root, rel: '', depth: 0 }]
  while (stack.length) {
    aborted(signal)
    if (entriesSeen >= MAX_ENTRIES) { skip('limit'); break }
    const current = stack.pop()
    progress(current.rel)
    let dir
    try {
      const target = await realpath(current.path)
      if (relative(rootReal, target) !== current.rel || (await lstat(current.path)).isSymbolicLink()) {
        skip('changed'); continue
      }
      dir = await opendir(current.path)
    } catch (error) { aborted(signal); skip(scanFailure(error)); continue }
    directories++
    const childDirs = []
    const pendingFiles = []
    const flushFiles = async () => {
      if (!pendingFiles.length) return
      const batch = pendingFiles.splice(0, pendingFiles.length)
      const stats = await Promise.all(batch.map(async ({ full, rel }) => {
        try {
          const st = await lstat(full)
          if (!st.isFile() || st.isSymbolicLink()) return { rel, error: 'changed' }
          return { rel, bytes: st.size }
        } catch (error) {
          return { rel, error: scanFailure(error) }
        }
      }))
      aborted(signal)
      for (const item of stats) {
        if (item.error) { skip(item.error); continue }
        files++
        const { rel, bytes } = item
        totalBytes += bytes
        const category = categoryFor(rel, groups)
        totals[category] = (totals[category] || 0) + bytes
        if (groups === DSH_GROUPS && category === 'sessions' && sessionLogFile(rel)) {
          const parts = pathParts(rel)
          const id = parts.length >= 2 ? parts.at(-2) : basename(rel)
          const row = sessionById.get(id) || { id, logBytes: 0, projectionBytes: 0, files: 0 }
          row.logBytes += bytes; row.files++
          sessionById.set(id, row)
        } else if (groups === DSH_GROUPS && category === 'projectionCache' && rel.toLowerCase().endsWith('.json')) {
          const id = basename(rel).replace(/\.json$/i, '')
          const row = sessionById.get(id) || { id, logBytes: 0, projectionBytes: 0, files: 0 }
          row.projectionBytes += bytes; row.files++
          sessionById.set(id, row)
        }
        const entryItem = { path: rel, bytes }
        if (largest.length < MAX_LARGEST) largest.push(entryItem)
        else {
          let smallest = 0
          for (let i = 1; i < largest.length; i++) if (largest[i].bytes < largest[smallest].bytes) smallest = i
          if (bytes > largest[smallest].bytes) largest[smallest] = entryItem
        }
      }
      progress(current.rel)
    }
    try {
      for await (const entry of dir) {
        aborted(signal)
        if (groups === DSH_GROUPS && !current.depth && entry.name === STORAGE_SNAPSHOT) continue
        if (entriesSeen >= MAX_ENTRIES) { skip('limit'); break }
        entriesSeen++
        progress(current.rel)
        const rel = current.rel ? `${current.rel}${sep}${entry.name}` : entry.name
        if (entry.isSymbolicLink()) { skip('links'); continue }
        const full = resolve(current.path, entry.name)
        const within = relative(root, full)
        if (within.startsWith(`..${sep}`) || within === '..' || isAbsolute(within)) { skip('changed'); continue }
        if (entry.isDirectory()) {
          if (current.depth >= MAX_DEPTH) { skip('depth'); continue }
          childDirs.push({ path: full, rel, depth: current.depth + 1 })
          continue
        }
        if (!entry.isFile()) { skip('special'); continue }
        pendingFiles.push({ full, rel })
        if (pendingFiles.length >= 24) await flushFiles()
      }
      await flushFiles()
    } catch (error) { aborted(signal); skip(scanFailure(error)) }
    aborted(signal)
    if (reasons.limit) break
    // Stack is LIFO. Reverse rank/name order so sessions and cache directories are popped first.
    if (!current.depth) childDirs.sort((a, b) => {
      const rank = (item) => {
        const first = pathParts(item.rel)[0]?.toLowerCase()
        if (first === 'sessions') return 0
        if (first === 'storages') return 1
        return 2
      }
      return rank(b) - rank(a) || b.rel.localeCompare(a.rel)
    })
    for (const child of childDirs) stack.push(child)
  }
  aborted(signal)
  if (!directories) return null
  largest.sort((a, b) => b.bytes - a.bytes)
  const sessions = [...sessionById.values()].sort((a, b) => (b.logBytes + b.projectionBytes) - (a.logBytes + a.projectionBytes)).slice(0, 250)
  for (const item of largest) item.fullPath = resolve(root, item.path)
  progress('', true)
  return { fullPath: root, totals, totalBytes, largest, sessions, files, directories, skipped, reasons, entriesSeen, incomplete }
}

// Persist only the last completed scan locally, never in LAN-synced preferences.
async function saveSnapshot(home, snapshot, signal) {
  const path = resolve(home, STORAGE_SNAPSHOT)
  const temp = `${path}.${randomUUID()}.tmp`
  const text = JSON.stringify(snapshot, (key, value) => key === 'fullPath' ? undefined : value)
  if (Buffer.byteLength(text) > MAX_SNAPSHOT_BYTES || (await lstat(home)).isSymbolicLink()) return false
  const previous = await lstat(path).catch(error => { if (error.code !== 'ENOENT') throw error })
  if (previous && !previous.isFile()) return false
  try {
    await writeFile(temp, text, { mode: 0o600, flag: 'wx', signal })
    aborted(signal)
    await rename(temp, path)
    return true
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

function restoreSection(section, root) {
  const count = n => Number.isSafeInteger(n) && n >= 0
  if (!section || ![section.files, section.directories, section.totalBytes, section.skipped].every(count) ||
      !section.totals || !Object.values(section.totals).every(count) || !Object.values(section.reasons || {}).every(count) ||
      !Array.isArray(section.sessions) || section.sessions.length > 250 || !section.sessions.every(row => typeof row?.id === 'string' && count(row.logBytes) && count(row.projectionBytes)) ||
      !Array.isArray(section.largest) || section.largest.length > MAX_LARGEST) return null
  for (const item of section.largest) {
    if (typeof item?.path !== 'string' || !item.path || !count(item.bytes) || isAbsolute(item.path) || item.path.includes('\0') || pathParts(item.path).includes('..')) return null
    const full = resolve(root, item.path)
    if (relative(root, full) !== item.path) return null
    item.fullPath = full
  }
  return { ...section, fullPath: resolve(root) }
}

async function loadSnapshot(home, registered, signal) {
  try {
    const path = resolve(home, STORAGE_SNAPSHOT)
    const st = await lstat(path)
    if (!st.isFile() || st.size > MAX_SNAPSHOT_BYTES || (await lstat(home)).isSymbolicLink()) return null
    const saved = JSON.parse(await readFile(path, { encoding: 'utf8', signal }))
    if (saved.version !== 1 || !Number.isSafeInteger(saved.scannedAt)) return null
    const dshHome = restoreSection(saved.dshHome, home)
    if (!dshHome) return null
    const ws = saved.workspace && Array.isArray(registered) && registered.find(item => item?.id === saved.workspace.id && typeof item?.root === 'string' && isAbsolute(item.root) && resolve(item.root) === saved.workspaceRoot)
    const workspace = ws ? restoreSection(saved.workspace, ws.root) : null
    if (workspace) workspace.name = String(ws.name || ws.id)
    return { scannedAt: saved.scannedAt, dshHome, workspace, incomplete: !!(dshHome.incomplete || workspace?.incomplete) }
  } catch { aborted(signal); return null }
}

function workspaceList(registered) {
  return Array.isArray(registered)
    ? registered.filter((item) => item && typeof item.id === 'string' && typeof item.root === 'string')
      .map((item) => ({ id: item.id, name: String(item.name || item.id) })).slice(0, 500)
    : []
}

function openWindowsHome(root, signal) {
  const explorer = resolve(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe')
  return new Promise((accept, reject) => {
    const child = spawn(explorer, [root], { signal, stdio: 'ignore', shell: false })
    child.once('error', reject)
    child.once('exit', (code, reason) => {
      // Explorer can return 1 when the existing desktop takes the request.
      if (code === 0 || code === 1) accept()
      else reject(Object.assign(new Error('Explorer failed'), { code: code ?? reason }))
    })
  })
}

export function createStorageInspectorService({ dshHome, getWorkspaces, openHome = process.platform === 'win32' ? openWindowsHome : null }) {
  if (typeof dshHome !== 'string' || !dshHome) throw new TypeError('dshHome is required')
  if (typeof getWorkspaces !== 'function') throw new TypeError('getWorkspaces is required')
  let scanning = false
  const lifetime = new AbortController()

  return {
    dispose() { lifetime.abort() },
    async handle(body = {}, signal, onProgress) {
      signal = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
      if (body?.action === 'open-home') {
        if (!openHome) return { ok: false, error: 'use_desktop' }
        if (Object.keys(body).length !== 1) return { ok: false, error: 'invalid_action' }
        aborted(signal)
        const root = resolve(dshHome)
        const info = await lstat(root).catch(() => null)
        if (!info?.isDirectory() || info.isSymbolicLink()) return { ok: false, error: 'home_unavailable' }
        aborted(signal)
        try {
          await openHome(root, signal)
          return { ok: true, opened: true }
        } catch (error) {
          aborted(signal)
          return { ok: false, error: 'explorer_failed', code: String(error.code ?? 'UNKNOWN').slice(0, 32) }
        }
      }
      if (body?.action === 'list') {
        aborted(signal)
        const registered = await getWorkspaces()
        aborted(signal)
        const lastScan = await loadSnapshot(dshHome, registered, signal)
        return { ok: true, workspaceOptions: workspaceList(registered), ...(lastScan ? { lastScan } : {}) }
      }
      if (body?.action !== 'scan') return { ok: false, error: 'invalid_action' }
      if (scanning) return { ok: false, error: 'scan_in_progress' }
      scanning = true
      try {
        aborted(signal)
        const registered = await getWorkspaces()
        const workspaceOptions = workspaceList(registered)
        aborted(signal)
        let selected = null
        if (body.workspaceId !== undefined && body.workspaceId !== null && body.workspaceId !== '') {
          if (typeof body.workspaceId !== 'string' || body.workspaceId.length > 256) return { ok: false, error: 'invalid_workspace' }
          selected = Array.isArray(registered) ? registered.find((item) => item?.id === body.workspaceId && typeof item.root === 'string') : null
          if (!selected || !isAbsolute(selected.root)) return { ok: false, error: 'workspace_not_registered' }
          const root = resolve(selected.root)
          if (root === resolve(dshHome) || root.startsWith(resolve(dshHome) + sep)) return { ok: false, error: 'invalid_workspace' }
        }
        const phases = selected ? 2 : 1
        const home = await scanRoot(dshHome, DSH_GROUPS, signal, onProgress && ((directory, p) => onProgress({
          directory, phase: 1, phases, dshHome: p, files: p.files, directories: p.directories, totalBytes: p.totalBytes, skipped: p.skipped,
        })))
        if (!home) return { ok: false, error: 'home_unavailable' }
        const homeChart = chartSnapshot(home)
        const workspaceProgress = onProgress && ((directory, p) => onProgress({
          directory, phase: 2, phases, dshHome: homeChart, workspace: p,
          files: home.files + p.files, directories: home.directories + p.directories,
          totalBytes: home.totalBytes + p.totalBytes, skipped: home.skipped + p.skipped,
        }))
        const project = selected ? await scanRoot(selected.root, WS_GROUPS, signal, workspaceProgress) : null
        if (selected && !project) return { ok: false, error: 'workspace_unavailable' }
        const workspace = selected ? { id: selected.id, name: String(selected.name || selected.id), ...project } : null
        const scannedAt = Date.now()
        aborted(signal)
        const saved = await saveSnapshot(dshHome, { version: 1, scannedAt, dshHome: home, workspace, workspaceRoot: selected && resolve(selected.root) }, signal).catch(() => false)
        aborted(signal)
        return { ok: true, scannedAt, saved, incomplete: home.incomplete || Boolean(workspace?.incomplete), limits: { maxEntries: MAX_ENTRIES, maxDepth: MAX_DEPTH }, workspaceOptions, dshHome: home, workspace }
      } finally { scanning = false }
    },
  }
}
