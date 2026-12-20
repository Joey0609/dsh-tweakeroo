import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createFakeReact } from './helpers.mjs'
import {
  computeUnreadBadgeCount,
  createNotifySoundStore,
  hasAnyNotifyOrSoundEnabled,
  installNotifySoundEngine,
  parseNotifySoundSettings,
} from '../src/client/features/notify-sound.js'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createNotifySoundTab } from '../src/client/ui/tabs/NotifySoundTab.js'
import { bindLocale, t } from '../src/client/core/i18n.js'
import {
  badgeWorkerScript,
  createTaskbarBadgeService,
  formatBadgeLabel,
} from '../src/host/services/taskbar-badge.js'
import { registerHttpRoutes, TASKBAR_BADGE_ROUTE } from '../src/host/core/http-router.js'

function createMockChild() {
  const child = new EventEmitter()
  const writes = []
  child.killed = false
  child.exitCode = null
  child.stdout = new EventEmitter()
  child.stdout.resume = () => {}
  child.stderr = new EventEmitter()
  child.stderr.resume = () => {}
  child.stdin = {
    destroyed: false,
    write(chunk) { writes.push(String(chunk)) },
    end() { this.destroyed = true; child.exitCode = 0; child.emit('exit', 0) },
  }
  child.kill = () => { child.killed = true; child.exitCode = 1; child.emit('exit', 1) }
  return { child, writes }
}

test('formatBadgeLabel maps counts to 1..9, 9+, or empty string', () => {
  assert.equal(formatBadgeLabel(0), '')
  assert.equal(formatBadgeLabel(-3), '')
  assert.equal(formatBadgeLabel(NaN), '')
  assert.equal(formatBadgeLabel(1), '1')
  assert.equal(formatBadgeLabel(9), '9')
  assert.equal(formatBadgeLabel(10), '9+')
  assert.equal(formatBadgeLabel(99), '9+')
})

test('badgeWorkerScript validates numeric PID and embeds centered SetOverlayIcon worker', () => {
  assert.throws(() => badgeWorkerScript('1; exit'))
  assert.throws(() => badgeWorkerScript(0))
  assert.throws(() => badgeWorkerScript(-1))
  const script = badgeWorkerScript(4242)
  assert.match(script, /\$parentPid = 4242\b/)
  assert.match(script, /ProcessName -ne 'DeepSeek Harness'/)
  assert.match(script, /SetOverlayIcon/)
  assert.match(script, /GraphicsPath/)
  assert.match(script, /GetBounds\(\)/)
})

test('createTaskbarBadgeService stays zero-cost until needed, deduplicates, runs demo, and cleans up', async () => {
  const spawns = []
  const svc = createTaskbarBadgeService({
    supported: true,
    parentPid: 1234,
    demoStepMs: 55,
    idleMs: 60,
    spawn(exe, args) {
      const mock = createMockChild()
      spawns.push({ exe, args, ...mock })
      return mock.child
    },
  })

  // Clearing while idle does not spawn a worker.
  svc.setCount(0)
  assert.equal(spawns.length, 0)

  // First non-zero count spawns worker and sends SET.
  assert.deepEqual(svc.setCount(2), { supported: true, count: 2, label: '2' })
  assert.equal(spawns.length, 1)
  assert.deepEqual(spawns[0].writes, ['SET 2\n'])

  // Duplicate label does not resend.
  svc.setCount(2)
  assert.deepEqual(spawns[0].writes, ['SET 2\n'])

  // Counts above 9 collapse to 9+.
  svc.setCount(14)
  assert.deepEqual(spawns[0].writes, ['SET 2\n', 'SET 9+\n'])

  // Demo sequences 1 -> 2 -> 3 and restores the latest real count (even if updated mid-demo).
  const demoRes = svc.runDemo()
  assert.equal(demoRes.demoing, true)
  assert.equal(demoRes.durationMs, 165)
  assert.equal(spawns[0].writes.at(-1), 'SET 1\n')
  const midRes = svc.setCount(4)
  assert.equal(midRes.deferred, true)

  await new Promise((r) => setTimeout(r, 230))
  assert.ok(spawns[0].writes.includes('SET 2\n'))
  assert.ok(spawns[0].writes.includes('SET 3\n'))
  assert.equal(spawns[0].writes.at(-1), 'SET 4\n')

  // Clearing to 0 sends CLEAR and shuts down the idle worker after idleMs.
  svc.setCount(0)
  assert.equal(spawns[0].writes.at(-1), 'CLEAR\n')
  await new Promise((r) => setTimeout(r, 110))
  assert.equal(svc.getState().workerActive, false)
  assert.ok(spawns[0].writes.at(-1).includes('EXIT'))

  // Demo also works when count is 0 and clears back to 0 afterwards (and idles out cleanly).
  svc.runDemo()
  assert.equal(spawns.length, 2)
  await new Promise((r) => setTimeout(r, 200))
  assert.ok(spawns[1].writes.includes('CLEAR\n'))

  svc.dispose()
  assert.equal(svc.getState().workerActive, false)
})

