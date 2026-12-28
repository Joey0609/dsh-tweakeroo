import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ARCHIVE_CLEANER_ROUTE,
  PASTE_DOCK_ROUTE,
  TEMP_WORKSPACE_ROUTE,
  apply as applyHost,
} from '../lib/index.js'
import { createPasteDockService, detectPasteExtension } from '../src/host/services/paste-dock.js'
import { expandEntryIntoDraft, resolveDraftClearAction } from '../src/client/features/composer/paste-dock.js'
import { useLocaleRevision } from '../src/client/core/i18n.js'
import { createHostSyncedStorage } from '../src/client/core/host-pref-sync.js'
import { createFakeReact, createMemoryStorage, loadClientModule, makeSession, makeWorkspace } from './helpers.mjs'

const {
  WORKSPACE_VIEW_STORAGE_KEY,
  TWEAKEROO_SETTINGS_STORAGE_KEY,
  TWEAKEROO_PINNED_WORKSPACES_KEY,
  createSettingsStore,
  createPinnedWorkspacesStore,
  installWorkspaceRecencySort,
  parseWorkspaceViewState,
  sortWorkspacesByRecency,
  applyPinnedWorkspaceOrder,
  startTempWorkspaceSession,
  installTempWorkspaceButton,
  isTempWorkspaceSessionRow,
  rememberTempWorkspaceRoot,
  VIRTUAL_TEMP_WORKSPACE_ID,
  parseSmoothStreamSettings,
  createSmoothStreamStore,
  advanceRevealCount,
  installSmoothStreamEngine,
  parsePasteDockSettings,
  shouldInterceptPaste,
  formatPasteBadge,
  parseEffortSliderSettings,
  createEffortSliderStore,
  resolveEffortColor,
  resolveEffortIndex,
  effortIndexFromRatio,
  installEffortSliderEngine,
  playNotificationSound,
} = loadClientModule()

test('applyPinnedWorkspaceOrder pins workspaces to the top in pin order', () => {
  const items = [
    makeWorkspace('ws-1', 'F:/1', []),
    makeWorkspace('ws-2', 'F:/2', []),
    makeWorkspace('ws-3', 'F:/3', []),
  ]
  const ordered = applyPinnedWorkspaceOrder(items, ['ws-3', 'ws-1'])
  assert.deepEqual(ordered.map(w => w.workspaceId), ['ws-3', 'ws-1', 'ws-2'])
  assert.equal(applyPinnedWorkspaceOrder(items, []), items)
})

test('sortWorkspacesByRecency sorts active workspaces by latest session and sinks empty ones', () => {
  const items = [
    makeWorkspace('ws-old', 'F:/old', ['s1']),
    makeWorkspace('ws-empty', 'F:/empty', []),
    makeWorkspace('ws-new', 'F:/new', ['s2', 's3']),
    makeWorkspace('ws-mid', 'F:/mid', ['s4']),
  ]
  const sessionList = {
    byId: {
      s1: makeSession('s1', 100),
      s2: makeSession('s2', 200),
      s3: makeSession('s3', 500),
      s4: makeSession('s4', 300),
    },
  }

  const sorted = sortWorkspacesByRecency(items, sessionList, [], {
    orderBy: 'updated',
    groupBy: 'workspace',
    archivedFilter: 'default',
  })

  assert.deepEqual(sorted.map(w => w.workspaceId), ['ws-new', 'ws-mid', 'ws-old', 'ws-empty'])
})

test('sortWorkspacesByRecency preserves original order in manual mode and supports tree bubbling', () => {
  const items = [
    makeWorkspace('ws-parent', 'F:/Projects', ['s-parent']),
    makeWorkspace('ws-other', 'F:/Other', ['s-other']),
    makeWorkspace('ws-child', 'F:/Projects/sub', ['s-child']),
  ]
  const sessionList = {
    byId: {
      's-parent': makeSession('s-parent', 100),
      's-other': makeSession('s-other', 300),
      's-child': makeSession('s-child', 600),
    },
  }

  assert.equal(
    sortWorkspacesByRecency(items, sessionList, [], { orderBy: 'manual', groupBy: 'workspace', archivedFilter: 'default' }),
    items,
  )

  const treeSorted = sortWorkspacesByRecency(items, sessionList, [], {
    orderBy: 'updated',
    groupBy: 'workspace-tree',
    archivedFilter: 'default',
  })
  assert.deepEqual(treeSorted.map(w => w.workspaceId), ['ws-parent', 'ws-child', 'ws-other'])
})

test('workspace tree index respects path boundaries, root, moved folders and repeated reads', () => {
  const view = { groupBy: 'workspace-tree', orderBy: 'updated' }
  const settings = { workspaceRecentSort: true }
  const items = [makeWorkspace('other', 'C:/app', ['a']), makeWorkspace('root', 'C:\\apps\\', []),
    makeWorkspace('child', 'C:/apps/sub', ['b']), makeWorkspace('posix', '/', [])]
  let reads = 0
  const raw = { items }
  const sessions = { byId: { a: makeSession('a', 100), b: makeSession('b', 200) } }
  const subscribe = () => () => {}
  const list = { getSnapshot: () => raw, subscribe }
  let notify
  const stop = installWorkspaceRecencySort({ workspaces: { list }, sessions: { list: {
    getSnapshot: () => sessions, subscribe(fn) { notify = fn; return () => {} },
  } } }, { getSnapshot: () => settings, subscribe }, null, { localStorage: { getItem: () => JSON.stringify(view) } })
  const order = () => list.getSnapshot().items.map(x => x.workspaceId)
  try {
    Object.defineProperty(items[0], 'sessionIds', { get() { reads++; return ['a'] } })
    assert.deepEqual(order(), ['root', 'child', 'other', 'posix'])
    const before = reads
    order()
    assert.equal(reads, before)
    const previous = list.getSnapshot()
    sessions.byId.b.updatedAt = 201
    notify()
    assert.equal(list.getSnapshot(), previous, 'unchanged order should reuse its snapshot after a session update')
    sessions.byId.a.updatedAt = 300
    notify()
    assert.deepEqual(order(), ['other', 'root', 'child', 'posix'])
    items[2].path = '/moved/sub'
    notify()
    assert.deepEqual(order(), ['other', 'child', 'posix', 'root'])
  } finally { stop() }
})

test('workspace appearance changes do not invalidate the order or notify sidebar listeners', async t => {
  const settings = createSettingsStore({ __isHostSynced: true }, {})
  settings.setSetting('workspaceRecentSort', true)
  const raw = { items: [makeWorkspace('a', '/a', ['one']), makeWorkspace('b', '/b', ['two'])] }
  const snapshot = { byId: { one: makeSession('one', 100), two: makeSession('two', 200) } }
  let scans = 0
  Object.defineProperty(raw.items[0], 'sessionIds', { get() { scans++; return ['one'] } })
  const subscribe = () => () => {}
  const list = { getSnapshot: () => raw, subscribe }
  const sessions = { list: { getSnapshot: () => snapshot, subscribe } }
  const stop = installWorkspaceRecencySort({ workspaces: { list }, sessions }, settings)
  t.after(() => { stop(); settings.dispose() })
  await new Promise(resolve => setTimeout(resolve, 0)) // initial mount notification
  let notifications = 0
  list.subscribe(() => { notifications++ })
  const ordered = list.getSnapshot()
  const before = scans
  assert.ok(before > 0)
  settings.setWorkspaceAppearance({ a: { color: '#eb6460' } })
  settings.setWorkspaceAppearance({ a: { color: '#5082ef', icon: '🦉' } }, ['🦉'])
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(list.getSnapshot(), ordered)
  assert.equal(notifications, 0)
  assert.equal(scans, before)
  settings.setSetting('workspaceRunningFirst', true)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(notifications, 1)
  list.getSnapshot()
  assert.ok(scans > before)
})

test('running priority follows explicit pins, preserves group order and restores after the last run', async () => {
  const ids = ['idle', 'old', 'new', 'pin']
  const raw = { items: ids.map(id => makeWorkspace(id, `/${id}`, id === 'old' ? [id, 'extra'] : [id])) }
  const byId = Object.fromEntries([...ids, 'extra'].map((id, i) => [id, makeSession(id, [900, 100, 500, 200, 50][i])]))
  byId.old.running = byId.extra.running = byId.new.running = true
  const { storage, proto } = createMemoryStorage()
  const settings = createSettingsStore(storage, {})
  const pins = createPinnedWorkspacesStore(storage, {})
  const list = { listeners: new Set(), getSnapshot: () => raw, subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) } }
  let changed
  const sessions = { list: { getSnapshot: () => ({ byId }), subscribe(fn) { changed = fn; return () => { changed = null } } } }
  const stop = installWorkspaceRecencySort({ workspaces: { list }, sessions }, settings, pins, { localStorage: storage, storageProto: proto, window: {} })
  const order = () => list.getSnapshot().items.map(w => w.workspaceId)
  try {
    settings.setSetting('workspaceRunningFirst', true)
    assert.deepEqual(order(), ['old', 'new', 'idle', 'pin'])
    settings.setSetting('workspaceRecentSort', true)
    assert.deepEqual(order(), ['new', 'old', 'idle', 'pin'])
    settings.setSetting('workspacePinButton', true)
    pins.togglePin('pin')
    assert.deepEqual(order(), ['pin', 'new', 'old', 'idle'])
    storage.setItem(WORKSPACE_VIEW_STORAGE_KEY, JSON.stringify({ orderBy: 'manual' }))
    byId.old.running = false
    assert.deepEqual(order(), ['pin', 'old', 'new', 'idle'])
    await new Promise(resolve => setTimeout(resolve, 15))
    let notified = false
    const off = list.subscribe(() => { notified = true })
    byId.extra.running = byId.new.running = false
    changed()
    await new Promise(resolve => setTimeout(resolve, 460))
    assert.equal(notified, true)
    off()
    assert.deepEqual(order(), ['pin', 'idle', 'old', 'new'])
    assert.deepEqual(raw.items.map(w => w.workspaceId), ids)
    assert.deepEqual([...pins.getSnapshot()], ['pin'])
  } finally { stop() }
  assert.equal(changed, null)
})

test('running priority bubbles to ancestors and ignores archives, side sessions and subagents', () => {
  const items = [makeWorkspace('other', '/other', ['a', 'b', 'c']), makeWorkspace('root', '/root', []), makeWorkspace('child', '/root/sub', ['d'])]
  const byId = Object.fromEntries(['a','b','c','d'].map(id => [id, { id, running: true }]))
  byId.b.origin = 'side'
  byId.c.origin = 'subagent'
  const view = { orderBy: 'manual', groupBy: 'workspace-tree', archivedFilter: 'show' }
  const sorted = sortWorkspacesByRecency(items, { byId }, ['a'], view, { workspaceRunningFirst: true })
  assert.deepEqual(sorted.map(w => w.workspaceId), ['root', 'child', 'other'])
})

