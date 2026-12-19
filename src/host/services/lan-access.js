// Clean-room LAN Access reverse proxy & password gate for dsh-tweakeroo.
// - Default OFF: binds zero sockets until explicitly enabled.
// - LAN-only (no public tunnel): listens on 0.0.0.0 with automatic port fallback
//   (default 3081, falling back across 3082..3090, or preferredPort..preferredPort+9).
// - Optional page password using salted scrypt hash + HMAC-signed HttpOnly session cookie.
// - Proxies HTTP, SSE, and WebSocket upgrades to the local DSH server.

import { createHmac, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { homedir, networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import { renderQrSvg } from '../core/qr-svg.js'

export const DEFAULT_LAN_PORT = 3081
export const LAN_FALLBACK_SPAN = 10 // 3081..3090
export const MIN_LAN_PASSWORD_LENGTH = 4
const AUTH_COOKIE_NAME = 'dsh_tweakeroo_lan_auth'
const AUTH_POST_PATH = '/__tweakeroo_lan_auth'

export function generateRandom6DigitPassword() {
  return String(randomInt(100000, 1000000))
}

export function normalizeLanPort(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULT_LAN_PORT
  const port = Math.round(n)
  if (port < 1024 || port > 65535) return DEFAULT_LAN_PORT
  return port
}

export function buildCandidatePorts(preferredPort) {
  const start = normalizeLanPort(preferredPort)
  const list = []
  for (let i = 0; i < LAN_FALLBACK_SPAN; i++) {
    const p = start + i
    if (p <= 65535) list.push(p)
  }
  return list
}

function hashPassword(password, saltHex) {
  const salt = saltHex || randomBytes(16).toString('hex')
  const derived = scryptSync(String(password), salt, 32).toString('hex')
  return { salt, hash: derived }
}

function verifyPasswordAsync(password, saltHex, hashHex) {
  if (!saltHex || !hashHex || typeof password !== 'string') return Promise.resolve(false)
  return new Promise((resolvePromise) => {
    scrypt(password, saltHex, 32, (err, actual) => {
      if (err) {
        resolvePromise(false)
        return
      }
      try {
        const expected = Buffer.from(hashHex, 'hex')
        resolvePromise(actual.length === expected.length && timingSafeEqual(actual, expected))
      } catch {
        resolvePromise(false)
      }
    })
  })
}

function normalizeHost(host, protocol) {
  const lower = String(host || '').toLowerCase()
  if (protocol === 'http:' && lower.endsWith(':80')) return lower.slice(0, -3)
  if (protocol === 'https:' && lower.endsWith(':443')) return lower.slice(0, -4)
  return lower
}

function isOriginMatchingHost(headers) {
  const origin = headers?.origin
  if (!origin || typeof origin !== 'string') return true
  try {
    if (typeof headers.host !== 'string') return false
    const parsed = new URL(origin)
    return parsed.host === normalizeHost(headers.host, parsed.protocol)
  } catch {
    return false
  }
}

function signAuthToken(secret) {
  const payload = 'lan-ok-v1'
  const sig = createHmac('sha256', secret).update(payload).digest('hex')
  return `${payload}.${sig}`
}

function parseCookies(cookieHeader) {
  const map = Object.create(null)
  if (typeof cookieHeader !== 'string' || cookieHeader === '') return map
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) map[k] = v
  }
  return map
}

function isCookieValid(cookieHeader, secret) {
  if (!secret) return false
  const cookies = parseCookies(cookieHeader)
  const token = cookies[AUTH_COOKIE_NAME]
  if (typeof token !== 'string' || token === '') return false
  const expected = signAuthToken(secret)
  const a = Buffer.from(token, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function scoreInterface(name, addr) {
  let score = 0
  if (addr.startsWith('192.168.')) score += 100
  else if (addr.startsWith('10.')) score += 80
  else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr)) score += 60
  else score += 20

  const lower = String(name || '').toLowerCase()
  if (/wi-?fi|wlan|en0|eth|ethernet|以太网|无线/.test(lower)) score += 25
  if (/vethernet|wsl|docker|virtual|vmware|vbox|hyper-v|loopback|tailscale|zerotier|utun|tun|tap|clash|mihomo|sing-box|meta/.test(lower)) {
    score -= 90
  }
  return score
}

