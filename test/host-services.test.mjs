import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ABOUT_DSH_ROUTE,
  ARCHIVE_CLEANER_ROUTE,
  CONTEXT_ROUTE,
  PASTE_DOCK_ROUTE,
  PROMPT_POLISH_ROUTE,
  SETTINGS_ROUTE,
  TEMP_WORKSPACE_ROUTE,
  apply as applyHost,
  compareSemver,
  createAboutDshService,
  createPromptPolishService,
  formatCompactDateLine,
  stripTimeContextFromDecision,
} from '../lib/index.js'
import { applyAssemblyRules, COMPACT_DATE_CONTEXT_NAME } from '../src/host/services/context-injector.js'
import { stripOuterCodeFence, buildPolishSystemPrompt } from '../src/host/services/prompt-polish.js'
import { createArchiveCleanerService } from '../src/host/services/archive-cleaner.js'
import { createSoundService } from '../src/host/services/sound.js'
import { createLanAccessService, buildCandidatePorts } from '../src/host/services/lan-access.js'
import { renderQrSvg } from '../src/host/core/qr-svg.js'
import { createMemoryStorage, loadClientModule } from './helpers.mjs'

const {
  parseNotifySoundSettings,
  createNotifySoundStore,
  classifyPendingInteraction,
  installNotifySoundEngine,
  hasAnyNotifyOrSoundEnabled,
} = loadClientModule()

test('host stripTimeContextFromDecision strips only time-context messages', () => {
  const decision = {
    kind: 'proceed',
    messages: [
      { role: 'user', content: [{ type: 'text', text: 'hello' }], source: { kind: 'user' } },
      { role: 'user', content: [{ type: 'text', text: '<system-reminder>time</system-reminder>' }], source: { kind: 'time-context' } },
      { role: 'user', content: [{ type: 'text', text: 'cwd' }], source: { kind: 'runtime-context' } },
    ],
  }
  const stripped = stripTimeContextFromDecision(decision)
  assert.equal(stripped.messages.length, 2)
  assert.deepEqual(stripped.messages.map(m => m.source.kind), ['user', 'runtime-context'])
})

test('host apply toggles time-context stripping live via HTTP route and persists to disk', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-test-'))
  const settingsPath = join(tempDir, 'tweakeroo.json')
  try {
    let preStepHandler = null
    let preStepOpts = null
    const routes = new Map()

    const ctx = {
      on(event, handler, opts) {
        if (event === 'agent/pre-step') {
          preStepHandler = handler
          preStepOpts = opts
        }
      },
      inject(deps, cb) {
        if (deps.includes('webServer')) {
          cb({
            get(key) {
              if (key !== 'webServer') return undefined
              return {
                register(route) {
                  routes.set(route.path, route)
                  return () => {}
                },
              }
            },
          })
        }
      },
    }

    applyHost(ctx, { dshHome: tempDir, settingsPath })
    assert.ok(preStepHandler, 'must register agent/pre-step handler')
    assert.equal(preStepOpts?.prepend, true)
    const registeredRoute = routes.get(SETTINGS_ROUTE)
    assert.equal(registeredRoute?.path, SETTINGS_ROUTE)

    const sampleDecision = {
      kind: 'proceed',
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } },
        { role: 'user', content: [{ type: 'text', text: 'clock' }], source: { kind: 'time-context' } },
      ],
    }

    // Default OFF: passes through untouched.
    const beforeToggle = await preStepHandler({}, async () => sampleDecision)
    assert.equal(beforeToggle.messages.length, 2)

    // POST removeTimeContext: true
    const req = new EventEmitter()
    req.method = 'POST'
    req.socket = { remoteAddress: '127.0.0.1' }
    req.headers = { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' }
    let statusCode = 0
    let responseBody = ''
    const res = {
      writeHead(code) { statusCode = code },
      end(data) { responseBody = data },
    }
    const handlerPromise = registeredRoute.handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify({ removeTimeContext: true })))
    req.emit('end')
    await handlerPromise

    assert.equal(statusCode, 200)
    assert.equal(JSON.parse(responseBody).settings.removeTimeContext, true)
    assert.equal(JSON.parse(readFileSync(settingsPath, 'utf8')).removeTimeContext, true)

    // Now ON: strips time-context immediately.
    const afterToggle = await preStepHandler({}, async () => sampleDecision)
    assert.equal(afterToggle.messages.length, 1)
    assert.equal(afterToggle.messages[0].source.kind, 'user')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
})

test('host applyAssemblyRules filters disabled sections/contexts/tools and injects custom rules', () => {
  const assembly = {
    sections: [
      { name: 'base:intro', order: 10, text: 'intro text' },
      { name: 'base:extra', order: 20, text: 'extra text' },
    ],
    contexts: [
      { name: 'working-directory:current', text: 'cwd' },
      { name: 'harness:source', text: 'source' },
    ],
    tools: [
      { name: 'read_file' },
      { name: 'weather' },
    ],
  }
  let captured = null
  const result = applyAssemblyRules(
    assembly,
    {
      disabledSections: ['base:extra'],
      disabledContexts: ['harness:source'],
      disabledTools: ['weather'],
      customRules: [
        { id: 'r1', name: '中文回复', target: 'runtime-context', enabled: true, text: '请使用中文回复。' },
        { id: 'r2', name: '系统规范', target: 'system', enabled: true, text: '保持简洁。' },
        { id: 'r3', name: '未启用', target: 'system', enabled: false, text: 'ignored' },
      ],
    },
    (snap) => { captured = snap },
  )

  assert.equal(captured.sections.length, 2)
  assert.equal(captured.contexts.length, 2)
  assert.deepEqual(result.sections.map(s => s.name), ['base:intro', 'tweakeroo:custom:r2'])
  assert.deepEqual(result.contexts.map(c => c.name), ['working-directory:current', 'tweakeroo:custom:r1'])
  assert.deepEqual(result.tools.map(t => t.name), ['read_file'])
})