test('installWorkspaceRecencySort responds live to settings toggle and orderBy changes', async () => {
  const wsListeners = new Set()
  const rawWsSnapshot = {
    items: [
      makeWorkspace('ws-a', 'F:/a', ['s1']),
      makeWorkspace('ws-b', 'F:/b', ['s2']),
    ],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    state: 'idle',
    phase: 'ready',
    error: null,
  }
  const workspaceList = {
    listeners: wsListeners,
    getSnapshot() { return rawWsSnapshot },
    subscribe(fn) {
      wsListeners.add(fn)
      return () => wsListeners.delete(fn)
    },
  }

  const sessionListeners = new Set()
  const sessionList = {
    getSnapshot() {
      return {
        ids: ['s1', 's2'],
        byId: {
          s1: makeSession('s1', 100),
          s2: makeSession('s2', 500),
        },
      }
    },
    subscribe(fn) {
      sessionListeners.add(fn)
      return () => sessionListeners.delete(fn)
    },
  }

  const { storage, proto, map } = createMemoryStorage()
  const settingsStore = createSettingsStore(storage, {})
  const pinnedStore = createPinnedWorkspacesStore(storage, {})

  let notifications = 0
  workspaceList.subscribe(() => { notifications += 1 })

  const ctx = {
    workspaces: { list: workspaceList },
    sessions: { list: sessionList },
  }

  const origGetSnapshot = workspaceList.getSnapshot
  const dispose = installWorkspaceRecencySort(ctx, settingsStore, pinnedStore, {
    localStorage: storage,
    storageProto: proto,
    window: {},
  })

  // Default OFF: plugin does NOT even wrap workspaceList.getSnapshot (zero-cost idle)!
  assert.equal(workspaceList.getSnapshot, origGetSnapshot)
  assert.equal(workspaceList.getSnapshot(), rawWsSnapshot)
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-a', 'ws-b'])

  // Turn ON workspaceRecentSort: ws-b now sorts first and snapshots stay referentially stable.
  settingsStore.setSetting('workspaceRecentSort', true)
  await new Promise(resolve => setTimeout(resolve, 15))
  const snap1 = workspaceList.getSnapshot()
  const snap2 = workspaceList.getSnapshot()
  assert.equal(snap1, snap2)
  assert.deepEqual(snap1.items.map(w => w.workspaceId), ['ws-b', 'ws-a'])

  // Turn ON workspacePinButton and pin ws-a: ws-a floats above ws-b.
  settingsStore.setSetting('workspacePinButton', true)
  pinnedStore.togglePin('ws-a')
  assert.deepEqual(JSON.parse(map.get(TWEAKEROO_PINNED_WORKSPACES_KEY)), ['ws-a'])
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-a', 'ws-b'])

  // Disabling workspacePinButton stops applying pinned order while preserving saved pins.
  settingsStore.setSetting('workspacePinButton', false)
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-b', 'ws-a'])

  // Re-enabling workspacePinButton restores pinned ws-a to top, then unpin it.
  settingsStore.setSetting('workspacePinButton', true)
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-a', 'ws-b'])
  pinnedStore.togglePin('ws-a')
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-b', 'ws-a'])

  // Turn OFF both toggles: immediately unpatches workspaceList.getSnapshot back to original!
  settingsStore.setSetting('workspacePinButton', false)
  settingsStore.setSetting('workspaceRecentSort', false)
  assert.equal(JSON.parse(map.get(TWEAKEROO_SETTINGS_STORAGE_KEY)).workspaceRecentSort, false)
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.equal(workspaceList.getSnapshot, origGetSnapshot)
  assert.equal(workspaceList.getSnapshot(), rawWsSnapshot)
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-a', 'ws-b'])

  // Toggle ON again: immediately sorts again.
  settingsStore.setSetting('workspaceRecentSort', true)
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual(workspaceList.getSnapshot().items.map(w => w.workspaceId), ['ws-b', 'ws-a'])

  // Manual mode in sidebar overrides recency sort even while tweak is enabled.
  storage.setItem(WORKSPACE_VIEW_STORAGE_KEY, JSON.stringify({ orderBy: 'manual' }))
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.equal(workspaceList.getSnapshot(), rawWsSnapshot)

  dispose()
  pinnedStore.dispose()
  settingsStore.dispose()
})

test('temp workspace allocates isolated folder and starts ungrouped session without workspaceId', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-tempws-'))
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
    }, { dshHome: tempHome, settingsPath: join(tempHome, 'tweakeroo.json') })

    assert.ok(routes.has(TEMP_WORKSPACE_ROUTE))
    assert.ok(routes.has(ARCHIVE_CLEANER_ROUTE))

    // Simulate client calling startTempWorkspaceSession -> POST /temp-workspace -> sessions.create({ cwd })
    const createdArgs = []
    const openedIds = []
    const fakeFetch = async (url, init) => {
      assert.ok(url.endsWith(TEMP_WORKSPACE_ROUTE))
      const req = new EventEmitter()
      req.method = init.method
      req.headers = { 'content-type': 'application/json' }
      let body = ''
      const p = routes.get(TEMP_WORKSPACE_ROUTE).handler(req, { writeHead() {}, end(d) { body = d } })
      if (init.body) req.emit('data', Buffer.from(init.body))
      req.emit('end')
      await p
      return { ok: true, json: async () => JSON.parse(body) }
    }
    const fakeCtx = {
      sessions: {
        async create(arg) {
          createdArgs.push(arg)
          return 'session-temp-1'
        },
      },
      uiWorkspace: {
        openSession(id) { openedIds.push(id) },
      },
    }

    const res = await startTempWorkspaceSession(fakeCtx, fakeFetch, { location: { origin: 'http://127.0.0.1:3000' } })
    assert.equal(res.sessionId, 'session-temp-1')
    assert.ok(existsSync(res.cwd))
    assert.equal(createdArgs.length, 1)
    assert.equal(createdArgs[0].cwd, res.cwd)
    assert.equal('workspaceId' in createdArgs[0], false)
    assert.deepEqual(openedIds, ['session-temp-1'])

    // Test custom temp directory + reset back to default.
    const customRoot = join(tempHome, 'my-custom-temp')
    const setReq = new EventEmitter()
    setReq.method = 'POST'
    setReq.socket = { remoteAddress: '127.0.0.1' }
    setReq.headers = { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' }
    let setBody = ''
    const setP = routes.get(TEMP_WORKSPACE_ROUTE).handler(setReq, { writeHead() {}, end(d) { setBody = d } })
    setReq.emit('data', Buffer.from(JSON.stringify({ action: 'set-dir', dir: customRoot })))
    setReq.emit('end')
    await setP
    assert.equal(JSON.parse(setBody).rootDir, customRoot)

    const allocReq = new EventEmitter()
    allocReq.method = 'POST'
    allocReq.headers = { 'content-type': 'application/json' }
    let allocBody = ''
    const allocP = routes.get(TEMP_WORKSPACE_ROUTE).handler(allocReq, { writeHead() {}, end(d) { allocBody = d } })
    allocReq.emit('data', Buffer.from('{}'))
    allocReq.emit('end')
    await allocP
    assert.ok(JSON.parse(allocBody).cwd.startsWith(customRoot))

    const resetReq = new EventEmitter()
    resetReq.method = 'POST'
    resetReq.socket = { remoteAddress: '127.0.0.1' }
    resetReq.headers = { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' }
    let resetBody = ''
    const resetP = routes.get(TEMP_WORKSPACE_ROUTE).handler(resetReq, { writeHead() {}, end(d) { resetBody = d } })
    resetReq.emit('data', Buffer.from(JSON.stringify({ action: 'reset-dir' })))
    resetReq.emit('end')
    await resetP
    const resetParsed = JSON.parse(resetBody)
    assert.equal(resetParsed.customDir, '')
    assert.equal(resetParsed.rootDir, resetParsed.defaultRootDir)
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('temp workspace reuses existing blank temp session and ensures its folder exists without scanning disk', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-tempws-reuse-'))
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
    }, { dshHome: tempHome, settingsPath: join(tempHome, 'tweakeroo.json') })

    const tempRoot = join(tempHome, 'tweakeroo', 'temp-workspaces')
    const blankDir = join(tempRoot, 'chat-blank')
    const usedDir = join(tempRoot, 'chat-used')
    mkdirSync(blankDir, { recursive: true })
    mkdirSync(usedDir, { recursive: true })

    const postRequests = []
    const postTempWorkspace = async (_url, init) => {
      const req = new EventEmitter()
      req.method = init.method
      req.headers = { 'content-type': 'application/json' }
      let status = 200
      let body = ''
      postRequests.push(init.body ? JSON.parse(init.body) : {})
      const p = routes.get(TEMP_WORKSPACE_ROUTE).handler(req, {
        writeHead(code) { status = code },
        end(d) { body = d },
      })
      if (init.body) req.emit('data', Buffer.from(init.body))
      req.emit('end')
      await p
      return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(body) }
    }

    let createdCount = 0
    const openedIds = []
    const sessionsById = {
      'temp-used': { id: 'temp-used', cwd: usedDir, blank: false, updatedAt: 300 },
      'temp-archived': { id: 'temp-archived', cwd: join(tempRoot, 'chat-arch'), blank: true, updatedAt: 400 },
      'temp-subagent': { id: 'temp-subagent', cwd: join(tempRoot, 'chat-sub'), blank: true, origin: 'subagent', updatedAt: 500 },
      'temp-side': { id: 'temp-side', cwd: join(tempRoot, 'chat-side'), blank: true, origin: 'side', updatedAt: 600 },
      'temp-owned': { id: 'temp-owned', cwd: join(tempRoot, 'chat-owned'), blank: true, updatedAt: 700 },
      'temp-blank': { id: 'temp-blank', cwd: blankDir, blank: true, updatedAt: 200 },
    }
    const ctxWithBlank = {
      sessions: {
        list: { getSnapshot: () => ({ byId: sessionsById }) },
        async create() { createdCount += 1; return 'should-not-create' },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({
            items: [{ workspaceId: 'ws-real', title: 'Real', sessionIds: ['temp-owned'] }],
            archivedSessionIds: ['temp-archived'],
          }),
        },
      },
      uiWorkspace: {
        openSession(id) { openedIds.push(id) },
      },
    }

    // Case 1: reusable blank session whose directory already exists on disk.
    const reusedExisting = await startTempWorkspaceSession(
      ctxWithBlank,
      postTempWorkspace,
      { location: { origin: 'http://127.0.0.1:3000' } },
    )
    assert.equal(reusedExisting.sessionId, 'temp-blank')
    assert.equal(reusedExisting.cwd, blankDir)
    assert.equal(reusedExisting.reused, true)
    assert.equal(reusedExisting.createdDir, false)
    assert.equal(createdCount, 0)
    assert.deepEqual(openedIds, ['temp-blank'])
    assert.deepEqual(postRequests, [{ action: 'ensure-dir', dir: blankDir }])

    // Case 2: reusable blank session whose directory was deleted from disk -> recreated before opening.
    rmSync(blankDir, { recursive: true, force: true })
    assert.equal(existsSync(blankDir), false)
    const reusedRecreated = await startTempWorkspaceSession(
      ctxWithBlank,
      postTempWorkspace,
      { location: { origin: 'http://127.0.0.1:3000' } },
    )
    assert.equal(reusedRecreated.sessionId, 'temp-blank')
    assert.equal(reusedRecreated.cwd, blankDir)
    assert.equal(reusedRecreated.reused, true)
    assert.equal(reusedRecreated.createdDir, true)
    assert.equal(existsSync(blankDir), true)
    assert.equal(createdCount, 0)

    // Case 3: no eligible blank temp session -> allocates a fresh directory without scanning disk.
    delete sessionsById['temp-blank']
    const createdArgs = []
    const ctxNoBlank = {
      sessions: {
        list: { getSnapshot: () => ({ byId: sessionsById }) },
        async create(arg) { createdArgs.push(arg); return 'session-fresh-1' },
      },
      workspaces: ctxWithBlank.workspaces,
      uiWorkspace: {
        openSession(id) { openedIds.push(id) },
      },
    }
    const freshRes = await startTempWorkspaceSession(
      ctxNoBlank,
      postTempWorkspace,
      { location: { origin: 'http://127.0.0.1:3000' } },
    )
    assert.equal(freshRes.sessionId, 'session-fresh-1')
    assert.equal(freshRes.reused, false)
    assert.equal(createdArgs.length, 1)
    assert.equal(createdArgs[0].cwd, freshRes.cwd)
    assert.ok(existsSync(freshRes.cwd))

    // Security: ensure-dir refuses paths outside managed temp roots.
    const outsideDir = join(tempHome, 'outside-dir')
    const outsideRes = await postTempWorkspace('', {
      method: 'POST',
      body: JSON.stringify({ action: 'ensure-dir', dir: outsideDir }),
    })
    assert.equal(outsideRes.status, 400)
    assert.equal((await outsideRes.json()).ok, false)
    assert.equal(existsSync(outsideDir), false)
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('built-in smooth-stream engine defaults to OFF (no slot swap) and wraps assistant-step when enabled', () => {
  assert.equal(parseSmoothStreamSettings(null).enabled, false)
  assert.ok(advanceRevealCount(0, 100, 16, 'balanced') > 0)
  assert.equal(advanceRevealCount(100, 100, 16, 'balanced'), 100)

  const { storage } = createMemoryStorage()
  const smoothStore = createSmoothStreamStore(storage, {})
  const originalAssistant = () => 'builtin'
  const entry = { options: { key: 'assistant-step' }, component: originalAssistant }
  const slots = {
    inject(_name, cb) { return cb() },
    entries() { return [entry] },
  }
  const dispose = installSmoothStreamEngine({ slots }, smoothStore)

  // Default OFF: built-in component is untouched.
  assert.equal(entry.component, originalAssistant)

  // Enable: wraps built-in component in-place.
  smoothStore.update({ enabled: true, preset: 'silky' })
  assert.notEqual(entry.component, originalAssistant)

  // Disable: restores original component immediately.
  smoothStore.update({ enabled: false })
  assert.equal(entry.component, originalAssistant)

  dispose()
  smoothStore.dispose()
})

