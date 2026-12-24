import test from 'node:test'
import assert from 'node:assert/strict'
import { createNotifySoundStore, installNotifySoundEngine, sendDesktopNotification, supportsTaskbarFlash } from '../src/client/features/notify-sound.js'
import { flashScript } from '../src/host/services/taskbar-flash.js'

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