test('archive cleaner respects grace period, dryRun, and never touches non-archived sessions', () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-arch-'))
  try {
    const storagesDir = join(tempHome, 'storages')
    const sessionsGroupDir = join(tempHome, 'sessions', '--F-proj--')
    mkdirSync(storagesDir, { recursive: true })
    mkdirSync(sessionsGroupDir, { recursive: true })

    writeFileSync(join(storagesDir, 'workspace.json'), JSON.stringify({
      unit: { name: 'workspace', version: 2 },
      global: { archivedSessionIds: ['session-arch-1'] },
      workspaces: { w1: { sessionIds: ['session-arch-1', 'session-active-1'] } },
    }))
    const archFile = join(sessionsGroupDir, 'session-arch-1.jsonl')
    const activeFile = join(sessionsGroupDir, 'session-active-1.jsonl')
    writeFileSync(archFile, '{"hello":"archived"}\n')
    writeFileSync(activeFile, '{"hello":"active"}\n')

    let fakeNow = 1_700_000_000_000
    let settings = { autoArchiveCleaner: { enabled: false, dryRun: true, graceHours: 24, intervalMinutes: 10 } }
    const cleaner = createArchiveCleanerService(() => settings, { dshHome: tempHome, now: () => fakeNow })

    // First scan records seenAt = fakeNow; inside 24h grace period -> 0 eligible.
    const r1 = cleaner.run({ dryRunOverride: true })
    assert.equal(r1.totalArchived, 1)
    assert.equal(r1.inGraceCount, 1)
    assert.equal(r1.eligibleCount, 0)
    assert.ok(existsSync(archFile))

    // Advance 25 hours: eligible, but dryRun leaves file untouched.
    fakeNow += 25 * 3600 * 1000
    const r2 = cleaner.run({ dryRunOverride: true })
    assert.equal(r2.eligibleCount, 1)
    assert.equal(r2.deletedCount, 0)
    assert.ok(existsSync(archFile))

    // Force actual clean: deletes archived session, keeps active session, prunes workspace.json.
    const r3 = cleaner.run({ force: true })
    assert.equal(r3.deletedCount, 1)
    assert.equal(existsSync(archFile), false)
    assert.equal(existsSync(activeFile), true)
    const updatedWs = JSON.parse(readFileSync(join(storagesDir, 'workspace.json'), 'utf8'))
    assert.deepEqual(updatedWs.global.archivedSessionIds, [])
    assert.deepEqual(updatedWs.workspaces.w1.sessionIds, ['session-active-1'])
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('host time-context stripper re-prepends via internal/listener so it stays outermost after dsh-time-context', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-timectx-'))
  try {
    const preStepListeners = []
    const internalListeners = []
    const fakeCtx = {
      on(event, fn, opts) {
        if (event === 'internal/listener') {
          internalListeners.push(fn)
          return () => {}
        }
        if (event === 'agent/pre-step') {
          for (const obs of internalListeners) obs(event, fn, opts)
          if (opts?.prepend) preStepListeners.unshift(fn)
          else preStepListeners.push(fn)
          return () => {
            const idx = preStepListeners.indexOf(fn)
            if (idx >= 0) preStepListeners.splice(idx, 1)
          }
        }
        return () => {}
      },
      effect() {},
      inject() {},
    }

    const settingsPath = join(tempDir, 'tweakeroo.json')
    writeFileSync(settingsPath, JSON.stringify({ removeTimeContext: true }), 'utf8')
    applyHost(fakeCtx, { dshHome: tempDir, settingsPath })

    // Simulate dsh-time-context registering AFTER dsh-tweakeroo with { prepend: true } (no 'ready' event)
    fakeCtx.on('agent/pre-step', async (_args, next) => {
      const dec = await next()
      return {
        ...dec,
        messages: [
          ...dec.messages,
          { role: 'user', content: [{ type: 'text', text: 'Time sampled...' }], source: { kind: 'time-context', form: 'snapshot', sections: [{ name: 'time-context', text: 'Time sampled...' }] } },
        ],
      }
    }, { prepend: true })

    // Wait one microtask for internal/listener re-prepend to settle
    await Promise.resolve()

    // Execute onion chain
    const runChain = async (idx) => {
      if (idx >= preStepListeners.length) {
        return { kind: 'proceed', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } }] }
      }
      return preStepListeners[idx]({}, () => runChain(idx + 1))
    }
    const result = await runChain(0)
    assert.equal(result.messages.length, 1)
    assert.equal(result.messages[0].source.kind, 'user')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
})

test('sound service stores/lists/reads/deletes custom audio safely and notify-sound engine triggers per-event', () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-sounds-'))
  try {
    const svc = createSoundService(tempHome)
    const saved = svc.save({
      name: 'my bell.wav',
      mimeType: 'audio/wav',
      dataBase64: Buffer.from('RIFFfakewav').toString('base64'),
    })
    assert.equal(saved.filename, 'my-bell.wav')
    assert.equal(saved.id, 'custom:my-bell.wav')
    assert.equal(svc.list().length, 1)
    assert.equal(svc.read('my-bell.wav').buffer.toString('utf8'), 'RIFFfakewav')
    assert.throws(() => svc.read('../evil.wav'))
    assert.throws(() => svc.save({ name: 'bad.exe', mimeType: 'application/octet-stream', dataBase64: Buffer.from('x').toString('base64') }))
    svc.remove('my-bell.wav')
    assert.equal(svc.list().length, 0)
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }

  // Client notify-sound store & engine
  const defaults = parseNotifySoundSettings(null)
  assert.equal(hasAnyNotifyOrSoundEnabled(defaults), false)
  assert.equal(defaults.soundTurnComplete, 'none')
  assert.equal(defaults.soundApproval, 'none')
  assert.equal(defaults.soundQuestion, 'none')

  assert.equal(classifyPendingInteraction({ key: '1', kind: 'approval', toolName: 'run_command' }), 'approval')
  assert.equal(classifyPendingInteraction({ key: '2', kind: 'user-question', questions: [] }), 'question')
  assert.equal(classifyPendingInteraction({ key: '3', kind: 'plan-review' }), 'question')

  const notifyStore = createNotifySoundStore(undefined)
  let statusSnap = new Map([['s1', { running: true, pendingInteraction: undefined, completionUnread: false }]])
  const statusListeners = new Set()
  const fakeCtx = {
    get(key) {
      if (key === 'uiSession') {
        return {
          sessionStatus: {
            getSnapshot: () => statusSnap,
            subscribe: (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn) },
          },
        }
      }
      if (key === 'sessions') {
        return { list: { getSnapshot: () => ({ byId: { s1: { id: 's1', title: 'Demo Chat' } } }) } }
      }
      return undefined
    },
  }

  const played = []
  const notified = []
  let unfocused = false
  const dispose = installNotifySoundEngine(fakeCtx, notifyStore, {
    playSound: (id, vol) => played.push({ id, vol }),
    sendNotification: (n) => notified.push(n),
    isUnfocused: () => unfocused,
  })

  // Default OFF -> zero subscription to sessionStatus
  assert.equal(statusListeners.size, 0)

  // Enable separate sounds + 3-way notifications (including legacy boolean -> 'always' migration)
  notifyStore.update({
    turnCompleteNotify: 'unfocused',
    approvalNotify: 'always',
    questionNotify: 'unfocused',
    soundTurnComplete: 'chime',
    soundApproval: 'alert',
    soundQuestion: 'droplet',
    soundVolume: 0.8,
  })
  assert.equal(statusListeners.size, 1)
  assert.equal(parseNotifySoundSettings(JSON.stringify({ approvalNotify: true })).approvalNotify, 'always')

  // Turn completes while focused -> plays 'chime', no desktop notification (unfocused only)
  statusSnap = new Map([['s1', { running: false, pendingInteraction: undefined, completionUnread: false }]])
  for (const fn of statusListeners) fn()
  assert.deepEqual(played, [{ id: 'chime', vol: 0.8 }])
  assert.equal(notified.length, 0)

  // Approval requested while focused -> plays 'alert' + desktop notification ('always')
  statusSnap = new Map([['s1', { running: true, pendingInteraction: { key: 'a1', kind: 'approval', toolName: 'shell' }, completionUnread: false }]])
  for (const fn of statusListeners) fn()
  assert.deepEqual(played[1], { id: 'alert', vol: 0.8 })
  assert.equal(notified.length, 1)

  // Question requested while focused -> plays 'droplet', NO desktop notification ('unfocused' only)
  statusSnap = new Map([['s1', { running: true, pendingInteraction: { key: 'q1', kind: 'user-question', questions: [{}] }, completionUnread: false }]])
  for (const fn of statusListeners) fn()
  assert.deepEqual(played[2], { id: 'droplet', vol: 0.8 })
  assert.equal(notified.length, 1)

  // Question requested while unfocused -> triggers desktop notification
  unfocused = true
  statusSnap = new Map([['s1', { running: true, pendingInteraction: { key: 'q2', kind: 'user-question', questions: [{}] }, completionUnread: false }]])
  for (const fn of statusListeners) fn()
  assert.equal(notified.length, 2)

  // Turn completes while unfocused -> plays 'chime' + desktop notification
  statusSnap = new Map([['s1', { running: false, pendingInteraction: undefined, completionUnread: true }]])
  for (const fn of statusListeners) fn()
  assert.deepEqual(played[4], { id: 'chime', vol: 0.8 })
  assert.equal(notified.length, 3)

  // Brand-new session appearing directly with a pending approval triggers immediately
  statusSnap = new Map([
    ['s1', { running: false, pendingInteraction: undefined, completionUnread: true }],
    ['s-new', { running: true, pendingInteraction: { key: 'a-new', kind: 'approval', toolName: 'bash' }, completionUnread: false }],
  ])
  for (const fn of statusListeners) fn()
  assert.deepEqual(played[5], { id: 'alert', vol: 0.8 })
  assert.equal(notified.length, 4)

  // Setting soundTrigger to 'off' suppresses sound playback even when sound slots are selected
  const playedBeforeOff = played.length
  notifyStore.update({ soundTrigger: 'off' })
  statusSnap = new Map([
    ['s1', { running: true, pendingInteraction: undefined, completionUnread: false }],
  ])
  for (const fn of statusListeners) fn()
  statusSnap = new Map([
    ['s1', { running: false, pendingInteraction: undefined, completionUnread: true }],
  ])
  for (const fn of statusListeners) fn()
  assert.equal(played.length, playedBeforeOff, 'soundTrigger=off must not play sound')
  assert.equal(hasAnyNotifyOrSoundEnabled({
    ...parseNotifySoundSettings(null),
    soundTurnComplete: 'chime',
    soundTrigger: 'off',
  }), false)

  dispose()
  notifyStore.dispose()
})

