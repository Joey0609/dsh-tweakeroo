// In-memory literal search. No FTS token boundaries, session activation or disk cache.
import { setImmediate as yieldLoop } from 'node:timers/promises'
import { compareSemver, normalizeVersionString, parseSemver } from './about-dsh.js'

// DSH owns sidebar search from alpha.2 on. Treat alpha2 and alpha.2 alike.
export function supportsSessionSearch(raw) {
  const version = normalizeVersionString(raw)
    .replace(/\+[\w-]+(?:\.[\w-]+)*$/, '')
    .replace(/-alpha(\d+)(?=\.|$)/i, '-alpha.$1')
  return parseSemver(version) !== null && compareSemver(version, '0.4.0-alpha.2') < 0
}

const PAGE = 30
const HITS = 12
const CONCURRENCY = 4
const CACHE_UNITS = 24 * 1024 * 1024 // UTF-16 units, including an allowance per object
const DOC_UNITS = CACHE_UNITS / 4
const USER = 1, ASSISTANT = 2, TOOL = 4
const masks = new Map([['title', 0], ['user', USER], ['image', USER], ['assistant', ASSISTANT], ['tool', TOOL]])
const normalize = text => text.replace(/\s+/gu, ' ').trim()
const toLower = text => { const lc = text.toLowerCase(); return lc === text ? text : lc }

function messageRow(event, turn, mask) {
  const { type, data, seq } = event
  let role, message
  if (type === 'user/message' && data?.source?.kind === 'user') {
    role = 'user'
    message = data
  } else if ((mask & ASSISTANT) && type === 'assistant/message') {
    role = 'assistant'
    message = data.message
  } else if ((mask & TOOL) && type === 'tool/result') {
    role = 'tool'
    message = data.message
  } else return null
  if (!Array.isArray(message?.content)) return null
  const parts = [], images = []
  for (const block of message.content) {
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    if (role === 'user' && block.type === 'image') {
      const name = block.attachment?.name
      images.push(typeof name === 'string' ? name.split(/[\\/]/).pop().slice(0, 256) : '')
    }
  }
  const text = normalize(parts.join(''))
  if (!text && !images.length) return null
  const names = images.length ? normalize(images.join(' ')) : null
  const lower = toLower(text)
  const namesLower = names ? toLower(names) : null
  return { role, seq, turn: data.turn ?? turn, text, lower, names, namesLower }
}

function matcher(needle, mode, mask, offset) {
  const hits = []
  let total = 0
  function visit({ role, seq, turn, text, lower, names, namesLower }) {
    if (role === 'title' && mode !== 'all' && mode !== 'title') return
    if (role === 'user' && (!(mask & USER) || (mode === 'image' && names === null))) return
    if (role === 'assistant' && !(mask & ASSISTANT)) return
    if (role === 'tool' && !(mask & TOOL)) return
    let targetText = text
    let targetLower = lower ?? toLower(text)
    if (mode === 'image' && names) {
      targetText = text ? `${text} ${names}` : names
      targetLower = targetLower ? `${targetLower} ${namesLower ?? toLower(names)}` : (namesLower ?? toLower(names))
    }
    const at = targetLower.indexOf(needle)
    if (at < 0 || total++ < offset || hits.length >= HITS) return
    const left = Math.max(0, at - 42), right = at + needle.length + 72
    const snippet = (left ? '…' : '') + targetText.slice(left, right) + (right < targetText.length ? '…' : '')
    hits.push({ role, seq, turn, snippet, ...(names != null ? { hasImage: true } : {}) })
  }
  function result(doc, id) {
    const title = doc.title || doc.first || id
    // The first user message is a display fallback, never a second title hit.
    if (doc.title) visit({ role: 'title', seq: doc.titleSeq, turn: null, text: title, lower: doc.titleLower })
    const nextHitOffset = offset + hits.length
    return { title, total, hits, nextHitOffset, hasMore: nextHitOffset < total }
  }
  return { visit, result }
}