test('paste-dock host service saves/reads/updates/deletes pastes/*.txt safely and client respects thresholds', () => {
  const defaults = parsePasteDockSettings(null)
  assert.equal(defaults.enabled, false)
  assert.equal(shouldInterceptPaste('x'.repeat(1000), defaults), false)

  const enabledCfg = { ...defaults, enabled: true, minChars: 100, minLines: 5 }
  assert.equal(shouldInterceptPaste('short', enabledCfg), false)
  assert.equal(shouldInterceptPaste('x'.repeat(120), enabledCfg), true)
  assert.equal(shouldInterceptPaste('a\nb\nc\nd\ne', enabledCfg), true)

  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-paste-'))
  try {
    const svc = createPasteDockService(tempDir)
    const wsDir = join(tempDir, 'ws')
    mkdirSync(wsDir, { recursive: true })

    const saved = svc.save({ text: '第一行标题预览\nline2\nline3', cwd: wsDir })
    assert.ok(saved.filename.startsWith('paste-') && saved.filename.endsWith('.txt'))
    assert.equal(saved.filePath, join(tempDir, 'tweakeroo', 'paste', saved.filename))
    assert.equal(saved.relPath, saved.filePath)
    assert.equal(saved.title, '第一行标题预览')
    assert.equal(saved.lines, 3)
    assert.equal(existsSync(join(wsDir, 'pastes')), false, 'must not pollute project workspace')
    assert.equal(formatPasteBadge(saved, 'at-path'), `@${saved.filePath}`)
    assert.equal(formatPasteBadge(saved, 'bracket'), `[paste: ${saved.filename} (3L)]`)
    assert.ok(existsSync(saved.filePath))

    const readBack = svc.read(saved.filePath)
    assert.equal(readBack.text, '第一行标题预览\nline2\nline3')

    const updated = svc.update(saved.filePath, 'updated text')
    assert.equal(updated.chars, 12)
    assert.equal(svc.read(saved.filePath).text, 'updated text')

    // Reject path outside pastes/*.txt
    assert.throws(() => svc.read(join(tempDir, 'other.txt')))

    // Auto-detect extension when saving structured/code text
    assert.equal(detectPasteExtension('<!DOCTYPE html><html><body>hi</body></html>'), 'html')
    assert.equal(detectPasteExtension('<div class="a"><p>hello</p></div>'), 'html')
    assert.equal(detectPasteExtension('{"a": 1, "b": [true, false]}'), 'json')
    assert.equal(detectPasteExtension('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'), 'svg')
    assert.equal(detectPasteExtension('def greet(name):\n    return f"hi {name}"'), 'py')
    assert.equal(detectPasteExtension('export interface User { id: string; name: string }'), 'ts')
    assert.equal(detectPasteExtension('import x from "./x.js"\nexport const y = 1'), 'js')
    assert.equal(detectPasteExtension('SELECT id, name FROM users WHERE active = 1;'), 'sql')
    assert.equal(detectPasteExtension('.card {\n  color: red;\n  padding: 8px;\n}'), 'css')
    assert.equal(detectPasteExtension('# Title\n\n- item 1\n- item 2\n'), 'md')
    assert.equal(detectPasteExtension('这是一段普通纯文本，没有明显的代码或标记特征。'), 'txt')

    const htmlSaved = svc.save({ text: '<!DOCTYPE html><html><body>Hello</body></html>' })
    assert.equal(htmlSaved.ext, 'html')
    assert.ok(htmlSaved.filename.endsWith('.html'))
    assert.ok(existsSync(htmlSaved.filePath))
    assert.equal(svc.read(htmlSaved.filePath).ext, 'html')
    svc.remove(htmlSaved.filePath)
    assert.equal(existsSync(htmlSaved.filePath), false)

    svc.remove(saved.filePath)
    assert.equal(existsSync(saved.filePath), false)
    // Bug 6: updating a deleted file must fail with 'paste file not found' and not recreate an orphan
    assert.throws(() => svc.update(saved.filePath, 'resurrect'), /paste file not found/)
    assert.equal(existsSync(saved.filePath), false)
    assert.equal(PASTE_DOCK_ROUTE, '/plugins/tweakeroo/paste-dock')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
})

test('effort-slider defaults to OFF (no slot swap), supports mosaic/neon/aurora styles, and keeps Off gray', () => {
  assert.deepEqual(parseEffortSliderSettings(null), {
    enabled: false,
    style: 'codex',
    knobShape: 'pill',
    accent: 'violet',
    starfield: true,
  })
  assert.deepEqual(
    parseEffortSliderSettings(JSON.stringify({ enabled: true, style: 'aurora', knobShape: 'diamond', accent: 'cyan', starfield: false })),
    { enabled: true, style: 'aurora', knobShape: 'diamond', accent: 'cyan', starfield: false },
  )
  assert.equal(resolveEffortColor('off', 0), null)
  assert.equal(resolveEffortColor('low', 0.2), '#4f46e5')
  assert.equal(resolveEffortColor('medium', 0.5), '#7c3aed')
  assert.equal(resolveEffortColor('high', 0.9), '#a855f7')
  assert.equal(resolveEffortIndex(['off', 'low', 'medium', 'high'], 'medium'), 2)
  assert.equal(effortIndexFromRatio(['off', 'low', 'medium', 'high'], 0.95), 3)

  const { storage } = createMemoryStorage()
  const effortStore = createEffortSliderStore(storage, {})
  const originalModelSelect = () => 'model-select'
  const entry = { component: originalModelSelect }
  const slots = {
    inject(_name, cb) { return cb() },
    entries() { return [entry] },
  }
  const dispose = installEffortSliderEngine({ slots }, effortStore)

  // Default OFF: untouched.
  assert.equal(entry.component, originalModelSelect)

  // Enable: wraps conversation.input.model in-place.
  effortStore.update({ enabled: true })
  assert.notEqual(entry.component, originalModelSelect)

  // Disable: restores original component.
  effortStore.update({ enabled: false })
  assert.equal(entry.component, originalModelSelect)

  dispose()
  effortStore.dispose()
})

test('temp workspace unlocks ConversationContent and ComposerBar instead of forcing workspace selection', () => {
  const settingsStore = createSettingsStore(undefined)
  const originalContent = (props) => props
  const originalComposer = (props) => props
  const contentFactory = { component: originalContent }
  const composerEntry = { component: originalComposer }

  const sessionsById = {
    'temp-1': { id: 'temp-1', cwd: 'C:\\Users\\demo\\.dsh\\tweakeroo\\temp-workspaces\\chat-1', blank: true },
    'temp-custom': { id: 'temp-custom', cwd: 'D:\\my-temp\\chat-2', blank: true },
    'real-1': { id: 'real-1', cwd: 'F:\\Projects\\app', blank: true },
  }
  const fakeCtx = {
    get(key) {
      if (key === 'slots') {
        return {
          _core: { factory: (name) => (name === 'conversation.content' ? contentFactory : undefined) },
          entries: (name) => (name === 'conversation.composer.bar' ? [composerEntry] : []),
        }
      }
      if (key === 'sessions') {
        return { list: { getSnapshot: () => ({ byId: sessionsById }) } }
      }
      return undefined
    },
  }

  const dispose = installTempWorkspaceButton(fakeCtx, settingsStore)

  // Default OFF: zero slot swaps
  assert.equal(contentFactory.component, originalContent)
  assert.equal(composerEntry.component, originalComposer)

  // Enable tempWorkspaceSession: wraps both conversation.content and conversation.composer.bar
  settingsStore.setSetting('tempWorkspaceSession', true)
  assert.notEqual(contentFactory.component, originalContent)
  assert.notEqual(composerEntry.component, originalComposer)

  // Render wrapped ConversationContent for temp-1 -> useWorkspaces includes virtual temp workspace
  const rawWorkspaces = {
    phase: 'ready',
    items: [{ workspaceId: 'ws-real', title: 'Projects', sessionIds: ['real-1'] }],
  }
  const renderedTemp = contentFactory.component({
    sessionId: 'temp-1',
    useWorkspaces: (sel) => sel(rawWorkspaces),
    useSessions: (sel) => sel({ byId: sessionsById }),
  })
  const wsForTemp = renderedTemp.props.useWorkspaces((s) => s)
  const owned = wsForTemp.items.find((w) => w.sessionIds.includes('temp-1'))
  assert.ok(owned, 'temp session must resolve a virtual workspace so chipTitle is defined and inert=false')
  assert.equal(owned.workspaceId, VIRTUAL_TEMP_WORKSPACE_ID)

  // Custom root dir also recognized after rememberTempWorkspaceRoot
  rememberTempWorkspaceRoot('D:\\my-temp')
  assert.equal(isTempWorkspaceSessionRow(sessionsById['temp-custom'], 'temp-custom'), true)

  // Real workspace session is untouched (returns exact rawWorkspaces reference)
  const renderedReal = contentFactory.component({
    sessionId: 'real-1',
    useWorkspaces: (sel) => sel(rawWorkspaces),
    useSessions: (sel) => sel({ byId: sessionsById }),
  })
  assert.equal(renderedReal.props.useWorkspaces((s) => s), rawWorkspaces)

  // ComposerBar backstop strips disabled + onRequestWorkspace for temp sessions
  const renderedBar = composerEntry.component({
    sessionId: 'temp-1',
    disabled: true,
    workspacePickerOpen: true,
    onRequestWorkspace: () => {},
  })
  assert.equal(renderedBar.props.disabled, false)
  assert.equal(renderedBar.props.onRequestWorkspace, undefined)

  // Disable tempWorkspaceSession -> restores original components immediately
  settingsStore.setSetting('tempWorkspaceSession', false)
  assert.equal(contentFactory.component, originalContent)
  assert.equal(composerEntry.component, originalComposer)

  dispose()
  settingsStore.dispose()
})

test('playNotificationSound awaits suspended AudioContext.resume() before scheduling tones', async () => {
  const events = []
  const origWindow = globalThis.window
  let state = 'suspended'
  class FakeAudioContext {
    get state() { return state }
    get currentTime() { return state === 'running' ? 1.5 : 0 }
    resume() {
      events.push('resume-called')
      return Promise.resolve().then(() => {
        state = 'running'
        events.push('resumed')
      })
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        start(t) { events.push(`osc-start:${t.toFixed(3)}`) },
        stop() {},
      }
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      }
    }
    get destination() { return {} }
  }

  globalThis.window = { AudioContext: FakeAudioContext, location: { origin: 'http://localhost:3000' } }
  try {
    const ok = playNotificationSound('droplet', 0.8)
    assert.equal(ok, true)
    assert.deepEqual(events, ['resume-called'], 'must NOT schedule oscillator before resume() resolves')
    await new Promise((r) => setTimeout(r, 10))
    assert.deepEqual(events, ['resume-called', 'resumed', 'osc-start:1.515'])
  } finally {
    globalThis.window = origWindow
  }
})

