// HTTP API router for dsh-tweakeroo host endpoints (/plugins/tweakeroo/*).
import { once } from 'node:events'
import { flashTaskbar } from '../services/taskbar-flash.js'
import { createDesktopActivator } from '../services/desktop-activate.js'
import { createTaskbarBadgeService } from '../services/taskbar-badge.js'
import { deleteArchivedSession } from '../services/archive-delete.js'
import { CONTEXT_WEIGHTS_ROUTE } from '../services/context-weights.js'
import { sessionContextReport } from '../services/context-surface.js'

export const SETTINGS_ROUTE = '/plugins/tweakeroo/settings'
export const CONTEXT_ROUTE = '/plugins/tweakeroo/context'
export const TEMP_WORKSPACE_ROUTE = '/plugins/tweakeroo/temp-workspace'
export const ARCHIVE_CLEANER_ROUTE = '/plugins/tweakeroo/archive-cleaner'
export const PASTE_DOCK_ROUTE = '/plugins/tweakeroo/paste-dock'
export const SOUNDS_ROUTE = '/plugins/tweakeroo/sounds'
export const LAN_ACCESS_ROUTE = '/plugins/tweakeroo/lan-access'
export const PROMPT_POLISH_ROUTE = '/plugins/tweakeroo/prompt-polish'
export const ABOUT_DSH_ROUTE = '/plugins/tweakeroo/about-dsh'
export const SUGGESTIONS_ROUTE = '/plugins/tweakeroo/followup-suggestions'
export const SELECTION_ROUTE = '/plugins/tweakeroo/selection-followup'
export const INSTRUCTIONS_ROUTE = '/plugins/tweakeroo/instructions'
export const STORAGE_ROUTE = '/plugins/tweakeroo/storage-inspector'
export const SESSION_SEARCH_ROUTE = '/plugins/tweakeroo/session-search'
export const TASKBAR_BADGE_ROUTE = '/plugins/tweakeroo/taskbar-badge'

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let settled = false
    const fail = (err) => {
      if (settled) return
      settled = true
      chunks.length = 0
      reject(err)
    }
    req.on('data', (chunk) => {
      if (settled) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buf.length
      if (total > maxBytes) {
        fail(new Error('payload too large'))
        return
      }
      chunks.push(buf)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      const text = Buffer.concat(chunks).toString('utf8').trim()
      chunks.length = 0
      if (text === '') {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    req.on('error', fail)
  })
}

function toggleInList(list, item, enabled) {
  const set = new Set(Array.isArray(list) ? list : [])
  if (enabled) set.delete(item)
  else set.add(item)
  return [...set]
}