test('computeUnreadBadgeCount deduplicates native unread and pending interactions with visibility and scope filters', () => {
  const statusSnapshot = new Map([
    // Focused main session with approval pending -> excluded when focused, counted when unfocused.
    ['s-current', { running: true, completionUnread: false, pendingInteraction: { kind: 'approval', key: 'a1' } }],
    // Background session with both completionUnread and question -> deduplicated to 1.
    ['s-both', { running: false, completionUnread: true, pendingInteraction: { kind: 'user-question', key: 'q1' } }],
    // Background session with manual/completion unread -> counted (1).
    ['s-unread', { running: false, completionUnread: true, pendingInteraction: undefined }],
    // Background session with approval pending only -> counted (1).
    ['s-approval', { running: true, completionUnread: false, pendingInteraction: { kind: 'approval', key: 'a2' } }],
    // Archived unread session -> excluded.
    ['s-archived', { running: false, completionUnread: true, pendingInteraction: undefined }],
    // Subagent and side sessions -> excluded.
    ['s-sub', { running: false, completionUnread: true, pendingInteraction: { kind: 'approval', key: 'a3' } }],
    ['s-side', { running: false, completionUnread: true, pendingInteraction: undefined }],
    // Deleted ghost entry not in ready session list -> excluded.
    ['s-ghost', { running: false, completionUnread: true, pendingInteraction: undefined }],
  ])

  const sessionList = {
    phase: 'ready',
    byId: {
      's-current': { id: 's-current', retainedBy: { mainView: 1 } },
      's-both': { id: 's-both', retainedBy: { mainView: 0 } },
      's-unread': { id: 's-unread', retainedBy: { mainView: 0 } },
      's-approval': { id: 's-approval', retainedBy: { mainView: 0 } },
      's-archived': { id: 's-archived', retainedBy: { mainView: 0 } },
      's-sub': { id: 's-sub', origin: 'subagent', parentId: 's-current' },
      's-side': { id: 's-side', origin: 'side', parentId: 's-current' },
    },
  }

  // Focused: s-both + s-unread + s-approval = 3 (s-current excluded).
  assert.equal(computeUnreadBadgeCount({
    statusSnapshot,
    sessionList,
    archivedSessionIds: ['s-archived'],
    focused: true,
  }), 3)

  // Unfocused: s-current is now also counted -> 4.
  assert.equal(computeUnreadBadgeCount({
    statusSnapshot,
    sessionList,
    archivedSessionIds: ['s-archived'],
    focused: false,
  }), 4)
})