export function listLanIpv4Addresses(ifacesOverride) {
  const ifaces = ifacesOverride ?? networkInterfaces()
  const found = []
  const seen = new Set()
  for (const [name, entries] of Object.entries(ifaces || {})) {
    if (!Array.isArray(entries)) continue
    for (const info of entries) {
      if (!info || info.internal) continue
      const family = typeof info.family === 'string' ? info.family : String(info.family)
      if (family !== 'IPv4' && family !== '4') continue
      const addr = info.address
      if (!addr || addr.startsWith('127.') || addr.startsWith('169.254.')) continue
      if (seen.has(addr)) continue
      seen.add(addr)
      found.push({ name, address: addr, score: scoreInterface(name, addr) })
    }
  }
  found.sort((a, b) => b.score - a.score)
  return found.map(({ name, address }) => ({ name, address }))
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderLoginHtml({ errorText = '', nextPath = '/' } = {}) {
  const safeNext = typeof nextPath === 'string' && nextPath.startsWith('/') && !nextPath.startsWith('//')
    ? nextPath
    : '/'
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>DeepSeek Harness · LAN Access</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f5f6f8; color: #111827;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #111318; color: #f3f4f6; }
      .card { background: #1a1d24 !important; border-color: rgba(255,255,255,0.1) !important; }
      input { background: #111318 !important; border-color: rgba(255,255,255,0.16) !important; color: #f3f4f6 !important; }
    }
    .card {
      width: 100%; max-width: 360px; padding: 26px 22px; border-radius: 16px;
      background: #ffffff; border: 1px solid rgba(0,0,0,0.08);
      box-shadow: 0 12px 32px rgba(0,0,0,0.08);
    }
    h1 { margin: 0 0 6px; font-size: 18px; font-weight: 600; }
    p { margin: 0 0 18px; font-size: 13px; opacity: 0.72; line-height: 1.5; }
    input[type="password"] {
      width: 100%; padding: 11px 13px; border-radius: 10px; font-size: 15px;
      border: 1px solid rgba(0,0,0,0.16); outline: none; margin-bottom: 12px;
    }
    input[type="password"]:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,0.18); }
    button {
      width: 100%; padding: 11px 14px; border: none; border-radius: 10px;
      background: #2563eb; color: #fff; font-size: 15px; font-weight: 500; cursor: pointer;
    }
    button:active { opacity: 0.9; }
    .err { margin: 0 0 12px; font-size: 13px; color: #dc2626; }
  </style>
</head>
<body>
  <form class="card" method="POST" action="${AUTH_POST_PATH}">
    <h1>局域网访问验证</h1>
    <p>请输入页面访问密码以继续打开 DeepSeek Harness。</p>
    ${errorText ? `<div class="err">${escapeHtml(errorText)}</div>` : ''}
    <input type="hidden" name="next" value="${escapeHtml(safeNext)}" />
    <input type="password" name="password" minlength="${MIN_LAN_PASSWORD_LENGTH}" placeholder="输入访问密码（至少 ${MIN_LAN_PASSWORD_LENGTH} 位）/ Password" autocomplete="current-password" autofocus required />
    <button type="submit">进入 / Unlock</button>
  </form>
</body>
</html>`
}

function readFormBody(req, maxBytes = 8192, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    const finish = (err, val) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (err) reject(err)
      else resolve(val)
    }
    const timer = setTimeout(() => finish(new Error('body timeout')), timeoutMs)
    req.on('data', (chunk) => {
      if (done) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buf.length
      if (total > maxBytes) {
        finish(new Error('body too large'))
        return
      }
      chunks.push(buf)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      const params = new URLSearchParams(raw)
      finish(null, {
        password: params.get('password') || '',
        next: params.get('next') || '/',
      })
    })
    req.on('error', (err) => finish(err))
    req.on('close', () => finish(new Error('connection closed')))
  })
}

function rewriteHeadersForLocalTarget(rawHeaders, targetHost) {
  const out = {}
  for (const [k, v] of Object.entries(rawHeaders || {})) {
    if (v === undefined) continue
    const lower = k.toLowerCase()
    if (lower === 'host') {
      out[k] = targetHost
    } else if (lower === 'origin' && typeof v === 'string') {
      out[k] = `http://${targetHost}`
    } else if (lower === 'referer' && typeof v === 'string') {
      try {
        const u = new URL(v)
        out[k] = `http://${targetHost}${u.pathname}${u.search}`
      } catch {
        out[k] = `http://${targetHost}/`
      }
    } else {
      out[k] = v
    }
  }
  out.host = targetHost
  // Preserve the access boundary even though the proxy connects to loopback.
  out['x-tweakeroo-lan'] = '1'
  return out
}

