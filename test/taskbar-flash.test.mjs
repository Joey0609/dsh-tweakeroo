import test from 'node:test'
import assert from 'node:assert/strict'
import { createNotifySoundStore, installNotifySoundEngine, sendDesktopNotification, supportsTaskbarFlash } from '../src/client/features/notify-sound.js'
import { flashScript } from '../src/host/services/taskbar-flash.js'
import { EventEmitter } from 'node:events'
import { activationScript, createDesktopActivator } from '../src/host/services/desktop-activate.js'
import { registerHttpRoutes } from '../src/host/core/http-router.js'

test('taskbar flashes independently, only on background event transitions', () => {
  const store = createNotifySoundStore()
  let listener, background = true
  const state = new Map([['a', { running: true }]])
  const sessionStatus = {
    getSnapshot: () => state,
    subscribe(fn) { listener = fn; return () => { listener = null } },
  }
  const seen = []
  const dispose = installNotifySoundEngine({ uiSession: { sessionStatus } }, store, {
    isUnfocused: () => background, flashTaskbar: event => seen.push(event),
    sendNotification: () => assert.fail('unexpected notification'), playSound: () => assert.fail('unexpected sound'),
  })
  assert.ok(!listener)
  const emit = (running, kind, key) => {
    state.set('a', { running, pendingInteraction: kind && { kind, key } })
    listener(); listener()
  }
  store.update({ approvalFlash: true })
  emit(true, 'approval', 'p')
  emit(true, 'user-question', 'q')
  emit(false)
  assert.deepEqual(seen, ['approval'])
  store.update({ approvalFlash: false, questionFlash: true, turnCompleteFlash: true })
  emit(true, 'approval', 'p2')
  emit(true, 'user-question', 'q2')
  emit(false)
  background = false
  emit(true, 'user-question', 'q3')
  emit(false)
  assert.deepEqual(seen, ['approval', 'question', 'turnComplete'])
  store.update({ questionFlash: false, turnCompleteFlash: false })
  assert.ok(!listener)
  dispose()
})

test('only main completions alert, while child approvals and questions still notify', () => {
  const store = createNotifySoundStore()
  store.update({ turnCompleteNotify: 'always', turnCompleteFlash: true, soundTurnComplete: 'chime', approvalNotify: 'always', questionNotify: 'always' })
  const byId = Object.fromEntries(['user', 'subagent', 'side'].map(origin => [origin, { origin, running: true }]))
  const statuses = new Map()
  let listChanged, statusChanged, remoteStatus
  const seen = []
  const dispose = installNotifySoundEngine({
    sessions: { list: { getSnapshot: () => ({ byId }), subscribe(fn) { listChanged = fn; return () => {} } } },
    uiSession: { sessionStatus: { getSnapshot: () => statuses, subscribe(fn) { statusChanged = fn; return () => {} } } },
    inject(keys, fn) {
      if (keys.includes('remote')) fn({ remote: { $on(event, cb) { remoteStatus = cb; return () => {} } } })
      return () => {}
    },
  }, store, {
    isUnfocused: () => true, flashTaskbar: e => seen.push(e), playSound: id => seen.push(id),
    sendNotification: n => seen.push(n.sessionId),
  })
  byId.side.running = false
  listChanged()
  statuses.set('subagent', { running: false, pendingInteraction: { kind: 'approval', key: 'a' } })
  statusChanged()
  statuses.set('subagent', { running: false, pendingInteraction: { kind: 'user-question', key: 'q' } })
  statusChanged()
  remoteStatus('subagent', true)
  remoteStatus('subagent', false)
  remoteStatus('removed', true)
  remoteStatus('removed', false)
  assert.deepEqual(seen, ['subagent', 'subagent'])
  remoteStatus('user', false)
  assert.deepEqual(seen.slice(2), ['turnComplete', 'user', 'chime'])
  dispose()
})