test('installNotifySoundEngine syncs taskbar badge only when enabled and clears on disable/dispose', () => {
  const store = createNotifySoundStore()
  assert.equal(parseNotifySoundSettings('').taskbarBadge, false)
  assert.equal(hasAnyNotifyOrSoundEnabled(store.getSnapshot()), false)

  let statusListener = null
  let wsListener = null
  let unfocused = false
  const statusMap = new Map([
    ['s1', { running: false, completionUnread: true }],
    ['s2', { running: true, pendingInteraction: { kind: 'approval', key: 'k1' } }],
  ])
  const listSnap = {
    phase: 'ready',
    byId: {
      s1: { id: 's1', retainedBy: { mainView: 0 } },
      s2: { id: 's2', retainedBy: { mainView: 1 } },
    },
  }
  const wsSnap = { archivedSessionIds: [] }
  const sent = []

  const dispose = installNotifySoundEngine({
    sessions: { list: { getSnapshot: () => listSnap, subscribe: () => () => {} } },
    workspaces: { list: { getSnapshot: () => wsSnap, subscribe(fn) { wsListener = fn; return () => { wsListener = null } } } },
    uiSession: { sessionStatus: { getSnapshot: () => statusMap, subscribe(fn) { statusListener = fn; return () => { statusListener = null } } } },
  }, store, {
    isUnfocused: () => unfocused,
    setTaskbarBadge: (count, cancelDemo) => sent.push([count, cancelDemo]),
    sendNotification: () => assert.fail('unexpected desktop notification'),
    playSound: () => assert.fail('unexpected sound'),
  })

  // Default OFF -> zero subscriptions, zero calls.
  assert.equal(statusListener, null)
  assert.equal(wsListener, null)
  assert.deepEqual(sent, [])

  // Turn ON -> subscribes and immediately reports 1 (s1 unread; s2 is focused mainView).
  store.update({ taskbarBadge: true })
  assert.ok(statusListener)
  assert.ok(wsListener)
  assert.deepEqual(sent, [[1, false]])

  // Window blurs -> s2 approval now counts -> 2.
  unfocused = true
  statusListener()
  assert.deepEqual(sent, [[1, false], [2, false]])

  // Archiving s1 drops count back to 1.
  wsSnap.archivedSessionIds = ['s1']
  wsListener()
  assert.deepEqual(sent, [[1, false], [2, false], [1, false]])

  // Turn OFF -> clears badge and drops all listeners.
  store.update({ taskbarBadge: false })
  assert.equal(statusListener, null)
  assert.equal(wsListener, null)
  assert.deepEqual(sent, [[1, false], [2, false], [1, false], [0, false]])

  // Turn ON again then dispose -> clears with cancelDemo = true.
  store.update({ taskbarBadge: true })
  dispose()
  assert.deepEqual(sent.at(-1), [0, true])
})

test('installNotifySoundEngine resolves late-injected uiSession.sessionStatus separately from uiSession (DSH 0.3+)', () => {
  const store = createNotifySoundStore()
  store.update({ taskbarBadge: true })

  let deferredStatusCb = null
  let statusListener = null
  const statusMap = new Map([
    ['s-q', { running: true, completionUnread: false, pendingInteraction: { kind: 'question', key: 'q1' } }],
  ])
  const statusSvc = {
    getSnapshot: () => statusMap,
    subscribe(fn) { statusListener = fn; return () => { statusListener = null } },
  }
  const sent = []
  const ctx = {
    sessions: {
      list: {
        getSnapshot: () => ({ phase: 'ready', byId: { 's-q': { id: 's-q', retainedBy: { mainView: 0 } } } }),
        subscribe: () => () => {},
      },
    },
    inject(deps, cb) {
      // Simulate DSH 0.3: uiSession loads first WITHOUT sessionStatus; uiSession.sessionStatus loads later.
      if (deps.includes('uiSession') && !deps.includes('uiSession.sessionStatus')) {
        cb({ uiSession: {} })
      } else if (deps.includes('uiSession.sessionStatus')) {
        deferredStatusCb = cb
      }
      return () => {}
    },
  }

  const dispose = installNotifySoundEngine(ctx, store, {
    isUnfocused: () => false,
    setTaskbarBadge: (count, cancelDemo) => sent.push([count, cancelDemo]),
  })

  // Before uiSession.sessionStatus registers, count is 0.
  assert.deepEqual(sent, [[0, false]])
  assert.ok(deferredStatusCb, 'must register ctx.inject for uiSession.sessionStatus')

  // Once uiSession.sessionStatus arrives, badge immediately updates to 1 (and subscribes).
  deferredStatusCb({
    get(name) { return name === 'uiSession.sessionStatus' ? statusSvc : undefined },
  })
  assert.ok(statusListener)
  assert.deepEqual(sent, [[0, false], [1, false]])

  // Subsequent completion unread pushes count to 2.
  statusMap.set('s-done', { running: false, completionUnread: true })
  ctx.sessions.list.getSnapshot = () => ({
    phase: 'ready',
    byId: {
      's-q': { id: 's-q', retainedBy: { mainView: 0 } },
      's-done': { id: 's-done', retainedBy: { mainView: 0 } },
    },
  })
  statusListener()
  assert.deepEqual(sent, [[0, false], [1, false], [2, false]])

  dispose()
})