test('paste-dock uses 【字段N】 placeholder and expands to inline text (default) or file path on submit', () => {
  const { parsePasteDockSettings, formatFieldPlaceholder, expandPastePlaceholders } = loadClientModule()
  const def = parsePasteDockSettings(null)
  assert.equal(def.submitMode, 'inline')
  assert.equal(parsePasteDockSettings(JSON.stringify({ submitMode: 'file-path' })).submitMode, 'file-path')

  assert.equal(formatFieldPlaceholder(1), '【字段1】')
  assert.equal(formatFieldPlaceholder(2), '【字段2】')

  const entries = [
    { fieldIndex: 1, badge: '【字段1】', text: '第一段长文本内容', filePath: 'C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p1.txt' },
    { fieldIndex: 2, badge: '【字段2】', text: '第二段长文本内容', filePath: 'C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p2.txt' },
  ]
  const draft = '请对比 【字段1】 和 【字段2】 的差异'

  // Mode 1 (default): inline raw text directly into prompt
  assert.equal(
    expandPastePlaceholders(draft, entries, 'inline'),
    '请对比 第一段长文本内容 和 第二段长文本内容 的差异',
  )

  // Mode 2: replace with ## "<first 50 chars>": <filePath> (Format B)
  assert.equal(
    expandPastePlaceholders(draft, entries, 'file-path'),
    '请对比 ## "第一段长文本内容": C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p1.txt 和 ## "第二段长文本内容": C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p2.txt 的差异',
  )

  // formatFilePathReplacement collapses whitespace/newlines, escapes quotes, and truncates >50 chars
  const { formatFilePathReplacement } = loadClientModule()
  const longWithQuotes = `line1\n  "quoted"\t${'a'.repeat(60)}`
  const formatted = formatFilePathReplacement({ text: longWithQuotes, filePath: 'C:\\paste\\long.txt' })
  assert.equal(
    formatted,
    `## "line1 \\"quoted\\" ${'a'.repeat(35)}...": C:\\paste\\long.txt`,
  )

  // Verify wrapKeyboardForSubmit preserves ES class private fields, prototype getters, prototype methods, and stable cached refs
  const { wrapKeyboardForSubmit } = loadClientModule()
  class FakeSessionInput {
    #editor = { id: 'lexical-editor-1' }
    #submitted = []
    get editor() { return this.#editor }
    bindFilePicker(fn) { return typeof fn === 'function' ? 'bound' : 'bad' }
    submit(mode, trigger) { this.#submitted.push({ mode, trigger }); return 'ok' }
    getSubmitted() { return this.#submitted }
  }
  const realKb = new FakeSessionInput()
  let expandedBeforeSubmit = false
  const wrappedKb = wrapKeyboardForSubmit(realKb, () => { expandedBeforeSubmit = true })
  assert.equal(wrappedKb.editor, realKb.editor)
  assert.equal(wrappedKb.bindFilePicker, wrappedKb.bindFilePicker, 'Proxy should cache bound method references')
  assert.equal(wrappedKb.submit, wrappedKb.submit, 'Proxy should return a stable submit wrapper reference')
  assert.equal(wrappedKb.bindFilePicker(() => {}), 'bound')
  assert.equal(wrappedKb.submit('queue', 'enter'), 'ok')
  assert.equal(expandedBeforeSubmit, true)
  assert.deepEqual(realKb.getSubmitted(), [{ mode: 'queue', trigger: 'enter' }])
})

test('paste-dock expands the live draft before steer/interject submits even when React draft is stale', () => {
  const { expandPasteDraftBeforeSubmit, wrapKeyboardForSubmit } = loadClientModule()
  const entries = [
    { fieldIndex: 1, badge: '【字段1】', text: '第一段长文本内容', filePath: 'C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p1.txt' },
  ]
  // Simulate a fast Ctrl/Cmd+Enter interjection right after paste: React's
  // useInput draft has not rendered the badge yet, but the live Lexical
  // projection already contains it.
  const live = { draft: '请总结 【字段1】' }
  const setDraftCalls = []
  const inputActions = {
    setDraft(next) {
      setDraftCalls.push(next)
      live.draft = next
    },
  }
  const submitted = []
  const keyboard = {
    get snapshot() { return { draft: live.draft } },
    submit(mode, trigger) { submitted.push({ mode, trigger, draft: live.draft }) },
  }
  const wrapped = wrapKeyboardForSubmit(keyboard, () => {
    expandPasteDraftBeforeSubmit(keyboard, inputActions, '请总结 ', entries, 'inline')
  })
  wrapped.submit('steer', 'enter')
  assert.deepEqual(setDraftCalls, ['请总结 第一段长文本内容'])
  assert.deepEqual(submitted, [{ mode: 'steer', trigger: 'enter', draft: '请总结 第一段长文本内容' }])

  // Older hosts without keyboard.snapshot keep the React fallback.
  const fallbackLive = { draft: '备用 【字段1】' }
  const fallbackActions = { setDraft(next) { fallbackLive.draft = next } }
  assert.equal(
    expandPasteDraftBeforeSubmit(null, fallbackActions, fallbackLive.draft, entries, 'inline'),
    '备用 第一段长文本内容',
  )
  assert.equal(fallbackLive.draft, '备用 第一段长文本内容')
})

test('paste-dock defers expansion and submit out of an active Lexical update (normal Enter / Ctrl+Enter)', async () => {
  const { expandPasteDraftBeforeSubmit, wrapKeyboardForSubmit } = loadClientModule()
  const entries = [
    { fieldIndex: 1, badge: '【字段1】', text: '第一段长文本内容', filePath: 'C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p1.txt' },
  ]
  const live = { draft: '请总结 【字段1】' }
  const events = []
  const inputActions = {
    setDraft(next) {
      events.push('setDraft')
      live.draft = next
    },
  }
  const keyboard = {
    editor: { _updating: true },
    get snapshot() { return { draft: live.draft } },
    submit(mode, trigger) {
      events.push(`submit:${mode}:${trigger}:${live.draft}`)
    },
  }
  const wrapped = wrapKeyboardForSubmit(keyboard, () => {
    events.push('before')
    expandPasteDraftBeforeSubmit(keyboard, inputActions, '', entries, 'inline')
  })
  wrapped.submit('queue', 'enter')
  // Still inside the Lexical update: neither setDraft nor submit may run now.
  assert.deepEqual(events, [])
  keyboard.editor._updating = false
  await new Promise((resolve) => queueMicrotask(resolve))
  assert.deepEqual(events, [
    'before',
    'setDraft',
    'submit:queue:enter:请总结 第一段长文本内容',
  ])
})

test('paste-dock prepends unmatched fields only at submit time and deletes temp files on clear/inline submit', () => {
  const { expandPastePlaceholders } = loadClientModule()
  const entries = [
    { fieldIndex: 1, badge: '【字段1】', text: '第一段内容', filePath: 'C:\\paste\\p1.txt' },
    { fieldIndex: 2, badge: '【字段2】', text: '第二段内容', filePath: 'C:\\paste\\p2.txt' },
  ]

  // All matched: no header prepended
  assert.equal(
    expandPastePlaceholders('对比 【字段1】 和 【字段2】', entries, 'inline'),
    '对比 第一段内容 和 第二段内容',
  )

  // Both missing (e.g. deleted manually or dropped by any external edit/polish)
  assert.equal(
    expandPastePlaceholders('请总结两段内容', entries, 'inline'),
    '# Text1 pasted by the user:\n第一段内容\n# Text2 pasted by the user:\n第二段内容\n# My request:\n\n请总结两段内容',
  )

  // One missing, one matched: prepend only the missing field and replace the matched one in-place
  assert.equal(
    expandPastePlaceholders('请分析 【字段2】', entries, 'inline'),
    '# Text1 pasted by the user:\n第一段内容\n# My request:\n\n请分析 第二段内容',
  )

  // file-path mode wraps missing fields in Format B under # TextN pasted by the user:
  assert.equal(
    expandPastePlaceholders('请总结', entries, 'file-path'),
    '# Text1 pasted by the user:\n## "第一段内容": C:\\paste\\p1.txt\n# Text2 pasted by the user:\n## "第二段内容": C:\\paste\\p2.txt\n# My request:\n\n请总结',
  )

  // Single-pass: missing check runs against original draft, never against substituted text
  assert.equal(
    expandPastePlaceholders('只保留 【字段1】', [
      { fieldIndex: 1, badge: '【字段1】', text: '里面恰好有 【字段2】' },
      { fieldIndex: 2, badge: '【字段2】', text: '第二段' },
    ], 'inline'),
    '# Text2 pasted by the user:\n第二段\n# My request:\n\n只保留 里面恰好有 【字段2】',
  )

  // Legacy draft-clear fallback policy (only used on hosts without native submit signals)
  assert.deepEqual(resolveDraftClearAction(null, 10000), { clearEntries: false, deleteFiles: false })
  assert.deepEqual(resolveDraftClearAction({ at: 4000, mode: 'file-path' }, 10000), { clearEntries: false, deleteFiles: false })
  assert.deepEqual(resolveDraftClearAction({ at: 4000, mode: 'inline' }, 10000), { clearEntries: false, deleteFiles: false })
  assert.deepEqual(resolveDraftClearAction({ at: 9500, mode: 'inline' }, 10000), { clearEntries: true, deleteFiles: true })
  assert.deepEqual(resolveDraftClearAction({ at: 9500, mode: 'file-path' }, 10000), { clearEntries: true, deleteFiles: false })

  // Expanding a card back into the composer replaces all matched badges, or appends raw text at the end without headers
  assert.equal(expandEntryIntoDraft('请对比 【字段1】 和 【字段2】', '【字段1】', '原文A'), '请对比 原文A 和 【字段2】')
  assert.equal(expandEntryIntoDraft('请对比 【字段1】 与 【字段1】', '【字段1】', '原文A'), '请对比 原文A 与 原文A')
  assert.equal(expandEntryIntoDraft('请总结', '【字段1】', '原文A'), '请总结\n\n原文A')
  assert.equal(expandEntryIntoDraft('', '【字段1】', '原文A'), '原文A')
})

test('paste-dock tracks native DSH submit lifecycle (dsh-draft-submitted + phase), restores draft on failure, and handles Text-node targets', async () => {
  const {
    DSH_DRAFT_SUBMITTED_TAG,
    MAX_PASTE_BYTES,
    exceedsMaxPasteBytes,
    isChatComposerTarget,
    readLiveDraft,
    trackPasteSubmitLifecycle,
    utf8ByteLength,
  } = loadClientModule()

  function createFakeShell(initialDraft) {
    let current = { draft: initialDraft, phase: 'plain' }
    const stateListeners = new Set()
    const editorListeners = new Set()
    return {
      editor: {
        registerUpdateListener(fn) {
          editorListeners.add(fn)
          return () => editorListeners.delete(fn)
        },
        emitUpdate(tags) {
          for (const fn of [...editorListeners]) fn({ tags: new Set(tags) })
        },
      },
      state: {
        getSnapshot: () => current,
        subscribe(fn) {
          stateListeners.add(fn)
          return () => stateListeners.delete(fn)
        },
      },
      get snapshot() { return current },
      setState(next) {
        current = { ...current, ...next }
        for (const fn of [...stateListeners]) fn()
      },
      listenerCounts: () => ({ state: stateListeners.size, editor: editorListeners.size }),
    }
  }

  // 1. Native success via dsh-draft-submitted tag (even after slow network, zero timeout guessing)
  const shellOk = createFakeShell('expanded text')
  const eventsOk = []
  const trackerOk = trackPasteSubmitLifecycle(shellOk, {
    preDraft: '请总结 【字段1】',
    expandedDraft: 'expanded text',
    mode: 'inline',
    onSuccess: (info) => eventsOk.push(['success', info.mode]),
    onFailure: () => eventsOk.push(['failure']),
  })
  shellOk.setState({ phase: 'sending' })
  assert.equal(trackerOk.afterSubmit().status, 'pending')
  shellOk.editor.emitUpdate([DSH_DRAFT_SUBMITTED_TAG])
  shellOk.setState({ phase: 'plain', draft: '' })
  assert.deepEqual(eventsOk, [['success', 'inline']])
  assert.deepEqual(shellOk.listenerCounts(), { state: 0, editor: 0 })

  // 2. Async failure (sending -> plain without dsh-draft-submitted) signals restoreDraft=true to prevent retry duplication
  const shellFail = createFakeShell('expanded text')
  const eventsFail = []
  const trackerFail = trackPasteSubmitLifecycle(shellFail, {
    preDraft: '请总结 【字段1】',
    expandedDraft: 'expanded text',
    mode: 'inline',
    onSuccess: () => eventsFail.push(['success']),
    onFailure: (info) => eventsFail.push(['failure', info.restoreDraft, info.preDraft]),
  })
  shellFail.setState({ phase: 'sending' })
  assert.equal(trackerFail.afterSubmit().status, 'pending')
  shellFail.setState({ phase: 'plain', draft: 'expanded text' })
  assert.deepEqual(eventsFail, [['failure', true, '请总结 【字段1】']])
  assert.deepEqual(shellFail.listenerCounts(), { state: 0, editor: 0 })

  // 3. Synchronous refusal (submit never enters busy phase) fails immediately and restores preDraft
  const shellRefused = createFakeShell('expanded text')
  const eventsRefused = []
  const trackerRefused = trackPasteSubmitLifecycle(shellRefused, {
    preDraft: '请总结 【字段1】',
    expandedDraft: 'expanded text',
    mode: 'file-path',
    onSuccess: () => eventsRefused.push(['success']),
    onFailure: (info) => eventsRefused.push(['failure', info.restoreDraft]),
  })
  assert.equal(trackerRefused.afterSubmit().status, 'failed')
  assert.deepEqual(eventsRefused, [['failure', true]])
  assert.deepEqual(shellRefused.listenerCounts(), { state: 0, editor: 0 })

  // 4. readLiveDraft prefers synchronous keyboard.snapshot.draft over stale fallback
  assert.equal(readLiveDraft({ snapshot: { draft: 'live' } }, 'stale'), 'live')
  assert.equal(readLiveDraft(null, 'fallback'), 'fallback')

  // 5. Text-node target inside composer resolves via parentElement, dialogs are rejected
  const composerEl = {
    tagName: 'DIV',
    closest(sel) {
      if (sel.includes('data-composer-input')) return composerEl
      return null
    },
  }
  const textNode = { nodeType: 3, parentElement: composerEl }
  assert.equal(isChatComposerTarget(textNode), composerEl)
  const dialogEl = {
    tagName: 'TEXTAREA',
    closest(sel) { return sel.includes('role="dialog"') ? dialogEl : null },
  }
  assert.equal(isChatComposerTarget({ nodeType: 3, parentElement: dialogEl }), null)

  // 6. Byte-size helper & fast-path ceiling check under Host 4MB JSON cap
  assert.equal(utf8ByteLength('你好'), 6)
  assert.ok(MAX_PASTE_BYTES > 3 * 1024 * 1024 && MAX_PASTE_BYTES < 4 * 1024 * 1024)
  assert.equal(exceedsMaxPasteBytes('你好', 6), false)
  assert.equal(exceedsMaxPasteBytes('你好', 5), true)
  assert.equal(exceedsMaxPasteBytes('a'.repeat(10), 10), false)
  assert.equal(exceedsMaxPasteBytes('a'.repeat(11), 10), true)

  // 7. Slash command with retainSuffixOf: state.subscribe fires with remaining suffix BEFORE editor tag listener
  const shellSuffix = createFakeShell('/cmd expanded')
  const eventsSuffix = []
  const trackerSuffix = trackPasteSubmitLifecycle(shellSuffix, {
    preDraft: '/cmd 【字段1】',
    expandedDraft: '/cmd expanded',
    mode: 'inline',
    onSuccess: (info) => eventsSuffix.push(['success', info.mode]),
    onFailure: (info) => eventsSuffix.push(['failure', info.restoreDraft]),
  })
  shellSuffix.setState({ phase: 'submitting' })
  assert.equal(trackerSuffix.afterSubmit().status, 'pending')
  // Exact DSH order: onEditorUpdate -> state.subscribe (draft='typed suffix') fires BEFORE editor listener sees dsh-draft-submitted
  shellSuffix.setState({ phase: 'plain', draft: 'typed suffix' })
  shellSuffix.editor.emitUpdate([DSH_DRAFT_SUBMITTED_TAG])
  await new Promise((resolve) => queueMicrotask(resolve))
  assert.deepEqual(eventsSuffix, [['success', 'inline']])
  assert.deepEqual(shellSuffix.listenerCounts(), { state: 0, editor: 0 })
})

test('paste-dock integration: multi-session isolation, ordered concurrent pastes, stash/restore hydration, failure restore, and modal Escape/save error', async () => {
  const {
    DSH_DRAFT_SUBMITTED_TAG,
    createPasteDockStashBridge,
    createPasteDockStore,
    installPasteDockEngine,
  } = loadClientModule()
  const { createPromptStash } = await import('../src/client/features/composer/prompt-stash.js')

  // Minimal DOM + React harness
  const docListeners = new Map()
  const appended = []
  const makeEl = (tag) => {
    const attrs = new Map()
    const listeners = new Map()
    const el = {
      tagName: String(tag).toUpperCase(),
      style: {},
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      isConnected: true,
      parentElement: null,
      setAttribute(k, v) { attrs.set(k, String(v)) },
      getAttribute(k) { return attrs.get(k) ?? null },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type).add(fn)
      },
      dispatch(type, ev = {}) {
        for (const fn of [...(listeners.get(type) || [])]) fn(ev)
      },
      appendChild(child) {
        child.parentElement = el
        el.children.push(child)
        return child
      },
      remove() {
        el.isConnected = false
        const idx = appended.indexOf(el)
        if (idx !== -1) appended.splice(idx, 1)
      },
      closest(sel) {
        let cur = el
        while (cur) {
          if (sel === '[data-composer-input]' && cur.getAttribute('data-composer-input') !== null) return cur
          if (sel === '[data-composer-session]' && cur.getAttribute('data-composer-session') !== null) return cur
          if (sel === '[data-conversation-session]' && cur.getAttribute('data-conversation-session') !== null) return cur
          cur = cur.parentElement
        }
        return null
      },
    }
    return el
  }

  const fakeDoc = {
    body: {
      appendChild(node) {
        node.isConnected = true
        appended.push(node)
        return node
      },
    },
    createElement: makeEl,
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set())
      docListeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn)
    },
    dispatch(type, ev) {
      for (const fn of [...(docListeners.get(type) || [])]) fn(ev)
    },
  }

  const fakeStorage = new Map()
  const localStorageObj = {
    get length() { return fakeStorage.size },
    key: (i) => [...fakeStorage.keys()][i] ?? null,
    getItem: (k) => fakeStorage.get(k) ?? null,
    setItem: (k, v) => fakeStorage.set(k, v),
    removeItem: (k) => fakeStorage.delete(k),
  }

  // Controlled async fetch mock for /plugins/tweakeroo/paste-dock
  const savedFiles = new Map()
  const deletedPaths = []
  let saveCounter = 0
  let failNextUpdate = false
  const pendingSaveResolvers = []
  let holdNextRead = null
  const fakeFetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    if (body.action === 'save') {
      const idNum = ++saveCounter
      const item = {
        id: `paste-id-${idNum}`,
        ext: 'txt',
        filename: `paste-${idNum}.txt`,
        filePath: `C:\\paste\\paste-${idNum}.txt`,
        relPath: `C:\\paste\\paste-${idNum}.txt`,
        title: body.text.slice(0, 20),
        chars: body.text.length,
        lines: body.text.split('\n').length,
        preview: body.text.slice(0, 40),
      }
      savedFiles.set(item.filePath, body.text)
      if (pendingSaveResolvers.length < 2) {
        return await new Promise((resolve) => {
          pendingSaveResolvers.push(() => resolve({ ok: true, async json() { return { ok: true, item } } }))
        })
      }
      return { ok: true, async json() { return { ok: true, item } } }
    }
    if (body.action === 'read') {
      if (holdNextRead) {
        const waiter = holdNextRead
        holdNextRead = null
        await waiter
      }
      if (!savedFiles.has(body.filePath)) return { ok: false, status: 404, async json() { return { ok: false, error: 'paste file not found' } } }
      const text = savedFiles.get(body.filePath)
      return { ok: true, async json() { return { ok: true, item: { filePath: body.filePath, text, title: text.slice(0, 20), chars: text.length, lines: 1, preview: text.slice(0, 40) } } } }
    }
    if (body.action === 'update') {
      if (failNextUpdate) {
        failNextUpdate = false
        return { ok: false, status: 404, async json() { return { ok: false, error: 'paste file not found' } } }
      }
      savedFiles.set(body.filePath, body.text)
      return { ok: true, async json() { return { ok: true, item: { filePath: body.filePath, title: body.text.slice(0, 20), chars: body.text.length, lines: 1, preview: body.text.slice(0, 40) } } } }
    }
    if (body.action === 'delete') {
      deletedPaths.push(body.filePath)
      savedFiles.delete(body.filePath)
      return { ok: true, async json() { return { ok: true, deleted: true, filePath: body.filePath } } }
    }
    return { ok: false, async json() { return { ok: false } } }
  }

  const origDoc = globalThis.document
  const origWin = globalThis.window
  const origReact = globalThis.React
  const origFetch = globalThis.fetch

  const fakeWin = Object.assign(new EventTarget(), {
    location: { origin: 'http://localhost:3000' },
    fetch: fakeFetch,
    localStorage: localStorageObj,
  })
  globalThis.document = fakeDoc
  globalThis.window = fakeWin
  globalThis.fetch = fakeFetch
  globalThis.React = {
    Fragment: Symbol.for('react.fragment'),
    createElement(type, props, ...children) {
      return { type, props: { ...(props || {}), children } }
    },
    useMemo: (fn) => fn(),
  }

  try {
    const slotEntry = { component: (props) => props }
    const fakeCtx = {
      slots: {
        entries: () => [slotEntry],
        inject: (_name, fn) => fn(),
      },
    }
    const { storage } = createMemoryStorage()
    const pasteStore = createPasteDockStore(storage, fakeWin)
    pasteStore.update({ enabled: true, minChars: 50, minLines: 3 })
    const bridge = createPasteDockStashBridge()
    const disposePaste = installPasteDockEngine(fakeCtx, pasteStore, bridge)
    const stash = createPromptStash(fakeWin, bridge)

    const makeSessionHarness = (sessionId) => {
      let state = { draft: '', phase: 'plain' }
      let rev = 0
      const stateListeners = new Set()
      const editorListeners = new Set()
      const submittedPayloads = []
      let nextSubmitMode = 'succeed' // 'succeed' | 'fail-async' | 'refuse-sync'

      const cardEl = makeEl('div')
      cardEl.setAttribute('data-composer-session', sessionId)
      const inputEl = makeEl('div')
      inputEl.setAttribute('data-composer-input', '')
      cardEl.appendChild(inputEl)

      const inputActions = {
        captureInsertion: () => ({ start: state.draft.length, end: state.draft.length, draftRev: rev }),
        insertText: (snippet, span) => {
          if (span.draftRev !== rev) return false
          state = { ...state, draft: `${state.draft}${snippet}` }
          rev += 1
          return true
        },
        setDraft: (next) => {
          state = { ...state, draft: next }
          rev += 1
        },
      }
      const keyboard = {
        editor: {
          _updating: false,
          registerUpdateListener(fn) {
            editorListeners.add(fn)
            return () => editorListeners.delete(fn)
          },
        },
        state: {
          getSnapshot: () => state,
          subscribe(fn) {
            stateListeners.add(fn)
            return () => stateListeners.delete(fn)
          },
        },
        get snapshot() { return state },
        submit() {
          submittedPayloads.push(state.draft)
          if (nextSubmitMode === 'refuse-sync') return
          state = { ...state, phase: 'sending' }
          for (const fn of [...stateListeners]) fn()
        },
        settle(ok) {
          if (ok) {
            state = { ...state, phase: 'plain', draft: '' }
            rev += 1
            for (const fn of [...editorListeners]) fn({ tags: new Set([DSH_DRAFT_SUBMITTED_TAG]) })
            for (const fn of [...stateListeners]) fn()
          } else {
            state = { ...state, phase: 'plain' }
            for (const fn of [...stateListeners]) fn()
          }
        },
        setNextSubmitMode(m) { nextSubmitMode = m },
      }

      const render = () => slotEntry.component({
        sessionId,
        useInput: (sel) => sel(state),
        inputActions,
        keyboard,
      })

      return {
        sessionId,
        inputEl,
        inputActions,
        keyboard,
        submittedPayloads,
        getState: () => state,
        render,
      }
    }

    const sessA = makeSessionHarness('sess-A')
    const sessB = makeSessionHarness('sess-B')
    // Render A then B (so B rendered last — Bug 2 regression check!)
    sessA.render()
    sessB.render()

    // 1. Concurrent pastes into sess-A where paste 2's HTTP save resolves BEFORE paste 1's save (Bug 7 + Bug 2)
    const text1 = `FIRST_PASTE_${'1'.repeat(60)}`
    const text2 = `SECOND_PASTE_${'2'.repeat(60)}`
    const firePaste = (target, text) => {
      fakeDoc.dispatch('paste', {
        target,
        clipboardData: { files: [], getData: () => text },
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
      })
    }
    firePaste(sessA.inputEl, text1)
    firePaste(sessA.inputEl, text2)
    assert.equal(pendingSaveResolvers.length, 2)
    // Resolve #2 first, then #1
    pendingSaveResolvers[1]()
    await new Promise((r) => setTimeout(r, 5))
    pendingSaveResolvers[0]()
    await new Promise((r) => setTimeout(r, 15))

    // Both landed on sess-A (not sess-B!) and in exact arrival order 【字段1】 then 【字段2】
    assert.equal(sessB.getState().draft, '')
    assert.equal(bridge.snapshot('sess-B').length, 0)
    assert.equal(sessA.getState().draft, '【字段1】 【字段2】 ')
    const snapA = bridge.snapshot('sess-A')
    assert.equal(snapA.length, 2)
    assert.equal(snapA[0].title.startsWith('FIRST_PASTE_'), true)
    assert.equal(snapA[1].title.startsWith('SECOND_PASTE_'), true)

    // 2. Stash sess-A (draft + 2 paste cards), verify cards clear without deleting files, then restore with delayed read hydration
    assert.equal(stash.run('sess-A', 'stash', sessA.getState(), sessA.inputActions), true)
    assert.equal(sessA.getState().draft, '')
    assert.equal(bridge.snapshot('sess-A').length, 0)
    assert.deepEqual(deletedPaths, [])

    let releaseRead
    holdNextRead = new Promise((resolve) => { releaseRead = resolve })
    assert.equal(stash.run('sess-A', 'restore', sessA.getState(), sessA.inputActions), true)
    assert.equal(sessA.getState().draft, '【字段1】 【字段2】 ')
    assert.equal(bridge.snapshot('sess-A').length, 2)

    // Submit TWICE while read hydration is still in flight -> second call is gated, waits for read once, then expands full text once!
    const wrappedA = sessA.render().props.keyboard
    sessA.keyboard.setNextSubmitMode('fail-async')
    const submitPromise1 = wrappedA.submit('queue', 'enter')
    const submitPromise2 = wrappedA.submit('queue', 'enter')
    assert.equal(submitPromise2, undefined, 'duplicate submit during hydration must be skipped')
    assert.equal(sessA.submittedPayloads.length, 0, 'must wait for hydration before submitting')
    releaseRead()
    await submitPromise1
    assert.equal(sessA.submittedPayloads.length, 1)
    assert.equal(sessA.submittedPayloads[0], `${text1} ${text2} `)

    // Re-entrant submit while phase === 'sending' must NOT double-expand or cancel the active tracker!
    assert.equal(wrappedA.submit('queue', 'enter'), undefined)
    assert.equal(sessA.submittedPayloads.length, 1)
    assert.equal(sessA.getState().draft, `${text1} ${text2} `)

    // 3. Submit fails asynchronously -> preDraft (【字段1】 【字段2】 ) is automatically restored, cards remain! (Bug 1 + Bug 5)
    sessA.keyboard.settle(false)
    assert.equal(sessA.getState().draft, '【字段1】 【字段2】 ')
    assert.equal(bridge.snapshot('sess-A').length, 2)
    assert.deepEqual(deletedPaths, [])

    // 4. Open modal on card 1 -> saving disables textarea/expandBtn/saveBtn together, save failure shows error & re-enables; Escape closes modal
    const renderedWithCards = sessA.render()
    const cardNode = renderedWithCards.props.accessory.children[0][0]
    cardNode.props.onClick()
    assert.equal(appended.length, 1)
    const modalPanel = appended[0].children[0]
    const modalTextarea = modalPanel.children[1]
    const errorBanner = modalPanel.children[2]
    const expandBtn = modalPanel.children[3].children[1].children[0]
    const saveBtn = modalPanel.children[3].children[1].children[1]
    failNextUpdate = true
    saveBtn.dispatch('click')
    assert.equal(modalTextarea.disabled, true, 'textarea must be disabled while saving')
    assert.equal(expandBtn.disabled, true, 'expandBtn must be disabled while saving')
    assert.equal(saveBtn.disabled, true, 'saveBtn must be disabled while saving')
    expandBtn.dispatch('click')
    assert.equal(bridge.snapshot('sess-A').length, 2, 'expandBtn click while saving must be ignored')
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(appended.length, 1, 'modal must stay open when save fails')
    assert.equal(modalTextarea.disabled, false)
    assert.equal(expandBtn.disabled, false)
    assert.equal(saveBtn.disabled, false)
    assert.equal(errorBanner.style.display, 'block')
    fakeDoc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} })
    assert.equal(appended.length, 0, 'Escape must close preview modal')

    // 5. Retry submit -> succeeds via dsh-draft-submitted (zero duplication!) -> clears cards and deletes inline temp files
    // Also verify bidirectional stash ref guard: if a file is still referenced in stash, Paste Dock skips deleting it
    const stashedPath = bridge.snapshot('sess-A')[0].filePath
    const unregisterMockStashRef = bridge.registerStashRefChecker((fp) => fp === stashedPath)
    sessA.keyboard.setNextSubmitMode('succeed')
    sessA.render().props.keyboard.submit('queue', 'enter')
    assert.equal(sessA.submittedPayloads.length, 2)
    assert.equal(sessA.submittedPayloads[1], `${text1} ${text2} `)
    sessA.keyboard.settle(true)
    unregisterMockStashRef()
    assert.equal(bridge.snapshot('sess-A').length, 0)
    assert.equal(deletedPaths.length, 1, 'file still referenced in stash must not be deleted')
    assert.equal(deletedPaths.includes(stashedPath), false)

    stash.dispose()
    disposePaste()
    pasteStore.dispose()
  } finally {
    globalThis.document = origDoc
    globalThis.window = origWin
    globalThis.React = origReact
    globalThis.fetch = origFetch
  }
})