// Only retain requested roles. Oversized logs remain fully searchable: once the
// document limit is reached, subsequent rows go straight to the matcher.
async function fold(cut, prior, mask, visit, signal) {
  const doc = prior ? { ...prior, rows: prior.rows.slice() } : {
    rows: [], mask, through: -1, units: 512, turn: null, first: '', title: '', titleLower: '', titleSeq: null,
  }
  const end = cut.cursor + 1
  for (let from = doc.through + 1; from < end; from += 512) {
    signal.throwIfAborted()
    const events = await cut.data.readEvents(from, Math.min(from + 512, end))
    signal.throwIfAborted()
    for (const event of events) {
      if (event.type === 'turn/start') doc.turn = event.data.turn
      if (event.type === 'session/title' && typeof event.data?.title === 'string') {
        doc.title = normalize(event.data.title).slice(0, 512)
        doc.titleLower = toLower(doc.title)
        doc.titleSeq = event.seq
      }
      // A fork's seed already appears under its parent. Rewinds replace the
      // archived source in the sidebar, so preserve their shared prefix.
      if (event.seq < cut.inheritedEventCount && cut.header.origin !== 'rewind') continue
      // A narrower query can advance a wider cached cut. Keep its role set
      // complete even when the current matcher only consumes some roles.
      if (event.type === 'user/message' && !(doc.mask & USER) && doc.first) continue
      const row = messageRow(event, doc.turn, doc.mask)
      if (!row) continue
      if (row.role === 'user') {
        if (!doc.first) doc.first = row.text.slice(0, 100)
        if (!(doc.mask & USER)) continue
      }
      visit(row)
      const lowerUnits = (row.lower !== row.text ? row.lower.length : 0) + (row.namesLower && row.namesLower !== row.names ? row.namesLower.length : 0)
      doc.units += 96 + row.text.length + (row.names?.length || 0) + lowerUnits
      if (doc.units <= DOC_UNITS) doc.rows.push(row)
    }
    if (from + 512 < end) await yieldLoop()
  }
  doc.through = cut.cursor
  doc.revision = cut.revision
  doc.view = cut.source === 'live' ? new WeakRef(cut.data) : null
  return doc
}