test('only Windows Desktop exposes the controls and native requests use numeric process IDs', () => {
  const win = { navigator: { platform: 'Win32' } }
  assert.equal(supportsTaskbarFlash(win), false)
  win.__DSH_HOST_PATHS__ = {}
  assert.equal(supportsTaskbarFlash(win), true)
  win.navigator.platform = 'MacIntel'
  assert.equal(supportsTaskbarFlash(win), false)
  assert.throws(() => flashScript('1; exit'))
  assert.match(flashScript(123), /Get-Process -Id 123\s/)
})

test('clicking a notification focuses the window and opens the main session via injected uiWorkspace', () => {
  const prevNotification = globalThis.Notification
  const prevWindow = globalThis.window
  const created = []
  const opened = []
  let focused = 0

  function FakeNotification(title, options) {
    this.title = title
    this.options = options
    this.closed = false
    this.close = () => { this.closed = true }
    created.push(this)
  }
  FakeNotification.permission = 'granted'
  globalThis.Notification = FakeNotification
  globalThis.window = { focus: () => { focused += 1 }, addEventListener() {}, removeEventListener() {} }

  try {
    const store = createNotifySoundStore()
    store.update({ approvalNotify: 'always', turnCompleteNotify: 'always' })
    const byId = {
      main: { id: 'main', origin: 'user', running: true },
      child: { id: 'child', origin: 'subagent', parentId: 'main', running: false },
    }
    const statuses = new Map()
    let statusChanged
    let attachWorkspace
    const ctx = {
      sessions: { list: { getSnapshot: () => ({ byId }), subscribe: () => () => {} } },
      uiSession: { sessionStatus: { getSnapshot: () => statuses, subscribe(fn) { statusChanged = fn; return () => {} } } },
      inject(keys, fn) {
        if (keys.includes('uiWorkspace')) attachWorkspace = fn
        return () => {}
      },
    }
    const dispose = installNotifySoundEngine(ctx, store, { isUnfocused: () => true })
    assert.equal(typeof attachWorkspace, 'function')
    attachWorkspace({ uiWorkspace: { openSession: (id) => opened.push(id) } })

    statuses.set('child', { running: false, pendingInteraction: { kind: 'approval', key: 'k1' } })
    statusChanged()
    assert.equal(created.length, 1)
    created[0].onclick()
    assert.equal(focused, 1)
    assert.equal(created[0].closed, true)
    assert.deepEqual(opened, ['main'])

    const ok = sendDesktopNotification({
      title: 't',
      body: 'b',
      sessionId: 'direct',
      ctx: { uiWorkspace: { openSession: (id) => opened.push(id) } },
    })
    assert.equal(ok, true)
    created[1].onclick()
    assert.deepEqual(opened, ['main', 'direct'])

    dispose()
  } finally {
    globalThis.Notification = prevNotification
    globalThis.window = prevWindow
  }
})

test('Windows toast click requests native activation even when renderer focus fails; preview has no session', async () => {
  const prevWindow = globalThis.window, prevNotification = globalThis.Notification
  const calls = [], opened = []
  let toast
  globalThis.Notification = class {
    static permission = 'granted'
    constructor() { toast = this }
    close() { this.closed = true }
  }
  globalThis.window = {
    __DSH_HOST_PATHS__: {}, navigator: { platform: 'Win32' }, location: { origin: 'dsh-app://app' },
    focus() { throw new Error('minimized') },
    async fetch(url, init) {
      calls.push([url, init.method, init.body])
      return { ok: true, json: async () => ({ ok:true, requested:true }) }
    },
  }
  try {
    const send = sessionId => sendDesktopNotification({ title:'Test', body:'Hello', sessionId,
      uiWorkspace: { openSession: id => opened.push(id) } })
    send('dismissed'); toast.onclose()
    send('main'); assert.equal(calls.length, 0)
    toast.onclick()
    assert.equal(toast.closed, true)
    send(undefined); toast.onclick()
    assert.deepEqual(opened, ['main'])
    const expected = ['dsh-app://app/plugins/tweakeroo/notification-activate', 'POST', '{}']
    assert.deepEqual(calls, [expected, expected])
    delete globalThis.window.__DSH_HOST_PATHS__
    send('browser'); toast.onclick()
    assert.equal(calls.length, 2)
    assert.deepEqual(opened, ['main','browser'])
  } finally { globalThis.window = prevWindow; globalThis.Notification = prevNotification }
})