test('paste-dock: O(1) formatFilePathReplacement, detect-text helpers, legacy submit non-lock, and native Ctrl+Z/Ctrl+Y expand undo/redo', async () => {
  const {
    DSH_DRAFT_SUBMITTED_TAG,
    computeExpandEditSpan,
    createPasteDockStashBridge,
    createPasteDockStore,
    formatFilePathReplacement,
    installPasteDockEngine,
    readDetectTextFromEditorState,
  } = loadClientModule()

  // 1. formatFilePathReplacement handles huge multi-MB inputs without allocating giant arrays, plus Unicode & 50-char edges
  const hugeBody = `${'  \n\t'}😀${'a'.repeat(48)}   ${'x'.repeat(3_200_000)}`
  const t0 = Date.now()
  const formattedHuge = formatFilePathReplacement({ text: hugeBody, filePath: 'C:/tmp/huge.txt' })
  assert.ok(Date.now() - t0 < 250, 'formatFilePathReplacement must stay fast on multi-MB pastes')
  assert.equal(formattedHuge, `## "😀${'a'.repeat(48)} ...": C:/tmp/huge.txt`)
  assert.equal(
    formatFilePathReplacement({ text: `  ${'b'.repeat(50)}   \n`, filePath: 'C:/tmp/exact.txt' }),
    `## "${'b'.repeat(50)}": C:/tmp/exact.txt`,
  )
  assert.equal(
    formatFilePathReplacement({ text: '   \n\t  ', title: 'fallback "title"', filePath: 'C:/tmp/f.txt' }),
    '## "fallback \\"title\\"": C:/tmp/f.txt',
  )

  // 2. readDetectTextFromEditorState & computeExpandEditSpan match DSH projection coordinates
  const fakeEditorState = {
    toJSON: () => ({
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'command-chip', text: '/goal' },
              { type: 'text', text: ' ' },
              { type: 'reference-chip', clipboardText: '@src/app.ts' },
              { type: 'text', text: ' check 【字段1】' },
              { type: 'linebreak' },
              { type: 'quote', text: 'quoted' },
              { type: 'composer-text-ref', text: ' @foo' },
            ],
          },
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'tail' }],
          },
        ],
      },
    }),
  }
  const detect = readDetectTextFromEditorState(fakeEditorState)
  assert.equal(detect, '\uFFFC \uFFFC check 【字段1】\n\uFFFC @foo\ntail')
  const singleSpan = computeExpandEditSpan(detect, '【字段1】', 'EXPANDED')
  assert.deepEqual(singleSpan, { start: 10, end: 15, text: 'EXPANDED' })
  assert.deepEqual(
    computeExpandEditSpan('\uFFFC 【字段1】 and 【字段1】', '【字段1】', 'X'),
    { start: 2, end: 17, text: 'X and X' },
  )
  assert.deepEqual(
    computeExpandEditSpan('【字段1】\uFFFC【字段1】', '【字段1】', 'X', '【字段1】@ref【字段1】'),
    { start: 0, end: 11, text: 'X@refX' },
  )
  assert.deepEqual(
    computeExpandEditSpan('plain draft', '【字段1】', 'APP'),
    { start: 11, end: 11, text: '\n\nAPP' },
  )
  assert.deepEqual(
    computeExpandEditSpan('', '【字段1】', 'APP'),
    { start: 0, end: 0, text: 'APP' },
  )

  // 3. Integration: Expand -> Ctrl+Z revives card -> Ctrl+Y re-hides -> Ctrl+Z + edit keeps live -> re-expand + submit deletes temp file
  // Plus: legacy host submit never locks subsequent submits!
  const docListeners = new Map()
  const appended = []
  const makeEl = (tag) => {
    const attrs = new Map()
    const listeners = new Map()
    const el = {
      tagName: String(tag).toUpperCase(),
      style: {},
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      isConnected: true,
      parentElement: null,
      focusedCount: 0,
      focus() { el.focusedCount += 1 },
      setAttribute(k, v) { attrs.set(k, String(v)) },
      getAttribute(k) { return attrs.get(k) ?? null },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type).add(fn)
      },
      dispatch(type, ev = {}) {
        for (const fn of [...(listeners.get(type) || [])]) fn(ev)
      },
      appendChild(child) {
        child.parentElement = el
        el.children.push(child)
        return child
      },
      remove() {
        const idx = appended.indexOf(el)
        if (idx !== -1) appended.splice(idx, 1)
      },
      closest(sel) {
        let cur = el
        while (cur) {
          if (sel === '[data-composer-input]' && cur.getAttribute('data-composer-input') !== null) return cur
          if (sel === '[data-composer-session]' && cur.getAttribute('data-composer-session') !== null) return cur
          cur = cur.parentElement
        }
        return null
      },
    }
    return el
  }
  const fakeDoc = {
    body: {
      appendChild(child) { appended.push(child); return child },
    },
    createElement: makeEl,
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set())
      docListeners.get(type).add(fn)
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn) },
    dispatch(type, ev) {
      for (const fn of [...(docListeners.get(type) || [])]) fn(ev)
    },
  }

  const savedFiles = new Map()
  const deletedPaths = []
  let nextFileId = 0
  const fakeFetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    if (body.action === 'save') {
      const id = ++nextFileId
      const filePath = `C:\\temp\\undo-paste-${id}.txt`
      const item = {
        id: `entry-${id}`,
        filePath,
        relPath: `~/.dsh/tweakeroo/paste/undo-paste-${id}.txt`,
        filename: `undo-paste-${id}.txt`,
        ext: 'txt',
        title: body.text.slice(0, 24),
        chars: body.text.length,
        lines: body.text.split(/\r?\n/).length,
        preview: body.text.slice(0, 40),
      }
      savedFiles.set(filePath, body.text)
      return { ok: true, status: 200, json: async () => ({ ok: true, item }) }
    }
    if (body.action === 'delete') {
      deletedPaths.push(body.filePath)
      savedFiles.delete(body.filePath)
      return { ok: true, status: 200, json: async () => ({ ok: true }) }
    }
    return { ok: false, status: 400, json: async () => ({ ok: false }) }
  }

  const origDoc = globalThis.document
  const origWin = globalThis.window
  const origReact = globalThis.React
  const origFetch = globalThis.fetch
  const fakeWin = new EventTarget()
  fakeWin.location = { origin: 'http://127.0.0.1:3000' }
  fakeWin.fetch = fakeFetch
  try {
    globalThis.document = fakeDoc
    globalThis.window = fakeWin
    globalThis.React = createFakeReact()
    globalThis.fetch = fakeFetch
    const slotEntry = { component: (props) => props }
    const slots = { entries: () => [slotEntry], inject: (_n, fn) => fn() }
    const { storage } = createMemoryStorage()
    const pasteStore = createPasteDockStore(storage, fakeWin)
    pasteStore.update({ enabled: true, minChars: 50, minLines: 5, submitMode: 'inline' })
    const bridge = createPasteDockStashBridge()
    const disposePaste = installPasteDockEngine({ slots }, pasteStore, bridge)

    // Stateful Lexical-like mock with undo/redo stack (PASTE_TAG creates independent history step)
    const makeEditorState = (text) => ({
      text,
      toJSON: () => ({
        root: {
          type: 'root',
          children: text.split('\n').map((line) => ({
            type: 'paragraph',
            children: line ? [{ type: 'text', text: line }] : [],
          })),
        },
      }),
    })

    const cardEl = makeEl('div')
    cardEl.setAttribute('data-composer-session', 'sess-undo')
    const inputEl = makeEl('div')
    inputEl.setAttribute('data-composer-input', '1')
    cardEl.appendChild(inputEl)

    let currentState = makeEditorState('prefix ')
    const undoStack = []
    const redoStack = []
    let draftRev = 1
    let phase = 'plain'
    const editorListeners = new Set()
    let editorFocusCount = 0

    const commitState = (nextState, tags = new Set(), recordUndo = false) => {
      const prevState = currentState
      if (recordUndo) {
        undoStack.push(prevState)
        redoStack.length = 0
      }
      currentState = nextState
      draftRev += 1
      for (const fn of [...editorListeners]) {
        fn({ editorState: currentState, prevEditorState: prevState, tags })
      }
    }

    const editor = {
      getEditorState: () => currentState,
      getRootElement: () => inputEl,
      focus() { editorFocusCount += 1 },
      registerUpdateListener(fn) {
        editorListeners.add(fn)
        return () => editorListeners.delete(fn)
      },
      undo() {
        const prev = undoStack.pop()
        if (!prev) return false
        redoStack.push(currentState)
        commitState(prev, new Set(['historic']), false)
        return true
      },
      redo() {
        const next = redoStack.pop()
        if (!next) return false
        undoStack.push(currentState)
        commitState(next, new Set(['historic']), false)
        return true
      },
    }

    const inputActions = {
      captureInsertion: () => ({ start: currentState.text.length, end: currentState.text.length, draftRev }),
      insertText(text, span) {
        if (span.draftRev !== draftRev) return false
        if (span.start < 0 || span.start > span.end || span.end > currentState.text.length) return false
        const nextText = currentState.text.slice(0, span.start) + text + currentState.text.slice(span.end)
        commitState(makeEditorState(nextText), new Set(['paste']), true)
        return true
      },
      setDraft(text) {
        commitState(makeEditorState(text), new Set(['history-merge']), false)
      },
    }

    const keyboard = {
      get snapshot() { return { draft: currentState.text, draftRev, phase, occurrences: [] } },
      editor,
      submit() {
        commitState(makeEditorState(''), new Set(['history-merge', DSH_DRAFT_SUBMITTED_TAG]), false)
        undoStack.length = 0
        redoStack.length = 0
      },
    }

    const renderUndoSession = () => slotEntry.component({
      sessionId: 'sess-undo',
      useInput: (sel) => sel(keyboard.snapshot),
      inputActions,
      keyboard,
    })

    renderUndoSession()

    // Paste a large block -> creates 【字段1】 card
    const longBody = `UNDO_BODY_${'Z'.repeat(60)}`
    fakeDoc.dispatch('paste', {
      target: inputEl,
      clipboardData: { files: [], getData: () => longBody },
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
    })
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(currentState.text, 'prefix 【字段1】 ')
    assert.equal(bridge.snapshot('sess-undo').length, 1)
    const file1 = bridge.snapshot('sess-undo')[0].filePath

    // Click card -> click Expand to Draft
    const cardNode = renderUndoSession().props.accessory.children[0][0]
    cardNode.props.onClick()
    const expandBtn = appended[0].children[0].children[3].children[1].children[0]
    expandBtn.dispatch('click')
    assert.equal(currentState.text, `prefix ${longBody} `)
    assert.equal(bridge.snapshot('sess-undo').length, 0, 'card hidden after expand')
    assert.equal(deletedPaths.length, 0, 'temp file must be deferred while undoable')
    assert.equal(bridge.isFileActive(file1), true, 'deferred temp file must remain protected as active')
    assert.ok(editorFocusCount >= 1, 'composer editor must regain focus so immediate Ctrl+Z works')

    // Paste another large block while 【字段1】 is still undoable -> must allocate 【字段2】 (no fieldIndex collision!)
    const longBody2 = `SECOND_BODY_${'Y'.repeat(60)}`
    fakeDoc.dispatch('paste', {
      target: inputEl,
      clipboardData: { files: [], getData: () => longBody2 },
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
    })
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(bridge.snapshot('sess-undo').length, 1)
    assert.equal(bridge.snapshot('sess-undo')[0].fieldIndex, 2)

    // Undo the 2nd paste, then undo the 1st expand -> card 1 revives cleanly!
    assert.equal(editor.undo(), true)
    assert.equal(currentState.text, `prefix ${longBody} `)
    assert.equal(bridge.snapshot('sess-undo').length, 1, 'card 1 still hidden until its expand step is undone')
    assert.equal(editor.undo(), true)
    assert.equal(currentState.text, 'prefix 【字段1】 ')
    assert.deepEqual(bridge.snapshot('sess-undo').map((c) => c.fieldIndex), [1, 2], 'card 1 revives in fieldIndex order')

    // Redo -> card 1 re-hides cleanly, temp file still preserved
    assert.equal(editor.redo(), true)
    assert.equal(currentState.text, `prefix ${longBody} `)
    assert.deepEqual(bridge.snapshot('sess-undo').map((c) => c.fieldIndex), [2])
    assert.equal(deletedPaths.length, 0)

    // Undo -> card 1 revives; then make a non-historic edit -> redo is invalidated, card 1 stays live
    assert.equal(editor.undo(), true)
    assert.deepEqual(bridge.snapshot('sess-undo').map((c) => c.fieldIndex), [1, 2])
    commitState(makeEditorState('prefix 【字段1】 edited'), new Set(), true)
    assert.deepEqual(bridge.snapshot('sess-undo').map((c) => c.fieldIndex), [1, 2])

    // Expand card 1 again, remove card 2, then submit (0 active cards left!) -> dsh-draft-submitted flushes & deletes deferred file1!
    const card1Again = renderUndoSession().props.accessory.children[0][0]
    card1Again.props.onClick()
    appended[0].children[0].children[3].children[1].children[0].dispatch('click')
    assert.equal(currentState.text, `prefix ${longBody} edited`)
    assert.equal(deletedPaths.includes(file1), false)
    // Remove card 2 via its × button
    const card2CloseBtn = renderUndoSession().props.accessory.children[0][0].children[2]
    card2CloseBtn.props.onClick({ stopPropagation() {} })
    assert.equal(bridge.snapshot('sess-undo').length, 0)
    // Now submit with 0 active cards -> editor fires dsh-draft-submitted -> deferred file1 gets deleted!
    renderUndoSession().props.keyboard.submit('queue', 'enter')
    assert.equal(deletedPaths.includes(file1), true, 'dsh-draft-submitted must flush and delete deferred expanded temp file')
    assert.equal(bridge.isFileActive(file1), false)

    // 4. Legacy host (no editor, no state store) must NOT lock subsequent submits after finalizeSubmit
    const legacyCardEl = makeEl('div')
    legacyCardEl.setAttribute('data-composer-session', 'sess-legacy')
    const legacyInputEl = makeEl('div')
    legacyInputEl.setAttribute('data-composer-input', '1')
    legacyCardEl.appendChild(legacyInputEl)
    let legacyDraft = ''
    const legacySubmitted = []
    const legacyKb = {
      get snapshot() { return { draft: legacyDraft } },
      submit() { legacySubmitted.push(legacyDraft) },
    }
    const legacyActions = {
      setDraft(next) { legacyDraft = next },
    }
    const renderLegacy = () => slotEntry.component({
      sessionId: 'sess-legacy',
      useInput: (sel) => sel({ draft: legacyDraft }),
      inputActions: legacyActions,
      keyboard: legacyKb,
    })
    renderLegacy()
    fakeDoc.dispatch('paste', {
      target: legacyInputEl,
      clipboardData: { files: [], getData: () => `LEGACY_${'L'.repeat(60)}` },
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
    })
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(bridge.snapshot('sess-legacy').length, 1)
    const wrappedLegacy = renderLegacy().props.keyboard
    wrappedLegacy.submit('queue', 'enter')
    assert.equal(legacySubmitted.length, 1)
    // Second submit on legacy host must NOT be skipped/locked by an unsettled legacy tracker!
    wrappedLegacy.submit('queue', 'enter')
    assert.equal(legacySubmitted.length, 2, 'legacy host must not lock subsequent submits')

    disposePaste()
    pasteStore.dispose()
  } finally {
    globalThis.document = origDoc
    globalThis.window = origWin
    globalThis.React = origReact
    globalThis.fetch = origFetch
  }
})