export function registerHttpRoutes(webServer, {
  monitor,
  getSettings,
  updateSettings,
  contextCtrl,
  getSession,
  getSessionQuery,
  getTokenMeter,
  getCompaction,
  tempWorkspaceSvc,
  archiveCleanerSvc,
  archiveAccess,
  pasteDockSvc,
  soundSvc,
  lanAccessSvc,
  promptPolishSvc,
  followupSvc,
  instructionsSvc,
  storageInspectorSvc,
  sessionSearchSvc,
  aboutDshSvc,
  taskbarBadgeSvc,
  activateDesktop = createDesktopActivator(),
}) {
  if (!webServer || typeof webServer.register !== 'function') return () => {}
  const disposers = []

  const add = (path, handler, auth) => {
    const d = webServer.register({
      kind: 'exact', path, ...(auth ? { auth } : {}),
      handler: async (req, res) => {
        const method = String(req?.method ?? 'GET').toUpperCase()
        if (lanAccessSvc && req?.socket?.localPort) {
          lanAccessSvc.noteTargetPort(req.socket.localPort)
        }
        if (method === 'OPTIONS') {
          res.writeHead(204)
          res.end()
          return
        }
        try {
          await handler(req, res, method)
        } catch (error) {
          if (res.destroyed || res.writableEnded) return
          if (res.headersSent) { res.destroy(); return }
          sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
      },
    })
    if (typeof d === 'function') disposers.push(d)
  }

  const isLocalReq = (req) => {
    const ip = req.socket?.remoteAddress
    return !req.headers?.['x-tweakeroo-lan']
      && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)
      && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers?.host ?? '')
  }

  const checkLocal = (req, res) => {
    if (!isLocalReq(req)) {
      sendJson(res, 403, { ok: false, error: 'Local access required' })
      return false
    }
    return true
  }

  const normalizeHost = (host, protocol) => {
    const lower = String(host || '').toLowerCase()
    if (protocol === 'http:' && lower.endsWith(':80')) return lower.slice(0, -3)
    if (protocol === 'https:' && lower.endsWith(':443')) return lower.slice(0, -4)
    return lower
  }

  const checkJson = (req, res) => {
    if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] ?? '')) {
      sendJson(res, 415, { ok: false, error: 'JSON required' })
      return false
    }
    return true
  }

  const checkOrigin = (req, res) => {
    const origin = req.headers?.origin
    if (!origin) return true
    try {
      if (typeof req.headers.host === 'string') {
        const parsed = new URL(origin)
        if (parsed.host === normalizeHost(req.headers.host, parsed.protocol)) return true
      }
    } catch { /* fall through */ }
    sendJson(res, 403, { ok: false, error: 'Origin mismatch' })
    return false
  }

  // Require authenticated JSON requests; disk operations are local-only even via the LAN proxy.
  const post = (path, run, { local = false, maxBytes = 256 * 1024 } = {}) => {
    add(path, async (req, res, method) => {
      if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST required' })
      if (!checkJson(req, res)) return
      if (local && !checkLocal(req, res)) return
      if (!checkOrigin(req, res)) return
      const controller = new AbortController()
      const cancel = () => controller.abort()
      res.once('close', cancel)
      try {
        const body = await readJsonBody(req, maxBytes)
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid request')
        controller.signal.throwIfAborted()
        const result = await run(body, controller.signal, res)
        if (result && !res.destroyed) sendJson(res, 200, { ok: true, ...result })
      } finally { res.off('close', cancel) }
    }, 'required')
  }
  post(INSTRUCTIONS_ROUTE, body => instructionsSvc.handle(body), { local: true, maxBytes: 2 * 1024 * 1024 })
  post('/plugins/tweakeroo/connector-monitor', body => monitor.read(body), { local: true, maxBytes: 512 })
  post(CONTEXT_WEIGHTS_ROUTE, async ({ sessionId, messageTokens }, signal) => {
    if (typeof sessionId !== 'string' || !/^[\w-][\w.-]{0,199}$/.test(sessionId)) throw new Error('Invalid session')
    if (messageTokens !== undefined && (!Number.isSafeInteger(messageTokens) || messageTokens < 0)) {
      throw new Error('Invalid message token count')
    }
    const services = { getSession, getSessionQuery, getTokenMeter, getCompaction }
    return await sessionContextReport(services, sessionId, messageTokens, signal) ?? { weights: null }
  }, { local: true, maxBytes: 1024 })
  post(STORAGE_ROUTE, async (body, signal, res) => {
    if (body.action !== 'scan' || body.streamFormat !== 'ndjson') return storageInspectorSvc.handle(body, signal)
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    const result = await storageInspectorSvc.handle(body, signal, progress => {
      // Drop intermediate snapshots for slow readers; never drop the final report.
      if (!signal.aborted && !res.writableNeedDrain) res.write(JSON.stringify({ progress }) + '\n')
    })
    if (!signal.aborted) res.end(JSON.stringify(result) + '\n')
  }, { local: true })
  if (sessionSearchSvc) post(SESSION_SEARCH_ROUTE, async (body, signal, res) => {
    if (body.action !== 'search' || body.streamFormat !== 'ndjson') return sessionSearchSvc.handle(body, signal)
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    const result = await sessionSearchSvc.handle(body, signal, group => {
      if (!signal.aborted && !res.destroyed) res.write(JSON.stringify({ progress: { group } }) + '\n')
    })
    if (!signal.aborted && !res.destroyed) res.end(JSON.stringify(result) + '\n')
  }, { local: true, maxBytes: 8192 })
  post(SUGGESTIONS_ROUTE, (body, signal) => followupSvc.suggest(body, signal))
  post(SELECTION_ROUTE, async (body, signal, res) => {
    const framed = body.streamFormat === 'ndjson'
    let usage = null
    for await (const text of followupSvc.ask(body, signal, value => { usage = value })) {
      if (!res.headersSent) res.writeHead(200, { 'Content-Type': (framed ? 'application/x-ndjson' : 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      if (!res.write(framed ? JSON.stringify({ text }) + '\n' : text)) await once(res, 'drain', { signal })
    }
    res.end(framed ? JSON.stringify({ done: true, usage }) + '\n' : undefined)
  })

  // 1. General host settings
  add(SETTINGS_ROUTE, async (req, res, method) => {
    if (method === 'GET') {
      sendJson(res, 200, { ok: true, settings: getSettings(), capabilities: { sessionSearch: !!sessionSearchSvc } })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req, 512 * 1024)
      if (!isLocalReq(req) && body && typeof body === 'object') {
        const hasHostOnlyKey = Object.keys(body).some((k) => k !== 'clientPrefsPatch')
        if (hasHostOnlyKey) {
          sendJson(res, 403, { ok: false, error: 'Local access required' })
          return
        }
      }
      const next = updateSettings(body)
      sendJson(res, 200, { ok: true, settings: next })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 2. Context injection rules
  add(CONTEXT_ROUTE, async (req, res, method) => {
    if (method === 'GET') {
      const data = await contextCtrl.inspectInventory()
      sendJson(res, 200, { ok: true, ...data })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkLocal(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req)
      const cur = getSettings()
      if (body.action === 'toggle-section' && typeof body.name === 'string') {
        updateSettings({ disabledSections: toggleInList(cur.disabledSections, body.name, body.enabled === true) })
      } else if (body.action === 'toggle-context' && typeof body.name === 'string') {
        updateSettings({ disabledContexts: toggleInList(cur.disabledContexts, body.name, body.enabled === true) })
      } else if (body.action === 'toggle-time-context') {
        const remove = body.removeTimeContext === true
        updateSettings({ removeTimeContext: remove, timeContextMode: remove ? 'remove' : 'default' })
      } else if (body.action === 'set-time-context-mode') {
        const mode = body.timeContextMode === 'compact' || body.timeContextMode === 'remove' ? body.timeContextMode : 'default'
        updateSettings({ timeContextMode: mode, removeTimeContext: mode === 'remove' })
      } else if (body.action === 'upsert-rule' && body.rule && typeof body.rule === 'object') {
        const id = typeof body.rule.id === 'string' && body.rule.id.trim() !== ''
          ? body.rule.id.trim()
          : `rule-${Date.now()}`
        const rule = {
          id,
          name: String(body.rule.name ?? '').trim(),
          target: body.rule.target === 'system' ? 'system' : 'runtime-context',
          enabled: body.rule.enabled !== false,
          text: String(body.rule.text ?? ''),
        }
        const others = (cur.customRules ?? []).filter((r) => r.id !== id)
        updateSettings({ customRules: [...others, rule] })
      } else if (body.action === 'delete-rule' && typeof body.id === 'string') {
        updateSettings({ customRules: (cur.customRules ?? []).filter((r) => r.id !== body.id) })
      } else if (body.action === 'toggle-rule' && typeof body.id === 'string') {
        updateSettings({
          customRules: (cur.customRules ?? []).map((r) => (r.id === body.id ? { ...r, enabled: body.enabled === true } : r)),
        })
      }
      const data = await contextCtrl.inspectInventory()
      sendJson(res, 200, { ok: true, ...data })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 3. Temp workspace allocation & directory configuration for ungrouped sessions
  add(TEMP_WORKSPACE_ROUTE, async (req, res, method) => {
    if (method === 'GET') {
      sendJson(res, 200, { ok: true, ...tempWorkspaceSvc.info() })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req)
      if (body.action === 'set-dir') {
        if (!checkLocal(req, res)) return
        const dir = typeof body.dir === 'string' ? body.dir.trim() : ''
        const norm = (p) => {
          let s = String(p || '').trim().replace(/\\/g, '/').replace(/\/+$/, '')
          if (/^[a-zA-Z]:(\/|$)/.test(s)) s = s.toLowerCase()
          return s
        }
        const effective = dir && norm(dir) === norm(tempWorkspaceSvc.defaultRootDir) ? '' : dir
        updateSettings({ tempWorkspaceDir: effective })
        sendJson(res, 200, { ok: true, ...tempWorkspaceSvc.info() })
        return
      }
      if (body.action === 'reset-dir') {
        if (!checkLocal(req, res)) return
        updateSettings({ tempWorkspaceDir: '' })
        sendJson(res, 200, { ok: true, ...tempWorkspaceSvc.info() })
        return
      }
      if (body.action === 'ensure-dir') {
        try {
          const ensured = tempWorkspaceSvc.ensureDir(body.dir)
          sendJson(res, 200, { ok: true, ...ensured })
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'invalid temp workspace directory' })
        }
        return
      }
      const allocated = tempWorkspaceSvc.allocate()
      sendJson(res, 200, { ok: true, ...allocated })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 4. Auto-archive cleaner status, config update, dry-run scan, and manual clean
  add(ARCHIVE_CLEANER_ROUTE, async (req, res, method) => {
    if (method === 'GET') {
      const rawUrl = String(req?.url || '')
      const configOnly = rawUrl.includes('configOnly=1')
      const forceScan = rawUrl.includes('force=1')
      sendJson(res, 200, { ok: true, ...archiveCleanerSvc.status({ includePreview: !configOnly, forceScan }) })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkLocal(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req)
      if (body.action === 'update' && body.config && typeof body.config === 'object') {
        const cur = getSettings().autoArchiveCleaner ?? {}
        updateSettings({ autoArchiveCleaner: { ...cur, ...body.config } })
        archiveCleanerSvc.syncTimer()
        sendJson(res, 200, { ok: true, ...archiveCleanerSvc.status() })
        return
      }
      if (body.action === 'run') {
        const report = archiveCleanerSvc.run({
          dryRunOverride: typeof body.dryRun === 'boolean' ? body.dryRun : undefined,
          force: body.force === true,
        })
        sendJson(res, 200, { ok: true, report, ...archiveCleanerSvc.status() })
        return
      }
      sendJson(res, 400, { ok: false, error: 'unknown action' })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 5. Paste Dock storage (pastes/*.txt)
  add(PASTE_DOCK_ROUTE, async (req, res, method) => {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'method not allowed' })
      return
    }
    if (!checkJson(req, res) || !checkOrigin(req, res)) return
    try {
      const body = await readJsonBody(req, 4 * 1024 * 1024)
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { ok: false, error: 'Invalid request' })
        return
      }
      if (body.action === 'save') {
        const item = pasteDockSvc.save({ text: body.text, cwd: body.cwd })
        sendJson(res, 200, { ok: true, item })
        return
      }
      if (body.action === 'read') {
        const item = pasteDockSvc.read(body.filePath)
        sendJson(res, 200, { ok: true, item })
        return
      }
      if (body.action === 'update') {
        const item = pasteDockSvc.update(body.filePath, body.text)
        sendJson(res, 200, { ok: true, item })
        return
      }
      if (body.action === 'delete') {
        const result = pasteDockSvc.remove(body.filePath)
        sendJson(res, 200, { ok: true, ...result })
        return
      }
      sendJson(res, 400, { ok: false, error: 'unknown action' })
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      let status = 500
      if (msg === 'payload too large') {
        status = 413
      } else if (msg === 'paste file not found' || error?.code === 'ENOENT') {
        status = 404
      } else if (
        msg === 'invalid json' ||
        msg === 'invalid paste file path' ||
        msg === 'paste text is empty' ||
        msg === 'invalid text'
      ) {
        status = 400
      }
      sendJson(res, status, { ok: false, error: msg })
    }
  }, 'required')

  post('/plugins/tweakeroo/archive-delete', async (body, signal) => {
    const prefs = JSON.parse(getSettings().clientPrefs?.['dsh-tweakeroo:settings'] || '{}')
    if (prefs?.archiveDelete !== true) return { ok: false, error: 'disabled' }
    const result = await deleteArchivedSession(body, archiveAccess(), signal)
    return { ok: !result.error, ...result }
  }, { local: true, maxBytes: 1024 })

  post('/plugins/tweakeroo/notification-activate', async body => {
    if (Object.keys(body).length) throw new Error('Unexpected activation parameters')
    return { requested: await activateDesktop() }
  }, { local: true, maxBytes: 32 })

  post('/plugins/tweakeroo/taskbar-flash', async ({ event }) => {
    if (!['turnComplete', 'approval', 'question'].includes(event)) throw new Error('Invalid event')
    const prefs = JSON.parse(getSettings().clientPrefs?.['dsh-tweakeroo:notify-sound'] || '{}')
    if (prefs?.[`${event}Flash`] !== true) return { flashed: false }
    return { flashed: await flashTaskbar() }
  }, { local: true, maxBytes: 128 })

  const badgeSvc = taskbarBadgeSvc ?? createTaskbarBadgeService({ supported: false })
  post(TASKBAR_BADGE_ROUTE, async (body) => {
    const action = typeof body.action === 'string' ? body.action : 'set'
    if (action === 'demo') {
      return badgeSvc.runDemo()
    }
    if (action === 'clear') {
      return badgeSvc.setCount(0, { cancelDemo: true })
    }
    if (action === 'set') {
      const rawCount = body.count
      if (!Number.isInteger(rawCount) || rawCount < 0 || rawCount > 999) {
        throw new Error('Invalid badge count')
      }
      if (rawCount === 0) {
        return badgeSvc.setCount(0, { cancelDemo: body.cancelDemo === true })
      }
      return badgeSvc.setCount(rawCount)
    }
    throw new Error('Invalid badge action')
  }, { local: true, maxBytes: 256 })

  // 6. Custom notification sounds (~/.dsh/tweakeroo/sounds/)
  add(SOUNDS_ROUTE, async (req, res, method) => {
    if (!soundSvc) {
      sendJson(res, 503, { ok: false, error: 'sound service unavailable' })
      return
    }
    if (method === 'GET') {
      const rawUrl = String(req?.url || '')
      const qIdx = rawUrl.indexOf('?')
      const params = qIdx >= 0 ? new URLSearchParams(rawUrl.slice(qIdx + 1)) : null
      const file = params ? params.get('file') : null
      if (file) {
        const data = soundSvc.read(file)
        res.writeHead(200, {
          'Content-Type': data.mimeType,
          'Content-Length': String(data.buffer.length),
          'Cache-Control': 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        })
        res.end(data.buffer)
        return
      }
      sendJson(res, 200, { ok: true, soundsDir: soundSvc.soundsDir, items: soundSvc.list() })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkLocal(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req, 8 * 1024 * 1024)
      if (body.action === 'upload') {
        const item = soundSvc.save({
          name: body.name,
          dataBase64: body.dataBase64,
          mimeType: body.mimeType,
        })
        sendJson(res, 200, { ok: true, item, items: soundSvc.list() })
        return
      }
      if (body.action === 'delete') {
        const result = soundSvc.remove(body.filename)
        sendJson(res, 200, { ok: true, ...result, items: soundSvc.list() })
        return
      }
      sendJson(res, 400, { ok: false, error: 'unknown action' })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 7. LAN Access reverse proxy & password gate (local-only control plane)
  add(LAN_ACCESS_ROUTE, async (req, res, method) => {
    if (!checkLocal(req, res)) return
    if (!lanAccessSvc) {
      sendJson(res, 503, { ok: false, error: 'lan-access service unavailable' })
      return
    }
    if (method === 'GET') {
      sendJson(res, 200, { ok: true, status: lanAccessSvc.getStatus() })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req)
      if (body.action === 'toggle') {
        const status = await lanAccessSvc.setEnabled(body.enabled === true)
        sendJson(res, 200, { ok: true, status })
        return
      }
      if (body.action === 'set-port') {
        const status = await lanAccessSvc.setPort(body.port)
        sendJson(res, 200, { ok: true, status })
        return
      }
      if (body.action === 'set-password') {
        try {
          const status = lanAccessSvc.setPassword(body.password)
          sendJson(res, 200, { ok: true, status })
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'invalid password' })
        }
        return
      }
      if (body.action === 'randomize-password') {
        const status = lanAccessSvc.randomizePassword()
        sendJson(res, 200, { ok: true, status })
        return
      }
      if (body.action === 'clear-password') {
        const status = lanAccessSvc.setPassword('')
        sendJson(res, 200, { ok: true, status })
        return
      }
      if (body.action === 'select-ip') {
        const status = lanAccessSvc.setSelectedIp(body.ip)
        sendJson(res, 200, { ok: true, status })
        return
      }
      sendJson(res, 400, { ok: false, error: 'unknown action' })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 8. Prompt Polish (clean-room draft refinement via DSH LLM runtime)
  add(PROMPT_POLISH_ROUTE, async (req, res, method) => {
    if (!promptPolishSvc) {
      sendJson(res, 503, { ok: false, error: 'prompt-polish service unavailable' })
      return
    }
    if (method === 'GET') {
      const catalog = await promptPolishSvc.listModels()
      sendJson(res, 200, { ok: true, ...catalog })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req, 128 * 1024)
      const result = await promptPolishSvc.polish(body)
      sendJson(res, 200, { ok: true, ...result })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  // 9. About DSH (version info, GitHub releases changelog & update check)
  add(ABOUT_DSH_ROUTE, async (req, res, method) => {
    if (!aboutDshSvc) {
      sendJson(res, 503, { ok: false, error: 'about-dsh service unavailable' })
      return
    }
    if (method === 'GET') {
      const url = new URL(req.url || ABOUT_DSH_ROUTE, 'http://127.0.0.1')
      const forceRefresh = url.searchParams.get('refresh') === '1'
      const data = await aboutDshSvc.getAboutInfo({ forceRefresh })
      sendJson(res, 200, { ok: true, ...data })
      return
    }
    if (method === 'POST') {
      if (!checkJson(req, res) || !checkOrigin(req, res)) return
      const body = await readJsonBody(req)
      if (body.action === 'check' || body.action === 'refresh') {
        const data = await aboutDshSvc.getAboutInfo({ forceRefresh: true, includeNpm: body.action === 'check' })
        sendJson(res, 200, { ok: true, ...data })
        return
      }
      sendJson(res, 400, { ok: false, error: 'unknown action' })
      return
    }
    sendJson(res, 405, { ok: false, error: 'method not allowed' })
  }, 'required')

  return () => {
    for (const dispose of disposers) {
      try { dispose() } catch { /* ignore */ }
    }
  }
}