test('activation only dispatches the fixed Desktop launch through an authenticated local route', async () => {
  const exe = 'D:\\Program Files\\DeepSeek Harness\\DeepSeek Harness.exe'
  const runtime = { execPath:exe, platform:'win32', versions:{ electron:'44' },
    env:{ ELECTRON_RUN_AS_NODE:'1', NODE_OPTIONS:'--inspect', APPDATA:'AppData', DSH_PRIVATE:'private' } }
  const launched = []
  const launch = (...args) => {
    launched.push(args)
    const child = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => child.emit('spawn'))
    return child
  }
  assert.equal(await createDesktopActivator({ ...runtime, execPath:'D:\\node.exe' },launch)(),false)
  let route
  registerHttpRoutes({ register(r) { if (r.path.endsWith('/notification-activate')) route = r } },
    { activateDesktop:createDesktopActivator(runtime, launch) })
  assert.equal(route.auth, 'required')
  const invoke = async (body, headers = {}) => {
    const req = Object.assign(new EventEmitter(), { method:'POST', socket:{ remoteAddress:'127.0.0.1' },
      headers:{ host:'localhost:1234', 'content-type':'application/json', ...headers } })
    const res = Object.assign(new EventEmitter(), { writeHead(s) { this.code = s }, end(chunk) { this.result = JSON.parse(chunk) } })
    const handled = route.handler(req,res)
    req.emit('data',JSON.stringify(body)); req.emit('end'); await handled
    return [res.code,res.result.requested]
  }
  assert.equal((await invoke({}, { 'x-tweakeroo-lan':'1' }))[0],403)
  assert.equal((await invoke({}, { origin:'https://example.org' }))[0],403)
  assert.equal((await invoke({ exe:'other' }))[0],400)
  assert.equal(launched.length,0)
  assert.deepEqual(await invoke({}),[200,true])
  assert.deepEqual(await invoke({}),[200,false])
  assert.equal(launched.length,1)
  const [path,args,options] = launched[0]
  assert.equal(path,exe)
  assert.deepEqual(args,['dsh://open'])
  assert.equal(options.shell,false)
  assert.deepEqual(options.env,{ APPDATA:'AppData' })
})

test('activationScript validates PID and raises occluded windows; tray-hidden falls back to dsh://open then raises', async () => {
  assert.throws(() => activationScript('1; exit'))
  assert.throws(() => activationScript(0))
  const script = activationScript(4321, 1500)
  assert.match(script, /\$parentPid = 4321\s/)
  assert.match(script, /\$waitMs = 1500\s/)
  assert.match(script, /HWND_TOPMOST/)
  assert.match(script, /HWND_NOTOPMOST/)
  assert.match(script, /WS_EX_TOPMOST/)
  assert.match(script, /AttachThreadInput/)
  assert.match(script, /finally/)

  const exe = 'D:\\Program Files\\DeepSeek Harness\\DeepSeek Harness.exe'
  const runtime = { execPath: exe, platform: 'win32', versions: { electron: '44' }, env: { APPDATA: 'AppData' } }
  const launched = []
  const launch = (...args) => {
    launched.push(args)
    const child = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => child.emit('spawn'))
    return child
  }

  // Case 1: visible/occluded window raised directly -> no extra Electron launch.
  const raises = []
  const activateFocused = createDesktopActivator(runtime, launch, async (wait) => { raises.push(wait); return 'FOCUSED' })
  assert.equal(await activateFocused(), true)
  assert.deepEqual(raises, [0])
  assert.equal(launched.length, 0)

  // Case 2: tray-hidden -> launches dsh://open then polls up to 1500ms to bring it to front.
  const seq = ['HIDDEN', 'FOCUSED']
  const trayRaises = []
  const activateTray = createDesktopActivator(runtime, launch, async (wait) => { trayRaises.push(wait); return seq.shift() })
  assert.equal(await activateTray(), true)
  assert.deepEqual(trayRaises, [0, 1500])
  assert.equal(launched.length, 1)
  assert.deepEqual(launched[0][1], ['dsh://open'])
})