test('prompt-presets defaults OFF, supports custom CRUD/pin/filter, and registers conversation.input.left when enabled', () => {
  const clientMod = loadClientModule()
  const { storage } = createMemoryStorage()
  const store = clientMod.createPromptPresetsStore(storage, null)
  assert.equal(store.getSnapshot().enabled, false)
  assert.equal(store.getSnapshot().showBuiltins, true)
  assert.equal(store.getSnapshot().insertMode, 'append')
  assert.equal(clientMod.BUILTIN_PROMPT_PRESETS.length, 24, 'must include all 24 upstream dsh-prompt templates')
  const categories = new Set(clientMod.BUILTIN_PROMPT_PRESETS.map((p) => p.category))
  assert.deepEqual([...categories].sort(), ['engineering', 'execution', 'learning', 'thinking'])

  // Ensure Chinese settings dictionary has no English parenthetical suffixes like "（Effort Slider）"
  const zhSrc = readFileSync(new URL('../src/client/locales/zh.js', import.meta.url), 'utf8')
  assert.equal(/（[A-Za-z][A-Za-z0-9 -]*）/.test(zhSrc), false, 'zh.js should not contain English parenthetical suffixes')

  const registered = []
  let disposedCount = 0
  const fakeCtx = {
    slots: {
      inject(_name, fn) {
        const d = fn()
        return () => {
          disposedCount += 1
          if (typeof d === 'function') d()
        }
      },
      register(meta, comp) {
        registered.push({ meta, comp })
        return () => { disposedCount += 1 }
      },
    },
  }

  const dispose = clientMod.installPromptPresetsEngine(fakeCtx, store)
  // Default OFF -> zero slot registrations
  assert.equal(registered.length, 0)

  // Enable -> registers circular button on conversation.input.left
  store.update({ enabled: true })
  assert.equal(registered.length, 1)
  assert.equal(registered[0].meta.name, 'conversation.input.left')

  // Custom preset CRUD + pin sorting + filtering
  const added = store.addPreset({ name: '我的代码审查', category: 'engineering', body: '请审查以下 PR：' })
  assert.ok(added && added.id.startsWith('custom:'))
  store.togglePin('builtin:feynman')
  const merged = clientMod.buildMergedPresetList(store.getSnapshot(), false)
  assert.equal(merged[0].id, 'builtin:feynman', 'pinned preset must sort first')
  assert.equal(merged[1].id, added.id, 'custom preset should appear before unpinned built-ins')

  const hits = clientMod.filterPromptPresets(merged, { query: 'PR', tab: 'mine' })
  assert.equal(hits.length, 1)
  assert.equal(hits[0].id, added.id)

  store.updatePreset(added.id, { name: 'PR 审查', body: '请逐行审查 PR：' })
  assert.equal(store.getSnapshot().customPresets[0].name, 'PR 审查')

  store.deletePreset(added.id)
  assert.equal(store.getSnapshot().customPresets.length, 0)

  // Disable -> unregisters slot
  store.update({ enabled: false })
  assert.ok(disposedCount >= 1)

  dispose()
  store.dispose()
})