export function createLanAccessService({
  dshHome,
  getTargetPort,
  getLaunchToken,
  hostBind = '0.0.0.0',
  ifacesOverride,
} = {}) {
  const rootHome = typeof dshHome === 'string' && dshHome.trim() !== ''
    ? dshHome.trim()
    : join(homedir(), '.dsh')
  const configPath = join(rootHome, 'tweakeroo', 'lan-access.json')

  function createDefaultPasswordFields() {
    const plain = generateRandom6DigitPassword()
    const { salt, hash } = hashPassword(plain)
    return {
      passwordSalt: salt,
      passwordHash: hash,
      displayPassword: plain,
      passwordInitialized: true,
    }
  }

  function loadConfig() {
    const fallback = {
      enabled: false,
      preferredPort: DEFAULT_LAN_PORT,
      passwordSalt: '',
      passwordHash: '',
      displayPassword: '',
      passwordInitialized: false,
      sessionSecret: randomBytes(32).toString('hex'),
      selectedIp: '',
    }
    try {
      if (!existsSync(configPath)) return fallback
      const raw = JSON.parse(readFileSync(configPath, 'utf8'))
      if (!raw || typeof raw !== 'object') return fallback
      const hasStoredHash = typeof raw.passwordSalt === 'string' && raw.passwordSalt !== ''
        && typeof raw.passwordHash === 'string' && raw.passwordHash !== ''
      const passwordInitialized = raw.passwordInitialized === true || hasStoredHash
      return {
        enabled: raw.enabled === true,
        preferredPort: normalizeLanPort(raw.preferredPort),
        passwordSalt: typeof raw.passwordSalt === 'string' ? raw.passwordSalt : '',
        passwordHash: typeof raw.passwordHash === 'string' ? raw.passwordHash : '',
        displayPassword: typeof raw.displayPassword === 'string' ? raw.displayPassword : '',
        passwordInitialized,
        sessionSecret: typeof raw.sessionSecret === 'string' && raw.sessionSecret.length >= 32
          ? raw.sessionSecret
          : fallback.sessionSecret,
        selectedIp: typeof raw.selectedIp === 'string' ? raw.selectedIp.trim() : '',
      }
    } catch {
      return fallback
    }
  }

  function ensurePasswordInitialized() {
    if (cfg.passwordInitialized) return
    cfg = {
      ...cfg,
      ...createDefaultPasswordFields(),
    }
    try { saveConfig(cfg) } catch { /* ignore */ }
  }

  function saveConfig(next) {
    mkdirSync(dirname(configPath), { recursive: true })
    writeFileSync(configPath, JSON.stringify(next, null, 2), 'utf8')
  }

  let cfg = loadConfig()
  let server = null
  let boundPort = null
  let lastError = ''
  let observedTargetPort = null
  let disposed = false
  const openSockets = new Set()

  function noteTargetPort(port) {
    const n = Number(port)
    if (Number.isInteger(n) && n > 0 && n <= 65535) {
      observedTargetPort = n
    }
  }

  function resolveTargetPort() {
    if (typeof getTargetPort === 'function') {
      try {
        const p = Number(getTargetPort())
        if (Number.isInteger(p) && p > 0 && p <= 65535) return p
      } catch { /* ignore */ }
    }
    return observedTargetPort
  }

  function hasPassword() {
    return Boolean(cfg.passwordSalt && cfg.passwordHash)
  }

  function resolveLaunchToken() {
    if (typeof getLaunchToken !== 'function') return ''
    try {
      const token = getLaunchToken()
      return typeof token === 'string' ? token.trim() : ''
    } catch {
      return ''
    }
  }

  function hasDshBrowserAuthCookie(cookieHeader) {
    if (typeof cookieHeader !== 'string' || cookieHeader === '') return false
    return /(?:^|;\s*)dsh-auth-[^=]+=[^;\s]+/.test(cookieHeader)
  }

  const authAttempts = new Map()
  let activeAuthChecks = 0

  function allowAuthAttempt(ip) {
    const key = ip || 'unknown'
    const now = Date.now()
    const cutoff = now - 60000
    const recent = (authAttempts.get(key) || []).filter((t) => t > cutoff)
    if (recent.length >= 12 || activeAuthChecks >= 4) {
      authAttempts.set(key, recent)
      return false
    }
    recent.push(now)
    authAttempts.set(key, recent)
    if (authAttempts.size > 256) {
      for (const [k, times] of authAttempts) {
        if (!times.some((t) => t > cutoff)) authAttempts.delete(k)
      }
    }
    return true
  }

  function handleHttpRequest(req, res) {
    const reqUrl = req.url || '/'
    const parsedPath = reqUrl.split('?')[0]

    // Auth form submission
    if (parsedPath === AUTH_POST_PATH && String(req.method || '').toUpperCase() === 'POST') {
      if (!isOriginMatchingHost(req.headers)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Forbidden')
        return
      }
      if (!allowAuthAttempt(req.socket?.remoteAddress)) {
        res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' })
        res.end('Too Many Requests')
        return
      }
      readFormBody(req)
        .then(async ({ password, next }) => {
          const safeNext = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
            ? next
            : '/'
          let ok = !hasPassword()
          if (!ok) {
            if (activeAuthChecks >= 4) {
              res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '5' })
              res.end('Too Many Requests')
              return
            }
            activeAuthChecks += 1
            try {
              ok = await verifyPasswordAsync(password, cfg.passwordSalt, cfg.passwordHash)
            } finally {
              activeAuthChecks = Math.max(0, activeAuthChecks - 1)
            }
          }
          if (ok) {
            const token = signAuthToken(cfg.sessionSecret)
            res.writeHead(303, {
              'Set-Cookie': `${AUTH_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
              Location: safeNext,
              'Cache-Control': 'no-store',
            })
            res.end()
            return
          }
          const html = renderLoginHtml({ errorText: '密码错误，请重试 / Incorrect password', nextPath: safeNext })
          res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end(html)
        })
        .catch(() => {
          if (!res.headersSent) {
            res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
          }
          res.end('Bad Request')
        })
      return
    }

    // Password gate check
    if (hasPassword() && !isCookieValid(req.headers.cookie, cfg.sessionSecret)) {
      const method = String(req.method || 'GET').toUpperCase()
      if (method === 'GET' || method === 'HEAD') {
        const accept = String(req.headers.accept || '')
        if (accept.includes('application/json') && !accept.includes('text/html')) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify({ ok: false, error: 'authentication required' }))
          return
        }
        const html = renderLoginHtml({ nextPath: reqUrl })
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(method === 'HEAD' ? '' : html)
        return
      }
      res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ ok: false, error: 'authentication required' }))
      return
    }

    const targetPort = resolveTargetPort()
    if (!targetPort) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('DSH local web server port not ready')
      return
    }

    if (!isOriginMatchingHost(req.headers)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Origin mismatch')
      return
    }

    const targetHost = `127.0.0.1:${targetPort}`
    const headers = rewriteHeadersForLocalTarget(req.headers, targetHost)
    const method = String(req.method || 'GET').toUpperCase()

    // Once LAN access (and optional page password) is satisfied, automatically exchange
    // DSH's official launch token on initial page navigation so the phone enters DSH
    // directly without an extra device-pairing / token prompt.
    const launchToken = resolveLaunchToken()
    const isRootNav = method === 'GET' && parsedPath === '/' && !reqUrl.includes('token=')
    const needsDshSession = isRootNav && launchToken !== '' && !hasDshBrowserAuthCookie(req.headers.cookie)
    const upstreamPath = needsDshSession
      ? `/?token=${encodeURIComponent(launchToken)}`
      : reqUrl

    const forwardUpstream = (pathToSend, allowTokenRetry) => {
      const upstream = http.request(
        {
          hostname: '127.0.0.1',
          port: targetPort,
          method: req.method,
          path: pathToSend,
          headers,
        },
        (upRes) => {
          // If an old/stale dsh-auth cookie caused 401 on root navigation, exchange a fresh cookie once.
          if (allowTokenRetry && upRes.statusCode === 401 && launchToken !== '' && isRootNav) {
            upRes.resume()
            forwardUpstream(`/?token=${encodeURIComponent(launchToken)}`, false)
            return
          }
          res.writeHead(upRes.statusCode || 502, upRes.headers)
          upRes.pipe(res)
        },
      )
      upstream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
        }
        res.end('Bad Gateway')
      })
      req.on('aborted', () => upstream.destroy())
      if (pathToSend !== reqUrl && method === 'GET') {
        upstream.end()
      } else {
        req.pipe(upstream)
      }
    }

    forwardUpstream(upstreamPath, !needsDshSession)
  }

  function handleUpgrade(req, socket, head) {
    if (!isOriginMatchingHost(req.headers)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    if (hasPassword() && !isCookieValid(req.headers.cookie, cfg.sessionSecret)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    const targetPort = resolveTargetPort()
    if (!targetPort) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    const targetHost = `127.0.0.1:${targetPort}`
    const upstream = net.connect(targetPort, '127.0.0.1', () => {
      const headers = rewriteHeadersForLocalTarget(req.headers, targetHost)
      const lines = [`${req.method || 'GET'} ${req.url || '/'} HTTP/1.1`]
      for (const [k, v] of Object.entries(headers)) {
        if (Array.isArray(v)) {
          for (const item of v) lines.push(`${k}: ${item}`)
        } else if (v !== undefined) {
          lines.push(`${k}: ${v}`)
        }
      }
      lines.push('', '')
      upstream.write(lines.join('\r\n'))
      if (head && head.length > 0) upstream.write(head)
      upstream.pipe(socket)
      socket.pipe(upstream)
    })
    const cleanup = () => {
      if (!upstream.destroyed) upstream.destroy()
      if (!socket.destroyed) socket.destroy()
    }
    upstream.on('error', cleanup)
    socket.on('error', cleanup)
    upstream.on('close', () => { if (!socket.destroyed) socket.end() })
    socket.on('close', () => { if (!upstream.destroyed) upstream.end() })
  }

  function listenOnPort(srv, port) {
    return new Promise((resolve, reject) => {
      const onError = (err) => {
        srv.removeListener('listening', onListening)
        reject(err)
      }
      const onListening = () => {
        srv.removeListener('error', onError)
        const addr = srv.address()
        resolve(typeof addr === 'object' && addr ? addr.port : port)
      }
      srv.once('error', onError)
      srv.once('listening', onListening)
      srv.listen(port, hostBind)
    })
  }

  async function stopServer() {
    if (!server) {
      boundPort = null
      return
    }
    const srv = server
    server = null
    boundPort = null
    for (const sock of openSockets) {
      try { sock.destroy() } catch { /* ignore */ }
    }
    openSockets.clear()
    await new Promise((resolve) => {
      try {
        srv.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }

  async function startServer() {
    if (disposed) return null
    await stopServer()
    if (disposed) return null
    lastError = ''
    const candidates = buildCandidatePorts(cfg.preferredPort)
    for (const port of candidates) {
      if (disposed) return null
      const srv = http.createServer(handleHttpRequest)
      srv.on('upgrade', handleUpgrade)
      srv.on('connection', (sock) => {
        openSockets.add(sock)
        sock.on('close', () => openSockets.delete(sock))
      })
      try {
        const actual = await listenOnPort(srv, port)
        if (disposed) {
          try { srv.close() } catch { /* ignore */ }
          return null
        }
        server = srv
        boundPort = actual
        return actual
      } catch (err) {
        try { srv.close() } catch { /* ignore */ }
        if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          continue
        }
        lastError = err instanceof Error ? err.message : String(err)
        throw err
      }
    }
    const rangeEnd = candidates[candidates.length - 1]
    lastError = `Ports ${candidates[0]}–${rangeEnd} are all in use`
    throw new Error(lastError)
  }

  function getStatus() {
    ensurePasswordInitialized()
    const ips = listLanIpv4Addresses(ifacesOverride)
    const primaryIp = (cfg.selectedIp && ips.some((i) => i.address === cfg.selectedIp))
      ? cfg.selectedIp
      : (ips[0]?.address || '127.0.0.1')
    const running = Boolean(server && boundPort)
    const url = running ? `http://${primaryIp}:${boundPort}` : ''
    let qrSvg = ''
    if (url) {
      try { qrSvg = renderQrSvg(url) } catch { qrSvg = '' }
    }
    return {
      enabled: cfg.enabled === true,
      running,
      preferredPort: cfg.preferredPort,
      boundPort,
      fallbackRange: `${cfg.preferredPort}–${Math.min(65535, cfg.preferredPort + LAN_FALLBACK_SPAN - 1)}`,
      hasPassword: hasPassword(),
      displayPassword: hasPassword() ? (cfg.displayPassword || '') : '',
      minPasswordLength: MIN_LAN_PASSWORD_LENGTH,
      ips,
      primaryIp,
      url,
      qrSvg,
      error: lastError,
    }
  }

  async function syncFromConfig() {
    if (cfg.enabled) {
      ensurePasswordInitialized()
      try {
        await startServer()
      } catch {
        // Error recorded in lastError; keep service alive.
      }
      return getStatus()
    }
    await stopServer()
    return { enabled: false, running: false }
  }

  async function setEnabled(enabled) {
    if (enabled === true) {
      ensurePasswordInitialized()
    }
    cfg = { ...cfg, enabled: enabled === true }
    saveConfig(cfg)
    if (cfg.enabled) {
      await startServer()
    } else {
      lastError = ''
      await stopServer()
    }
    return getStatus()
  }

  async function setPort(port) {
    const nextPort = normalizeLanPort(port)
    const changed = nextPort !== cfg.preferredPort
    cfg = { ...cfg, preferredPort: nextPort }
    saveConfig(cfg)
    if (cfg.enabled && (changed || !server)) {
      await startServer()
    }
    return getStatus()
  }

  function setPassword(password) {
    const trimmed = typeof password === 'string' ? password.trim() : ''
    if (trimmed === '') {
      cfg = {
        ...cfg,
        passwordSalt: '',
        passwordHash: '',
        displayPassword: '',
        passwordInitialized: true,
        sessionSecret: randomBytes(32).toString('hex'),
      }
    } else {
      if (trimmed.length < MIN_LAN_PASSWORD_LENGTH) {
        throw new Error(`Password must be at least ${MIN_LAN_PASSWORD_LENGTH} characters`)
      }
      const { salt, hash } = hashPassword(trimmed)
      cfg = {
        ...cfg,
        passwordSalt: salt,
        passwordHash: hash,
        displayPassword: trimmed,
        passwordInitialized: true,
        sessionSecret: randomBytes(32).toString('hex'),
      }
    }
    saveConfig(cfg)
    return getStatus()
  }

  function randomizePassword() {
    cfg = {
      ...cfg,
      ...createDefaultPasswordFields(),
      sessionSecret: randomBytes(32).toString('hex'),
    }
    saveConfig(cfg)
    return getStatus()
  }

  function setSelectedIp(ip) {
    cfg = { ...cfg, selectedIp: typeof ip === 'string' ? ip.trim() : '' }
    saveConfig(cfg)
    return getStatus()
  }

  return {
    configPath,
    noteTargetPort,
    getStatus,
    syncFromConfig,
    setEnabled,
    setPort,
    setPassword,
    randomizePassword,
    setSelectedIp,
    dispose: () => {
      disposed = true
      void stopServer()
    },
  }
}