export function createSessionSearchService({ getSessionQuery, getWorkspaces, getArchivedSessionIds, getSessionPersistence }) {
  const cache = new Map()
  let units = 0, generation = new AbortController(), disposed = false
  let tail = Promise.resolve(), pending = 0
  function remove(id) {
    const old = cache.get(id)
    if (old) { units -= old.units; cache.delete(id) }
  }
  function reset() {
    generation.abort()
    generation = new AbortController()
    cache.clear()
    units = 0
  }
  async function matchSession(query, record, revision, mask, match, signal) {
    const id = record.header.id
    const old = cache.get(id)
    const covered = old && (old.mask & mask) === mask
    let cut, doc
    try {
      if (covered && !record.live && revision && revision === old.revision) {
        doc = old
      } else {
        cut = await query.observeSession(id, { signal, projectionMode: 'none' })
        signal.throwIfAborted()
        if (cut.header.id !== id || !Number.isSafeInteger(cut.cursor)) throw new Error('Invalid observation')
        // Live logs are append-only. Identity of the read-only view prevents
        // stale reuse if a different live instance adopts the same id.
        if (covered && (cut.revision && old.revision === cut.revision ||
            cut.source === 'live' && old.view?.deref() === cut.data && old.through <= cut.cursor)) doc = old
      }
      if (doc) for (const row of doc.rows) match.visit(row)
      if (!doc || (cut && doc.through !== cut.cursor)) {
        doc = await fold(cut, doc, mask, match.visit, signal)
      }
      signal.throwIfAborted()
      remove(id)
      if (doc.units <= DOC_UNITS) {
        cache.set(id, doc)
        units += doc.units
        while (units > CACHE_UNITS || cache.size > 4096) remove(cache.keys().next().value)
      }
      return match.result(doc, id)
    } finally { cut?.[Symbol.dispose]() }
  }
  async function search(body, signal, onGroup) {
    signal.throwIfAborted()
    const { mode = 'all', offset = 0, hitOffset = 0, workspaceId, sessionId } = body
    if (typeof body.query !== 'string' || body.query.length > 256 ||
        (mode !== 'all' && !masks.has(mode)) ||
        ![offset, hitOffset].every(n => Number.isSafeInteger(n) && n >= 0) ||
        [workspaceId, sessionId].some(id => id != null && (typeof id !== 'string' || id.length > 256)) ||
        (hitOffset && !sessionId)) return { ok: false, error: 'invalid_search' }
    const needle = normalize(body.query).toLowerCase()
    if (!needle) return { ok: true, groups: [], hasMore: false, nextOffset: 0, partial: false, skipped: 0 }
    const mask = mode === 'all' ? (body.includeUser !== false ? USER : 0) |
      (body.includeAssistant === true ? ASSISTANT : 0) | (body.includeTools === true ? TOOL : 0) : masks.get(mode)
    const query = getSessionQuery()
    if (!query?.listSessions || !query?.observeSession) return { ok: false, error: 'session_query_unavailable' }
    const records = await query.listSessions(signal)
    const workspaces = await getWorkspaces()
    const archiveIds = await getArchivedSessionIds?.()
    if (getArchivedSessionIds && !archiveIds) return { ok: false, error: 'archive_state_unavailable' }
    const archived = new Set(archiveIds)
    const owners = new Map()
    for (const ws of workspaces) for (const id of ws.sessionIds || []) owners.set(id, ws.id)
    signal.throwIfAborted()
    const present = new Set(records.map(row => row.header.id))
    for (const id of cache.keys()) if (!present.has(id)) remove(id)
    // listSessions intentionally strips persistence revisions. Only pay for a
    // second lightweight listing when there are cold documents to reuse.
    const revisions = new Map()
    if (records.some(r => !r.live && cache.get(r.header.id)?.revision)) {
      try {
        const snapshots = await getSessionPersistence?.()?.list?.({ signal })
        for (const entry of snapshots || []) revisions.set(entry.header.id, entry.revision)
      } catch { signal.throwIfAborted() } // observeSession validates the cut on a miss
    }
    const candidates = []
    for (const record of records) {
      const { id, origin } = record.header
      if (origin === 'side' || origin === 'subagent' || (sessionId && sessionId !== id)) continue
      if (workspaceId && owners.get(id) !== workspaceId) continue
      if (archived.has(id) && body.includeArchived !== true) continue
      candidates.push(record)
    }
    const groups = []
    let skipped = 0, found = 0, hasMore = false
    for (let i = 0; i < candidates.length && !hasMore; i += CONCURRENCY) {
      if (i > 0) await yieldLoop()
      signal.throwIfAborted()
      const batch = candidates.slice(i, i + CONCURRENCY)
      const results = await Promise.all(batch.map(async record => {
        const match = matcher(needle, mode, mask, hitOffset)
        try {
          return { record, group: await matchSession(query, record, revisions.get(record.header.id), mask, match, signal) }
        } catch {
          signal.throwIfAborted()
          return { record, error: true }
        }
      }))
      for (const entry of results) {
        if (entry.error) { skipped++; continue }
        if (!entry.group.total || found++ < offset) continue
        if (groups.length >= PAGE) { hasMore = true; break }
        const id = entry.record.header.id
        const item = { sessionId: id, workspaceId: owners.get(id) || null, archived: archived.has(id), ...entry.group }
        groups.push(item)
        onGroup?.(item)
      }
    }
    signal.throwIfAborted()
    return { ok: true, groups, hasMore, nextOffset: offset + groups.length, partial: skipped > 0, skipped }
  }
  return {
    dispose() { disposed = true; reset() },
    async handle(body, requestSignal, onGroup) {
      requestSignal?.throwIfAborted()
      if (disposed) return { ok: false, error: 'search_disposed' }
      if (body?.action === 'rebuild') { reset(); return { ok: true } }
      if (body?.action !== 'search') return { ok: false, error: 'invalid_action' }
      if (pending >= 4) return { ok: false, error: 'search_busy' }
      const signal = requestSignal ? AbortSignal.any([generation.signal, requestSignal]) : generation.signal
      // Serialize cold reads so concurrent lookups share completed documents
      // without borrowing another request's AbortSignal or observation lease.
      pending++
      const task = tail.then(() => search(body, signal, onGroup))
      tail = task.catch(() => {})
      try { return await task } finally { pending-- }
    },
  }
}