test('LAN access service defaults OFF, falls back across ports, proxies HTTP, and enforces page password', async () => {
  assert.deepEqual(buildCandidatePorts(3081), [3081, 3082, 3083, 3084, 3085, 3086, 3087, 3088, 3089, 3090])
  const svg = renderQrSvg('http://192.168.1.40:3081')
  assert.ok(svg.startsWith('<svg ') && svg.includes('<path d="M') && svg.includes('viewBox="0 0 '))

  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-lan-'))
  const upstream = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`upstream:${req.url}`)
  })
  const blocker = http.createServer((_req, res) => res.end('busy'))

  await new Promise((r) => upstream.listen(0, '127.0.0.1', r))
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r))
  const upstreamPort = upstream.address().port
  const busyPort = blocker.address().port

  const svc = createLanAccessService({
    dshHome: tempHome,
    getTargetPort: () => upstreamPort,
    hostBind: '127.0.0.1',
    ifacesOverride: {
      'Wi-Fi': [{ address: '192.168.1.40', family: 'IPv4', internal: false }],
    },
  })

  try {
    // Default OFF, with a default random 6-digit password ready
    const initial = svc.getStatus()
    assert.equal(initial.enabled, false)
    assert.equal(initial.running, false)
    assert.equal(initial.preferredPort, 3081)
    assert.equal(initial.hasPassword, true)
    assert.match(initial.displayPassword, /^\d{6}$/)
    assert.equal(initial.minPasswordLength, 4)

    // Passwords shorter than 4 chars are rejected
    assert.throws(() => svc.setPassword('123'), /at least 4/)

    // Randomize generates a valid 6-digit password
    const randomized = svc.randomizePassword()
    assert.equal(randomized.hasPassword, true)
    assert.match(randomized.displayPassword, /^\d{6}$/)

    // Configure busyPort and enable -> must fall back to next free port in span
    await svc.setPort(busyPort)
    const started = await svc.setEnabled(true)
    assert.equal(started.enabled, true)
    assert.equal(started.running, true)
    assert.ok(started.boundPort > busyPort && started.boundPort < busyPort + 10)
    assert.equal(started.url, `http://192.168.1.40:${started.boundPort}`)
    assert.ok(started.qrSvg.startsWith('<svg '))

    // With default 6-digit password active, unauthenticated request gets 401 login page
    const rDefaultBlocked = await fetch(`http://127.0.0.1:${started.boundPort}/hello`)
    assert.equal(rDefaultBlocked.status, 401)
    assert.ok((await rDefaultBlocked.text()).includes('__tweakeroo_lan_auth'))

    // Clear password -> direct proxy without password
    const clearedFirst = svc.setPassword('')
    assert.equal(clearedFirst.hasPassword, false)
    assert.equal(clearedFirst.displayPassword, '')
    const r1 = await fetch(`http://127.0.0.1:${started.boundPort}/hello`)
    assert.equal(r1.status, 200)
    assert.equal(await r1.text(), 'upstream:/hello')

    // Enable custom >= 4 char password -> unauthenticated request gets 401 login page
    const withPw = svc.setPassword('secret123')
    assert.equal(withPw.hasPassword, true)
    assert.equal(withPw.displayPassword, 'secret123')

    const rBlocked = await fetch(`http://127.0.0.1:${started.boundPort}/hello`)
    assert.equal(rBlocked.status, 401)
    assert.ok((await rBlocked.text()).includes('__tweakeroo_lan_auth'))

    // Wrong password -> 401
    const rWrong = await fetch(`http://127.0.0.1:${started.boundPort}/__tweakeroo_lan_auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=wrong&next=%2Fhello',
      redirect: 'manual',
    })
    assert.equal(rWrong.status, 401)

    // Right password -> 303 + HttpOnly signed cookie
    const rOk = await fetch(`http://127.0.0.1:${started.boundPort}/__tweakeroo_lan_auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=secret123&next=%2Fhello',
      redirect: 'manual',
    })
    assert.equal(rOk.status, 303)
    const setCookie = rOk.headers.get('set-cookie') || ''
    assert.ok(setCookie.includes('dsh_tweakeroo_lan_auth='))
    const cookiePair = setCookie.split(';')[0]

    // Authenticated request with cookie -> 200 proxied
    const rAuthed = await fetch(`http://127.0.0.1:${started.boundPort}/hello`, {
      headers: { Cookie: cookiePair },
    })
    assert.equal(rAuthed.status, 200)
    assert.equal(await rAuthed.text(), 'upstream:/hello')

    // Clear password -> unauthenticated passes again
    const cleared = svc.setPassword('')
    assert.equal(cleared.hasPassword, false)
    const rOpen = await fetch(`http://127.0.0.1:${started.boundPort}/after-clear`)
    assert.equal(rOpen.status, 200)
    assert.equal(await rOpen.text(), 'upstream:/after-clear')

    // Disable -> stops server
    const stopped = await svc.setEnabled(false)
    assert.equal(stopped.running, false)

    // Legacy config without passwordInitialized migrates once to a random 6-digit password
    const legacyHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-lan-legacy-'))
    try {
      mkdirSync(join(legacyHome, 'tweakeroo'), { recursive: true })
      writeFileSync(
        join(legacyHome, 'tweakeroo', 'lan-access.json'),
        JSON.stringify({ enabled: false, preferredPort: 3081, passwordSalt: '', passwordHash: '', sessionSecret: 'a'.repeat(64) }),
        'utf8',
      )
      const legacySvc = createLanAccessService({ dshHome: legacyHome, hostBind: '127.0.0.1' })
      const migrated = legacySvc.getStatus()
      assert.equal(migrated.hasPassword, true)
      assert.match(migrated.displayPassword, /^\d{6}$/)
      // Explicit clear persists as cleared across reload
      legacySvc.setPassword('')
      legacySvc.dispose()
      const reloaded = createLanAccessService({ dshHome: legacyHome, hostBind: '127.0.0.1' })
      assert.equal(reloaded.getStatus().hasPassword, false)
      reloaded.dispose()
    } finally {
      rmSync(legacyHome, { recursive: true, force: true })
    }
  } finally {
    svc.dispose()
    await new Promise((r) => upstream.close(r))
    await new Promise((r) => blocker.close(r))
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('LAN access automatically exchanges DSH launch token on root navigation so no extra pairing screen appears', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-lan-token-'))
  const upstream = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1')
    if (u.pathname === '/' && u.searchParams.get('token') === 'host-launch-tok-999') {
      res.writeHead(303, {
        'Set-Cookie': 'dsh-auth-abc=valid-session; Path=/; HttpOnly; SameSite=Strict',
        Location: './',
      })
      res.end()
      return
    }
    if (String(req.headers.cookie || '').includes('dsh-auth-abc=valid-session')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html>DSH-READY</html>')
      return
    }
    res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('pairing required')
  })

  await new Promise((r) => upstream.listen(0, '127.0.0.1', r))
  const upstreamPort = upstream.address().port
  const svc = createLanAccessService({
    dshHome: tempHome,
    getTargetPort: () => upstreamPort,
    getLaunchToken: () => 'host-launch-tok-999',
    hostBind: '127.0.0.1',
  })

  try {
    await svc.setPort(3901)
    svc.setPassword('mypw')
    const st = await svc.setEnabled(true)

    // 1. Submit LAN password
    const loginRes = await fetch(`http://127.0.0.1:${st.boundPort}/__tweakeroo_lan_auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=mypw&next=%2F',
      redirect: 'manual',
    })
    assert.equal(loginRes.status, 303)
    const lanCookie = (loginRes.headers.get('set-cookie') || '').split(';')[0]

    // 2. First GET / with LAN cookie automatically exchanges launch token -> receives dsh-auth cookie!
    const exchRes = await fetch(`http://127.0.0.1:${st.boundPort}/`, {
      headers: { Cookie: lanCookie },
      redirect: 'manual',
    })
    assert.equal(exchRes.status, 303)
    const dshCookie = (exchRes.headers.get('set-cookie') || '').split(';')[0]
    assert.ok(dshCookie.startsWith('dsh-auth-abc=valid-session'))

    // 3. Follow redirect with both cookies -> straight into DSH with 200!
    const appRes = await fetch(`http://127.0.0.1:${st.boundPort}/`, {
      headers: { Cookie: `${lanCookie}; ${dshCookie}` },
    })
    assert.equal(appRes.status, 200)
    assert.equal(await appRes.text(), '<html>DSH-READY</html>')

    // 4. Clear password -> direct GET / without any password also auto-exchanges DSH token!
    svc.setPassword('')
    const directExch = await fetch(`http://127.0.0.1:${st.boundPort}/`, { redirect: 'manual' })
    assert.equal(directExch.status, 303)
    const directDshCookie = (directExch.headers.get('set-cookie') || '').split(';')[0]
    assert.ok(directDshCookie.startsWith('dsh-auth-abc=valid-session'))
    const directHome = await fetch(`http://127.0.0.1:${st.boundPort}/`, {
      headers: { Cookie: directDshCookie },
    })
    assert.equal(directHome.status, 200)
    assert.equal(await directHome.text(), '<html>DSH-READY</html>')
  } finally {
    svc.dispose()
    await new Promise((r) => upstream.close(r))
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('timeContextMode supports default / compact (~46-char date line) / remove and migrates legacy removeTimeContext', () => {
  const line = formatCompactDateLine(new Date('2026-09-08T04:00:00Z'), 'Asia/Shanghai')
  assert.equal(line, 'Current date: 2026-09-08 Asia/Shanghai Tuesday')
  assert.equal(line.length, 46)

  const baseAssembly = {
    sections: [{ name: 'sys', text: 'hello' }],
    contexts: [{ name: 'cwd', text: 'CWD: /app' }],
  }
  const asDefault = applyAssemblyRules(baseAssembly, { timeContextMode: 'default' })
  assert.equal(asDefault.contexts.length, 1)

  const asCompact = applyAssemblyRules(baseAssembly, { timeContextMode: 'compact' })
  assert.equal(asCompact.contexts.length, 2)
  assert.equal(asCompact.contexts[1].name, COMPACT_DATE_CONTEXT_NAME)
  assert.match(asCompact.contexts[1].text, /^Current date: \d{4}-\d{2}-\d{2} /)

  const asRemove = applyAssemblyRules(baseAssembly, { timeContextMode: 'remove' })
  assert.equal(asRemove.contexts.length, 1)

  const { parseTweakerooSettings } = loadClientModule()
  assert.equal(parseTweakerooSettings(null).timeContextMode, 'default')
  assert.equal(parseTweakerooSettings(JSON.stringify({ removeTimeContext: true })).timeContextMode, 'remove')
  assert.equal(parseTweakerooSettings(JSON.stringify({ timeContextMode: 'compact' })).timeContextMode, 'compact')
  assert.equal(parseTweakerooSettings(JSON.stringify({ timeContextMode: 'compact' })).removeTimeContext, false)
})

test('prompt-polish defaults OFF, refines drafts via DSH llm.prepareCall/stream, and strips outer code fences', async () => {
  const { parsePromptPolishSettings, createPromptPolishStore, installPromptPolishEngine } = loadClientModule()
  const def = parsePromptPolishSettings(null)
  assert.equal(def.enabled, false)
  assert.equal(def.style, 'concise')

  // Zero-cost when disabled: registers no slots
  const registeredSlots = new Map()
  const fakeSlots = {
    register: (spec, comp) => {
      registeredSlots.set(spec.name, comp)
      return () => { registeredSlots.delete(spec.name) }
    },
    inject: (_name, fn) => fn(),
  }
  const store = createPromptPolishStore()
  const polishFetches = []
  const fakeFetch = async (url, init) => {
    polishFetches.push({ url, body: JSON.parse(init.body) })
    return {
      ok: true,
      async json() {
        return {
          ok: true,
          polished: '请实现自动生成6位随机数字密码并支持最低4位校验。',
          style: 'concise',
          model: { provider: 'deepseek', model: 'deepseek-chat' },
          elapsedMs: 420,
        }
      },
    }
  }
  const disposeEngine = installPromptPolishEngine({ slots: fakeSlots }, store, fakeFetch)
  assert.equal(registeredSlots.size, 0)
  store.update({ enabled: true })
  assert.ok(registeredSlots.has('conversation.input.right'), 'toolbar button registered in conversation.input.right')
  assert.ok(registeredSlots.has('conversation.input.overlay'), 'preview sheet registered in conversation.input.overlay')

  // Toolbar button reacts directly to props.useInput without composer.bar monkey-patching
  const Btn = registeredSlots.get('conversation.input.right')
  const Overlay = registeredSlots.get('conversation.input.overlay')
  const findNodes = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) {
      for (const item of node) findNodes(item, pred, out)
      return out
    }
    if (pred(node)) out.push(node)
    if (node.children) findNodes(node.children, pred, out)
    if (node.props?.children) findNodes(node.props.children, pred, out)
    return out
  }

  let appliedDraft = ''
  const inputActions = { setDraft: (text) => { appliedDraft = text } }
  const emptyTree = Btn({
    sessionId: 'sess-1',
    useInput: (sel) => sel({ draft: '   ' }),
    inputActions,
  })
  const emptyBtns = findNodes(emptyTree, (n) => n.type === 'button')
  assert.equal(emptyBtns.length, 1)
  assert.equal(emptyBtns[0].props.disabled, true)

  const filledTree = Btn({
    sessionId: 'sess-1',
    useInput: (sel) => sel({ draft: '密码改为默认随机6位' }),
    inputActions,
  })
  const filledBtns = findNodes(filledTree, (n) => n.type === 'button')
  assert.equal(filledBtns.length, 1)
  assert.equal(filledBtns[0].props.disabled, false, 'polish button must be enabled immediately when draft is non-empty')

  // Clicking polish triggers fetch and renders preview sheet in conversation.input.overlay
  filledBtns[0].props.onClick({ preventDefault() {}, stopPropagation() {} })
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(polishFetches.length, 1)
  assert.equal(polishFetches[0].body.sessionId, 'sess-1')
  assert.equal(polishFetches[0].body.draft, '密码改为默认随机6位')

  const overlayTree = Overlay({ sessionId: 'sess-1', inputActions })
  assert.ok(overlayTree, 'overlay renders preview sheet after polish completes')
  const overlayBtns = findNodes(overlayTree, (n) => n.type === 'button')
  const applyBtn = overlayBtns[overlayBtns.length - 1]
  applyBtn.props.onClick()
  assert.equal(appliedDraft, '请实现自动生成6位随机数字密码并支持最低4位校验。')

  disposeEngine()
  store.dispose()

  // Native Ctrl+Z undoable replacement helpers & Prompt Polish undoable Apply/Undo flow
  const { estimateDetectLength, replaceDraftUndoable } = loadClientModule()
  assert.equal(estimateDetectLength({ draft: 'hello world', occurrences: [], phase: 'plain' }), 11)
  assert.equal(
    estimateDetectLength({
      draft: '/goal @src/app.ts fix',
      phase: 'claimed',
      claim: { name: 'goal', token: '/goal ' },
      occurrences: [{ offset: 6, length: 11 }],
    }),
    7, // 1 (/goal) + 1 (' ') + 1 (@src/app.ts) + 4 (' fix')
  )
  // Refuses busy phase without mutating
  let mutatedBusy = false
  assert.equal(
    replaceDraftUndoable({ setDraft() { mutatedBusy = true } }, { draft: 'a', phase: 'sending' }, 'b'),
    false,
  )
  assert.equal(mutatedBusy, false)
  // Falls back cleanly to setDraft when insertText returns false (e.g. QuoteNode shortened detectLength)
  let fallbackVal = ''
  assert.equal(
    replaceDraftUndoable(
      {
        captureInsertion: () => ({ start: 0, end: 0, draftRev: 2 }),
        insertText: () => false,
        setDraft: (t) => { fallbackVal = t },
      },
      { draft: '> quoted\n\nhello', draftRev: 2, phase: 'plain', occurrences: [] },
      'polished',
    ),
    true,
  )
  assert.equal(fallbackVal, 'polished')

  // Full undoable Polish Apply + Ctrl+Z / Ctrl+Y + Undo button flow
  const undoStore = createPromptPolishStore()
  const undoSlotsMap = new Map()
  const undoSlots = {
    register: (spec, comp) => {
      undoSlotsMap.set(spec.name, comp)
      return () => { undoSlotsMap.delete(spec.name) }
    },
    inject: (_name, fn) => fn(),
  }
  const disposeUndoPolish = installPromptPolishEngine({ slots: undoSlots }, undoStore, fakeFetch)
  undoStore.update({ enabled: true })
  const UndoBtn = undoSlotsMap.get('conversation.input.right')
  const UndoOverlay = undoSlotsMap.get('conversation.input.overlay')

  let liveText = '密码改为默认随机6位'
  let liveRev = 4
  const undoHist = []
  const redoHist = []
  let setDraftFallbacks = 0
  const undoInputActions = {
    captureInsertion: () => ({ start: liveText.length, end: liveText.length, draftRev: liveRev }),
    insertText(text, span) {
      if (span.draftRev !== liveRev || span.start < 0 || span.end > liveText.length) return false
      undoHist.push(liveText)
      redoHist.length = 0
      liveText = liveText.slice(0, span.start) + text + liveText.slice(span.end)
      liveRev += 1
      return true
    },
    setDraft(text) {
      setDraftFallbacks += 1
      liveText = text
      liveRev += 1
    },
  }
  const getUndoInput = (sel) => sel({ draft: liveText, draftRev: liveRev, phase: 'plain', occurrences: [] })
  const btnTree1 = UndoBtn({ sessionId: 'sess-undo-polish', useInput: getUndoInput, inputActions: undoInputActions })
  findNodes(btnTree1, (n) => n.type === 'button')[0].props.onClick({ preventDefault() {}, stopPropagation() {} })
  await new Promise((r) => setTimeout(r, 20))
  const ovTree1 = UndoOverlay({ sessionId: 'sess-undo-polish', useInput: getUndoInput, inputActions: undoInputActions })
  const ovBtns1 = findNodes(ovTree1, (n) => n.type === 'button')
  ovBtns1[ovBtns1.length - 1].props.onClick()
  assert.equal(setDraftFallbacks, 0, 'Apply must use undoable insertText instead of setDraft')
  assert.equal(liveText, '请实现自动生成6位随机数字密码并支持最低4位校验。')
  assert.deepEqual(undoHist, ['密码改为默认随机6位'], 'original draft pushed onto native undo stack')

  // Clicking toolbar Undo button also records an undoable step (so Ctrl+Z / Ctrl+Y still works)
  const btnTreeAfterApply = UndoBtn({ sessionId: 'sess-undo-polish', useInput: getUndoInput, inputActions: undoInputActions })
  const toolbarBtnsAfterApply = findNodes(btnTreeAfterApply, (n) => n.type === 'button')
  assert.equal(toolbarBtnsAfterApply.length, 2, 'toolbar shows Undo chip alongside Polish button')
  toolbarBtnsAfterApply[0].props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(setDraftFallbacks, 0, 'toolbar Undo must also use undoable insertText')
  assert.equal(liveText, '密码改为默认随机6位')
  assert.equal(undoHist.length, 2)

  disposeUndoPolish()
  undoStore.dispose()

  // Clean-room host service test
  assert.equal(stripOuterCodeFence('```markdown\nHello world\n```'), 'Hello world')
  assert.ok(buildPolishSystemPrompt('engineering', 'Prefer Chinese').includes('Prefer Chinese'))

  const seenCalls = []
  let configuredControls = null
  const fakeLlm = {
    listProviders: () => [{ id: 'deepseek', name: 'DeepSeek' }],
    listModels: async () => [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }],
    async prepareCall(cfg, _signal, configure) {
      seenCalls.push(cfg)
      const effectiveCfg = typeof configure === 'function'
        ? {
          ...cfg,
          ...configure(
            { maxTokens: cfg.maxTokens },
            { reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } },
          ),
        }
        : cfg
      configuredControls = effectiveCfg
      return {
        config: effectiveCfg,
        async *stream(options) {
          assert.equal(options.sessionId, 'sess-1')
          assert.ok(options.system.length > 20)
          assert.equal(options.messages[0].content[0].text, '帮我修一下登录bug')
          assert.ok(typeof options.messages[0].id === 'string' && options.messages[0].id.length > 0)
          assert.equal(options.messages[0].source?.kind, 'dsh-tweakeroo-prompt-polish')
          yield { type: 'text-delta', index: 0, text: '```text\n请排查并修复登录流程中的异常' }
          yield { type: 'text-delta', index: 0, text: '，定位根因后补充单元测试验证。\n```' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  const svc = createPromptPolishService({
    getLlm: () => fakeLlm,
    getDefaultModel: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
  })
  const catalog = await svc.listModels()
  assert.equal(catalog.available, true)
  assert.equal(catalog.models.length, 1)
  assert.equal(catalog.defaultModel.model, 'deepseek-chat')

  const res = await svc.polish({ draft: '帮我修一下登录bug', style: 'engineering', sessionId: polishFetches[0].body.sessionId })
  assert.equal(res.style, 'engineering')
  assert.equal(res.model.provider, 'deepseek')
  assert.equal(res.polished, '请排查并修复登录流程中的异常，定位根因后补充单元测试验证。')
  assert.equal(seenCalls.length, 1)
  assert.equal(configuredControls?.reasoningEffort, 'low')
  assert.equal(PROMPT_POLISH_ROUTE, '/plugins/tweakeroo/prompt-polish')
})

test('prompt-polish provides OpenCode session routing with and without prepareCall', async () => {
  for (const prepared of [true, false]) {
    const ids = []
    async function* stream({ sessionId }) {
      if (!sessionId) throw new Error('MissingSessionID')
      ids.push(sessionId)
      yield { type: 'text-delta', text: 'ok' }
    }
    const llm = prepared ? { prepareCall: async config => ({ config, stream }) } : { stream }
    const svc = createPromptPolishService({ getLlm: () => llm })
    for (const sessionId of ['sess-1', undefined, '__default__', 'bad\r\nvalue']) {
      await svc.polish({ provider: 'opencode-go', model: 'deepseek-v4.1-flash', draft: 'test', sessionId })
    }
    assert.equal(ids[0], 'sess-1')
    assert.equal(new Set(ids).size, 4)
    for (const id of ids.slice(1)) assert.match(id, /^[a-f0-9-]{36}$/)
  }
})

test('about-dsh service caches daily GitHub releases, compares semver, parses bilingual changelog, and omits excluded copy', async () => {
  assert.equal(ABOUT_DSH_ROUTE, '/plugins/tweakeroo/about-dsh')
  assert.ok(compareSemver('v0.3.0-rc.1', 'v0.3.0-alpha.1') > 0)
  assert.ok(compareSemver('v0.3.0', 'v0.3.0-rc.1') > 0)
  assert.equal(compareSemver('dsh-v0.3.0-rc.1', 'v0.3.0-rc.1'), 0)

  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-about-'))
  let fetchCount = 0
  let npmTagCount = 0
  const fakeFetch = async (url) => {
    if (String(url).includes('/-/package/')) {
      npmTagCount += 1
      return {
        ok: true,
        async json() {
          return { latest: '0.2.2-rc.5', next: '0.3.0-rc.1', alpha: '0.3.1-alpha.1' }
        },
      }
    }
    fetchCount += 1
    return {
      ok: true,
      async json() {
        return [
          {
            tag_name: 'dsh-v0.3.0-rc.1',
            name: 'v0.3.0-rc.1',
            prerelease: true,
            published_at: '2026-12-12T12:06:13Z',
            html_url: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.1',
            body: [
              '[中文](#cn-v0.3.0-rc.1) | [English](#en-v0.3.0-rc.1)',
              '',
              '<h3 id="cn-v0.3.0-rc.1">新增功能</h3>',
              '- 支持 `/goal` 图文输入 @dev1',
              '',
              '<h3 id="en-v0.3.0-rc.1">New Features</h3>',
              '- Multimodal `/goal` input @dev1',
            ].join('\n'),
          },
          {
            tag_name: 'dsh-v0.2.2-rc.5',
            name: 'v0.2.2-rc.5',
            prerelease: true,
            published_at: '2026-11-28T10:00:00Z',
            html_url: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.2-rc.5',
            body: '### 问题修复\n- 修复若干边界问题',
          },
        ]
      },
    }
  }

  try {
    const svc = createAboutDshService({
      dshHome: tempHome,
      fetchFn: fakeFetch,
      now: () => new Date('2026-12-14T06:00:00Z').getTime(),
      currentVersionOverride: '0.2.2-rc.5',
      platformOverride: 'win32',
      archOverride: 'x64',
      isDesktopOverride: false,
    })

    // First call fetches from GitHub and caches to disk
    const first = await svc.getAboutInfo()
    assert.equal(fetchCount, 1)
    assert.equal(first.version, 'v0.2.2-rc.5')
    assert.equal(first.platformLabel, 'win32 x64')
    assert.equal(first.latestVersion, 'v0.3.0-rc.1')
    assert.equal(first.hasUpdate, true)
    assert.equal(first.releases.length, 2)

    // Second call same day hits disk cache (no extra network fetch)
    const second = await svc.getAboutInfo()
    assert.equal(fetchCount, 1)
    assert.equal(second.releases.length, 2)

    // Forced refresh with includeNpm checks npm dist-tags too
    const checked = await svc.getAboutInfo({ forceRefresh: true, includeNpm: true })
    assert.equal(fetchCount, 2)
    assert.equal(npmTagCount, 1)
    assert.equal(checked.npmNext, 'v0.3.0-rc.1')
    assert.equal(checked.npmNewest, 'v0.3.1-alpha.1')

    // Desktop-managed mode sticks to official latest/next RC channel (ignores alpha)
    const desktopSvc = createAboutDshService({
      dshHome: tempHome,
      fetchFn: fakeFetch,
      now: () => new Date('2026-12-14T06:00:00Z').getTime(),
      currentVersionOverride: '0.3.0-rc.1',
      isDesktopOverride: true,
    })
    const desktopChecked = await desktopSvc.getAboutInfo({ includeNpm: true })
    assert.equal(desktopChecked.desktopManaged, true)
    assert.equal(desktopChecked.npmNewest, 'v0.3.0-rc.1')
    assert.equal(desktopChecked.hasUpdate, false)

    assert.equal('installVersion' in svc, false)
    assert.equal('installVersion' in desktopSvc, false)

    // Bilingual release note extraction & markdown block parsing
    const clientMod = loadClientModule()
    const zhBody = clientMod.extractLocalizedReleaseBody(first.releases[0].body, false)
    const enBody = clientMod.extractLocalizedReleaseBody(first.releases[0].body, true)
    assert.ok(zhBody.includes('新增功能'))
    assert.ok(!zhBody.includes('New Features'))
    assert.ok(enBody.includes('New Features'))
    assert.ok(!enBody.includes('新增功能'))

    const blocks = clientMod.parseReleaseMarkdown(zhBody)
    assert.equal(blocks[0].type, 'heading')
    assert.equal(blocks[0].text, '新增功能')
    assert.equal(blocks[1].type, 'list')
    assert.equal(blocks[1].items.length, 1)

    // Verify excluded P2 helper texts do NOT exist in AboutDshTab or zh.js
    const aboutSrc = readFileSync(new URL('../src/client/ui/tabs/about/AboutDshTab.js', import.meta.url), 'utf8')
    const zhSrc = readFileSync(new URL('../src/client/locales/zh.js', import.meta.url), 'utf8')
    for (const forbidden of ['点「检查更新」后可从弹窗选择要安装的版本', '每日首次打开自动拉取', '最多 10 个版本']) {
      assert.equal(aboutSrc.includes(forbidden), false)
      assert.equal(zhSrc.includes(forbidden), false)
    }
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('about-dsh desktop (>=0.3) update bridge detection and native button state resolution', () => {
  const clientMod = loadClientModule()
  const { getDesktopUpdatesBridge, resolveDesktopUpdateButtonState, t } = clientMod

  // Bridge detection: only protocolVersion === 1 with status/open/subscribe
  assert.equal(getDesktopUpdatesBridge({}), null)
  assert.equal(getDesktopUpdatesBridge({ dshDesktop: { protocolVersion: 2, updates: { status() {}, open() {}, subscribe() {} } } }), null)
  assert.equal(getDesktopUpdatesBridge({ dshDesktop: { protocolVersion: 1, updates: { status() {} } } }), null)
  const fakeBridge = { status() {}, open() {}, subscribe() {} }
  assert.equal(getDesktopUpdatesBridge({ dshDesktop: { protocolVersion: 1, updates: fakeBridge } }), fakeBridge)

  // Idle (no update) -> shows "检查更新" and stays clickable
  const idle = resolveDesktopUpdateButtonState({ presentation: { phase: 'idle' }, failed: false, opening: false }, t)
  assert.equal(idle.phase, 'idle')
  assert.equal(idle.label, t('about.checkUpdate'))
  assert.equal(idle.disabled, false)
  assert.equal(idle.busy, false)
  assert.equal(idle.error, false)
  assert.equal(idle.updateVersion, '')

  // Idle while opening -> shows checking & disabled
  const idleOpening = resolveDesktopUpdateButtonState({ presentation: { phase: 'idle' }, failed: false, opening: true }, t)
  assert.equal(idleOpening.label, t('about.desktop.checking'))
  assert.equal(idleOpening.disabled, true)
  assert.equal(idleOpening.busy, true)

  // Available -> matches native ("新版本" / "Update") with version detail
  const avail = resolveDesktopUpdateButtonState({ presentation: { phase: 'available', version: '0.3.1' }, failed: false, opening: false }, t)
  assert.equal(avail.label, t('about.desktop.available'))
  assert.equal(avail.disabled, false)
  assert.equal(avail.busy, false)
  assert.equal(avail.updateVersion, '0.3.1')
  assert.ok(avail.detail.includes('0.3.1'))

  // Downloading -> shows percent, busy=true, stays clickable (disabled=false) just like native
  const dl = resolveDesktopUpdateButtonState({ presentation: { phase: 'downloading', version: '0.3.1', percent: 42.9 }, failed: false, opening: false }, t)
  assert.equal(dl.label, '42%')
  assert.equal(dl.busy, true)
  assert.equal(dl.disabled, false)
  assert.equal(dl.updateVersion, '0.3.1')
  assert.ok(dl.detail.includes('42%') && dl.detail.includes('0.3.1'))

  // Verifying & installing -> busy & disabled
  const verify = resolveDesktopUpdateButtonState({ presentation: { phase: 'verifying', version: '0.3.1' }, failed: false, opening: false }, t)
  assert.equal(verify.label, t('about.desktop.verifying'))
  assert.equal(verify.busy, true)
  assert.equal(verify.disabled, true)

  const inst = resolveDesktopUpdateButtonState({ presentation: { phase: 'installing', version: '0.3.1' }, failed: false, opening: false }, t)
  assert.equal(inst.label, t('about.desktop.installing'))
  assert.equal(inst.busy, true)
  assert.equal(inst.disabled, true)

  // Ready -> "安装并重启" / "Install and Restart", clickable
  const ready = resolveDesktopUpdateButtonState({ presentation: { phase: 'ready', version: '0.3.1' }, failed: false, opening: false }, t)
  assert.equal(ready.label, t('about.desktop.ready'))
  assert.equal(ready.busy, false)
  assert.equal(ready.disabled, false)
  assert.equal(ready.updateVersion, '0.3.1')

  // Error -> "重试更新" / "Retry update", error=true, clickable
  const err = resolveDesktopUpdateButtonState({ presentation: { phase: 'error', failure: 'download-network' }, failed: false, opening: false }, t)
  assert.equal(err.label, t('about.desktop.retry'))
  assert.equal(err.error, true)
  assert.equal(err.disabled, false)
  assert.equal(err.detail, t('about.desktop.failure.download-network'))

  // Configuration error -> "配置不可用" / "Configuration unavailable", error=true
  const cfgErr = resolveDesktopUpdateButtonState({ presentation: { phase: 'idle', configurationError: 'format' }, failed: false, opening: false }, t)
  assert.equal(cfgErr.label, t('about.desktop.unavailable'))
  assert.equal(cfgErr.error, true)
  assert.equal(cfgErr.detail, t('about.desktop.config.format'))

  // Bridge IPC failed -> retry
  const ipcFail = resolveDesktopUpdateButtonState({ presentation: undefined, failed: true, opening: false }, t)
  assert.equal(ipcFail.label, t('about.desktop.retry'))
  assert.equal(ipcFail.error, true)
  assert.equal(ipcFail.disabled, false)
})

test('host routes enforce JSON content-type, local-only context rules, and default-port Origin matching', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-router-p0-'))
  const settingsPath = join(tempDir, 'tweakeroo.json')
  try {
    const routes = new Map()
    applyHost({
      on() {},
      emit() {},
      effect() {},
      inject(deps, cb) {
        if (deps.includes('webServer')) {
          cb({ get: () => ({ register(r) { routes.set(r.path, r); return () => {} } }) })
        }
      },
    }, { dshHome: tempDir, settingsPath })

    const invoke = async (route, method, headers, bodyObj) => {
      const req = new EventEmitter()
      req.method = method
      req.socket = { remoteAddress: '127.0.0.1' }
      req.headers = headers
      let status = 0
      let raw = ''
      const p = routes.get(route).handler(req, {
        writeHead(code) { status = code },
        end(data) { raw = String(data || '') },
      })
      if (bodyObj !== undefined) req.emit('data', Buffer.from(JSON.stringify(bodyObj)))
      req.emit('end')
      await p
      return { status, body: raw ? JSON.parse(raw) : null }
    }

    // Legacy POST routes reject non-JSON Content-Type (415)
    for (const route of [SETTINGS_ROUTE, CONTEXT_ROUTE, PASTE_DOCK_ROUTE, TEMP_WORKSPACE_ROUTE, ARCHIVE_CLEANER_ROUTE]) {
      const res = await invoke(route, 'POST', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'text/plain',
      }, {})
      assert.equal(res.status, 415, `${route} should reject text/plain`)
    }

    // CONTEXT_ROUTE POST rejects LAN requests (403)
    const lanCtx = await invoke(CONTEXT_ROUTE, 'POST', {
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      'content-type': 'application/json',
      'x-tweakeroo-lan': '1',
    }, { action: 'upsert-rule', rule: { name: 'evil', target: 'system', text: 'hijack' } })
    assert.equal(lanCtx.status, 403)

    // Explicit default port (:80) Origin matches Host
    const port80 = await invoke(SETTINGS_ROUTE, 'POST', {
      host: '127.0.0.1:80',
      origin: 'http://127.0.0.1:80',
      'content-type': 'application/json',
    }, { removeTimeContext: true })
    assert.equal(port80.status, 200)

    // Cross-origin rejected (403)
    const cross = await invoke(SETTINGS_ROUTE, 'POST', {
      host: '127.0.0.1:3000',
      origin: 'http://evil.example',
      'content-type': 'application/json',
    }, { removeTimeContext: false })
    assert.equal(cross.status, 403)

    // PASTE_DOCK_ROUTE returns explicit status codes: 400 invalid path, 404 missing file (including late update after delete), 413 oversized payload
    const localJsonHeaders = {
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      'content-type': 'application/json',
    }
    const savedPaste = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'save', text: 'hello paste' })
    assert.equal(savedPaste.status, 200)
    const filePath = savedPaste.body.item.filePath
    const delPaste = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'delete', filePath })
    assert.equal(delPaste.status, 200)
    const lateUpdate = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'update', filePath, text: 'ghost' })
    assert.equal(lateUpdate.status, 404)
    assert.equal(existsSync(filePath), false)
    const missingRead = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'read', filePath })
    assert.equal(missingRead.status, 404)
    const badPath = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'read', filePath: join(tempDir, 'escape.txt') })
    assert.equal(badPath.status, 400)
    const tooLarge = await invoke(PASTE_DOCK_ROUTE, 'POST', localJsonHeaders, { action: 'save', text: 'x'.repeat(4 * 1024 * 1024 + 128) })
    assert.equal(tooLarge.status, 413)

    // Multi-chunk oversized stream settles cleanly once with 413 and ignores trailing chunks
    const chunkReq = new EventEmitter()
    chunkReq.method = 'POST'
    chunkReq.socket = { remoteAddress: '127.0.0.1' }
    chunkReq.headers = localJsonHeaders
    let chunkWrites = 0
    let chunkStatus = 0
    const chunkDone = routes.get(PASTE_DOCK_ROUTE).handler(chunkReq, {
      writeHead(code) { chunkStatus = code },
      end() { chunkWrites += 1 },
    })
    const twoMb = Buffer.alloc(2 * 1024 * 1024, 97)
    chunkReq.emit('data', twoMb)
    chunkReq.emit('data', twoMb)
    chunkReq.emit('data', Buffer.from('overflow'))
    chunkReq.emit('data', Buffer.from('trailing-after-reject'))
    chunkReq.emit('end')
    await chunkDone
    assert.equal(chunkStatus, 413)
    assert.equal(chunkWrites, 1)
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
})