test('quick-attach paperclip button defaults OFF, registers left of +, and triggers native file input', () => {
  const clientMod = loadClientModule()
  const { storage } = createMemoryStorage()
  const settingsStore = clientMod.createSettingsStore(storage, null, async () => ({ ok: false }))
  assert.equal(settingsStore.getSnapshot().quickAttachButton, false)

  const registered = []
  let disposedCount = 0
  const fakeCtx = {
    slots: {
      inject(_name, fn) {
        const d = fn()
        return () => {
          disposedCount += 1
          if (typeof d === 'function') d()
        }
      },
      register(meta, comp) {
        registered.push({ meta, comp })
        return () => { disposedCount += 1 }
      },
    },
  }

  const dispose = clientMod.installQuickAttachButton(fakeCtx, settingsStore)
  // Default OFF -> zero slot registrations
  assert.equal(registered.length, 0)

  // Enable -> registers paperclip button on conversation.input.left
  settingsStore.setSetting('quickAttachButton', true)
  assert.equal(registered.length, 1)
  assert.equal(registered[0].meta.name, 'conversation.input.left')
  assert.equal(registered[0].meta.id, 'tweakeroo-quick-attach')

  // Render button and verify clicking triggers the sibling <input type="file">
  const Btn = registered[0].comp
  const el = Btn({})
  assert.equal(el.type, 'button')
  assert.equal(el.props.className, 'dsh-tk-attach-btn')

  let filePickerClicks = 0
  const fakeFileInput = { disabled: false, click() { filePickerClicks += 1 } }
  el.props.ref.current = {
    parentElement: {
      querySelector(sel) { return sel === 'input[type="file"]' ? fakeFileInput : null },
    },
  }
  el.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(filePickerClicks, 1)

  // Disabled file input must not trigger click
  fakeFileInput.disabled = true
  el.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(filePickerClicks, 1)

  // Disable setting -> unregisters slot
  settingsStore.setSetting('quickAttachButton', false)
  assert.ok(disposedCount >= 1)

  dispose()
  settingsStore.dispose()
})