test('HTTP route /plugins/tweakeroo/taskbar-badge validates inputs and supports set/demo/clear', async () => {
  const routes = new Map()
  const webServer = {
    register(def) {
      routes.set(def.path, def)
      return () => routes.delete(def.path)
    },
  }
  const calls = []
  const fakeBadgeSvc = {
    setCount(count, opts) { calls.push(['set', count, Boolean(opts?.cancelDemo)]); return { supported: true, count } },
    runDemo() { calls.push(['demo']); return { supported: true, demoing: true, durationMs: 2700 } },
  }
  registerHttpRoutes(webServer, {
    getSettings: () => ({ clientPrefs: {} }),
    updateSettings: () => ({}),
    taskbarBadgeSvc: fakeBadgeSvc,
  })

  const route = routes.get(TASKBAR_BADGE_ROUTE)
  assert.ok(route)
  assert.equal(route.auth, 'required')

  const invoke = async (body, { ip = '127.0.0.1', host = '127.0.0.1:3080' } = {}) => {
    const req = new EventEmitter()
    req.method = 'POST'
    req.headers = { 'content-type': 'application/json', host }
    req.socket = { remoteAddress: ip }
    let status = 0
    let raw = ''
    const res = new EventEmitter()
    res.writeHead = (s) => { status = s }
    res.end = (chunk) => { raw = String(chunk || ''); res.writableEnded = true }
    const p = route.handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify(body)))
    req.emit('end')
    await p
    return { status, body: JSON.parse(raw) }
  }

  // Reject remote/LAN calls.
  assert.equal((await invoke({ action: 'demo' }, { ip: '192.168.1.9' })).status, 403)
  // Reject invalid counts and actions.
  assert.equal((await invoke({ action: 'set', count: -1 })).status, 400)
  assert.equal((await invoke({ action: 'set', count: 1000 })).status, 400)
  assert.equal((await invoke({ action: 'bogus' })).status, 400)
  // Accept valid demo, set, and clear.
  assert.equal((await invoke({ action: 'demo' })).body.demoing, true)
  assert.equal((await invoke({ action: 'set', count: 3 })).body.count, 3)
  assert.equal((await invoke({ action: 'clear' })).body.count, 0)
  assert.deepEqual(calls, [['demo'], ['set', 3, false], ['set', 0, true]])
})

test('NotifySoundTab renders Taskbar Unread Badge card between Desktop Notifications and Taskbar Flash on Windows Desktop', () => {
  const prevWin = globalThis.window
  const R = {
    ...createFakeReact(),
    useId: () => 'badge-id',
    useLayoutEffect() {},
    useSyncExternalStore: (_sub, get) => get(),
  }
  const ui = createBasicPrimitives(R)
  const store = createNotifySoundStore()
  const NotifySoundTab = createNotifySoundTab(R, ui, store)
  const cleanupLocale = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale: 'zh' }) } })
  try {
    globalThis.window = { __DSH_HOST_PATHS__: {}, navigator: { platform: 'Win32' } }
    const tree = NotifySoundTab()
    const texts = []
    const demoIds = []
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit)
      if (typeof node === 'string') return texts.push(node)
      if (!node || typeof node !== 'object') return
      if (typeof node.type === 'function') return visit(node.type({ ...node.props, children: node.children }))
      if (node.props?.['data-tweakeroo-demo']) demoIds.push(node.props['data-tweakeroo-demo'])
      visit(node.children)
    }
    visit(tree)

    const desktopIdx = texts.indexOf(t('notify.desktop.sectionTitle'))
    const badgeIdx = texts.indexOf(t('notify.badge.title'))
    const flashIdx = texts.indexOf(t('notify.flash.title'))
    assert.ok(desktopIdx >= 0 && badgeIdx > desktopIdx && flashIdx > badgeIdx, 'badge card must sit between Desktop Notifications and Taskbar Flash')
    assert.ok(texts.includes(t('notify.badge.demoBtn')))
    assert.deepEqual(demoIds, ['taskbar-badge'])

    // Hidden on non-Windows.
    texts.length = 0
    demoIds.length = 0
    globalThis.window = { __DSH_HOST_PATHS__: {}, navigator: { platform: 'MacIntel' } }
    visit(NotifySoundTab())
    assert.equal(texts.includes(t('notify.badge.title')), false)
    assert.deepEqual(demoIds, [])
  } finally {
    cleanupLocale()
    if (prevWin === undefined) delete globalThis.window
    else globalThis.window = prevWin
  }
})

test('package.json declares DSH >= 0.3 compatibility and ui-session-status client inject', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.engines?.dsh, '>=0.3.0-rc.1')
  assert.equal(pkg.dsh?.engines?.dsh, '>=0.3.0-rc.1')
  assert.ok(Array.isArray(pkg.dsh?.client?.inject))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session-status'))
})