test('attachment cards default OFF, clone non-image Files on drop even when Electron __DSH_HOST_PATHS__ is frozen, and restore cleanly', () => {
  const clientMod = loadClientModule()
  assert.deepEqual(clientMod.resolveAttachmentBadge('report.pdf'), { bg: '#C93B2E', ext: 'PDF' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('spec.docx'), { bg: '#2B579A', ext: 'DOC' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('sheet.xlsx'), { bg: '#217346', ext: 'XLS' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('archive.zip'), { bg: '#7A5BB0', ext: 'ZIP' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('config.json'), { bg: '#B8860B', ext: 'JSON' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('photo.png'), { bg: '#2E7D6B', ext: 'IMG' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('app.ts'), { bg: '#2563EB', ext: 'TS' })
  assert.deepEqual(clientMod.resolveAttachmentBadge('docs/'), { bg: '#D97706', ext: 'DIR' })
  assert.equal(clientMod.formatAttachmentSize(1536), '1.5 KB')

  const { storage } = createMemoryStorage()
  const settingsStore = clientMod.createSettingsStore(storage, null)

  // Simulate Electron's Object.freeze() contextBridge.__DSH_HOST_PATHS__ where only native OS File handles have a path
  const nativeFile = { name: 'secret.docx', size: 43000, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', lastModified: 1000 }
  class FakeFile {
    constructor(parts, name, opts = {}) {
      this.parts = parts
      this.name = name
      this.type = opts.type || ''
      this.lastModified = opts.lastModified || 0
      this.size = parts[0]?.size ?? 0
    }
  }
  class FakeDataTransfer {
    constructor() {
      const list = []
      this.files = list
      this.items = { add(f) { list.push(f) } }
    }
  }
  const listeners = { capture: new Map() }
  const dispatched = []
  const fakeDoc = {
    documentElement: { attrs: {}, setAttribute(k, v) { this.attrs[k] = v }, removeAttribute(k) { delete this.attrs[k] } },
    addEventListener(type, fn, capture) {
      if (capture) listeners.capture.set(type, fn)
    },
    removeEventListener(type, fn, capture) {
      if (capture && listeners.capture.get(type) === fn) listeners.capture.delete(type)
    },
    dispatchEvent(ev) { dispatched.push(ev); return true },
  }
  const fakeGlobal = {
    __DSH_HOST_PATHS__: Object.freeze({
      pathFor(f) { return f === nativeFile ? 'C:/Users/demo/secret.docx' : '' },
    }),
    document: fakeDoc,
    File: FakeFile,
    DataTransfer: FakeDataTransfer,
  }

  const dispose = clientMod.installClaudeAttachmentCards({}, settingsStore, fakeGlobal)
  // Default OFF -> zero listeners attached
  assert.equal(listeners.capture.size, 0)

  // Enable -> attaches capture listeners and re-dispatches drop with cloned File (so pathFor returns '')
  settingsStore.setSetting('claudeAttachmentCards', true)
  assert.equal(listeners.capture.has('drop'), true)
  assert.equal(listeners.capture.has('change'), true)
  assert.equal(fakeDoc.documentElement.attrs['data-dsh-tk-ac-style'], 'claude')

  let stopped = false
  let prevented = false
  listeners.capture.get('drop')({
    dataTransfer: { files: [nativeFile], items: [] },
    target: fakeDoc,
    preventDefault() { prevented = true },
    stopImmediatePropagation() { stopped = true },
  })
  assert.equal(prevented, true)
  assert.equal(stopped, true)
  assert.equal(dispatched.length, 1)
  const cloned = dispatched[0].dataTransfer.files[0]
  assert.ok(cloned instanceof FakeFile)
  assert.equal(cloned.name, 'secret.docx')
  assert.equal(fakeGlobal.__DSH_HOST_PATHS__.pathFor(cloned), '')

  // Switching attachmentCardStyle updates attribute live
  settingsStore.setSetting('attachmentCardStyle', 'compact')
  assert.equal(fakeDoc.documentElement.attrs['data-dsh-tk-ac-style'], 'compact')

  // Disable -> removes capture listeners cleanly
  settingsStore.setSetting('claudeAttachmentCards', false)
  assert.equal(listeners.capture.size, 0)

  dispose()
  settingsStore.dispose()
})

test('P0 regressions: multiline ES import detection, single-pass paste expansion, unconditional locale hook, and host-pref-sync no-seed on failure', async () => {
  // 1. Multiline ES import stays classified as js while staying fast on large inputs
  const multilineImport = "import {\n  alpha,\n  beta,\n} from 'pkg'\nconsole.log(alpha, beta)"
  assert.equal(detectPasteExtension(multilineImport), 'js')
  const startMs = Date.now()
  detectPasteExtension('import a\n'.repeat(40000))
  assert.ok(Date.now() - startMs < 250, 'detectPasteExtension must stay bounded on large pathological input')

  // 2. Single-pass placeholder expansion must not double-replace literal badges inside pasted content
  const mod = loadClientModule()
  const expanded = mod.expandPastePlaceholders('A=【字段1】 B=【字段2】', [
    { badge: '【字段1】', fieldIndex: 1, text: 'contains 【字段2】 literally' },
    { badge: '【字段2】', fieldIndex: 2, text: 'SECOND' },
  ], 'inline')
  assert.equal(expanded, 'A=contains 【字段2】 literally B=SECOND')

  // 3. useLocaleRevision always invokes useSyncExternalStore even when no locale service is active
  let hookCalls = 0
  const fakeReact = {
    useSyncExternalStore(sub, getSnap) {
      hookCalls += 1
      const unsub = sub(() => {})
      if (typeof unsub === 'function') unsub()
      return getSnap()
    },
  }
  assert.equal(useLocaleRevision(fakeReact), 0)
  assert.equal(hookCalls, 1)

  // 4. host-pref-sync does NOT seed stale local prefs when initial GET fails, and retries once Host recovers
  const { storage } = createMemoryStorage()
  storage.setItem('dsh-tweakeroo:settings', JSON.stringify({ copyMessage: true }))
  const posts = []
  let hostOnline = false
  let postOnline = true
  const fakeFetch = async (url, init = {}) => {
    if (init.method === 'POST') {
      if (!postOnline) return { ok: false, status: 503, json: async () => ({ ok: false }) }
      posts.push(JSON.parse(init.body))
      return { ok: true, json: async () => ({ ok: true }) }
    }
    if (!hostOnline) {
      return { ok: false, status: 503, json: async () => ({ ok: false }) }
    }
    return {
      ok: true,
      json: async () => ({
        ok: true,
        settings: { clientPrefs: { 'dsh-tweakeroo:settings': JSON.stringify({ copyMessage: false }) } },
      }),
    }
  }
  const sync = createHostSyncedStorage(storage, { location: { origin: 'http://127.0.0.1:3000' }, fetch: fakeFetch }, fakeFetch)
  try {
    await sync.hydrateFromHost()
    assert.equal(posts.length, 0, 'failed GET must never POST stale local prefs to Host')

    // Host comes back online; hydrate applies Host state without overwriting it with stale local copyMessage: true
    hostOnline = true
    await sync.hydrateFromHost()
    assert.equal(JSON.parse(storage.getItem('dsh-tweakeroo:settings')).copyMessage, false)
    assert.equal(posts.length, 0, 'recovered GET with existing Host prefs must not seed stale local values')

    // Failed flush keeps patch queued and succeeds when flushed again once Host POST recovers
    postOnline = false
    sync.storage.setItem('dsh-tweakeroo:settings', JSON.stringify({ copyMessage: true }))
    await sync.flushPending()
    assert.equal(posts.length, 0)
    postOnline = true
    await sync.flushPending()
    assert.equal(posts.length, 1)
    assert.equal(JSON.parse(posts[0].clientPrefsPatch['dsh-tweakeroo:settings']).copyMessage, true)
  } finally {
    sync.dispose()
  }

  // 5. User edit queued while initial GET is in flight schedules a capped retry if that GET fails
  const { storage: storage2 } = createMemoryStorage()
  let resolveGet
  const scheduledDelays = []
  const origSetTimeout = globalThis.setTimeout
  const origClearTimeout = globalThis.clearTimeout
  globalThis.setTimeout = (fn, ms) => {
    scheduledDelays.push(ms)
    return { unref() {}, __fn: fn }
  }
  globalThis.clearTimeout = () => {}
  const pendingFetch = async (_url, init = {}) => {
    if (init.method === 'POST') return { ok: true, json: async () => ({ ok: true }) }
    return new Promise((resolve) => { resolveGet = resolve })
  }
  const sync2 = createHostSyncedStorage(storage2, { location: { origin: 'http://127.0.0.1:3000' }, fetch: pendingFetch }, pendingFetch)
  try {
    const hydrateP = sync2.hydrateFromHost()
    sync2.storage.setItem('dsh-tweakeroo:settings', JSON.stringify({ copyMessage: true }))
    resolveGet({ ok: false, status: 503, json: async () => ({ ok: false }) })
    await hydrateP
    assert.deepEqual(scheduledDelays, [5000])
  } finally {
    sync2.dispose()
    globalThis.setTimeout = origSetTimeout
    globalThis.clearTimeout = origClearTimeout
  }
})
