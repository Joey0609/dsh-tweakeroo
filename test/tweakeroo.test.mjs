import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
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
import { applyAssemblyRules, COMPACT_DATE_CONTEXT_NAME } from '../src/host/context-injector.js'
import { stripOuterCodeFence, buildPolishSystemPrompt } from '../src/host/prompt-polish-service.js'
import { createArchiveCleanerService } from '../src/host/archive-cleaner-service.js'
import { createPasteDockService, detectPasteExtension } from '../src/host/paste-dock-service.js'
import { createSoundService } from '../src/host/sound-service.js'
import { createLanAccessService, buildCandidatePorts } from '../src/host/lan-access-service.js'
import { renderQrSvg } from '../src/host/qr-svg.js'

function createFakeReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children }
    },
    useRef(init) { return { current: init } },
    useState(init) {
      return [typeof init === 'function' ? init() : init, () => {}]
    },
    useEffect() {},
    useCallback(fn) { return fn },
    useMemo(fn) { return fn() },
    useSyncExternalStore(subscribe, getSnapshot) {
      return getSnapshot()
    },
  }
}

function loadClientModule() {
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  let registered = null
  const prevWindow = globalThis.window
  globalThis.window = {
    __ModuleLoader__: {
      load(spec) {
        registered = spec
      },
    },
  }
  try {
    vm.runInThisContext(code, { filename: 'lib/client.js' })
  } finally {
    if (prevWindow === undefined) delete globalThis.window
    else globalThis.window = prevWindow
  }
  assert.ok(registered, 'client.js must register with window.__ModuleLoader__.load')
  assert.equal(registered.id, 'dsh-tweakeroo')
  assert.equal(typeof registered.factory, 'function')
  const fakeReact = createFakeReact()
  return registered.factory((id) => (id === 'react' ? fakeReact : {}))
}

const {
  WORKSPACE_VIEW_STORAGE_KEY,
  TWEAKEROO_SETTINGS_STORAGE_KEY,
  TWEAKEROO_PINNED_WORKSPACES_KEY,
  createSettingsStore,
  createPinnedWorkspacesStore,
  installWorkspaceRecencySort,
  parseTweakerooSettings,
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
  LOCALE_NS,
  bindLocale,
  t,
  normalizeDirPath,
  getTempDirButtonStates,
  parseNotifySoundSettings,
  hasAnyNotifyOrSoundEnabled,
  createNotifySoundStore,
  classifyPendingInteraction,
  installNotifySoundEngine,
  playNotificationSound,
  name,
  inject,
  apply,
} = loadClientModule()

function makeSession(id, updatedAt, extra = {}) {
  return {
    id,
    updatedAt,
    blank: false,
    origin: 'user',
    retainedBy: {},
    ...extra,
  }
}

function makeWorkspace(workspaceId, path, sessionIds) {
  return {
    workspaceId,
    path,
    title: workspaceId,
    sessionIds,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function createMemoryStorage() {
  const map = new Map()
  const proto = {
    getItem(k) { return map.has(k) ? map.get(k) : null },
    setItem(k, v) { map.set(k, String(v)) },
  }
  return { storage: Object.create(proto), proto, map }
}

test('client.js registers cleanly with DSH __ModuleLoader__ contract as dsh-tweakeroo', () => {
  assert.equal(name, 'tweakeroo-client')
  assert.deepEqual(inject, ['workspaces', 'sessions', 'slots'])
  assert.equal(typeof apply, 'function')
})

test('parseTweakerooSettings defaults ALL tweaks to OFF (no-op on fresh load)', () => {
  assert.deepEqual(parseTweakerooSettings(null), {
    workspaceRecentSort: false,
    workspacePinButton: false,
    removeTimeContext: false,
    timeContextMode: 'default',
    tempWorkspaceSession: false,
    quickAttachButton: false,
  })
  assert.deepEqual(parseTweakerooSettings('not-json'), {
    workspaceRecentSort: false,
    workspacePinButton: false,
    removeTimeContext: false,
    timeContextMode: 'default',
    tempWorkspaceSession: false,
    quickAttachButton: false,
  })
  assert.deepEqual(
    parseTweakerooSettings(JSON.stringify({
      workspaceRecentSort: true,
      workspacePinButton: true,
      removeTimeContext: true,
      tempWorkspaceSession: true,
      quickAttachButton: true,
    })),
    {
      workspaceRecentSort: true,
      workspacePinButton: true,
      removeTimeContext: true,
      timeContextMode: 'remove',
      tempWorkspaceSession: true,
      quickAttachButton: true,
    },
  )
})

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

test('client settings store syncs removeTimeContext with host route', async () => {
  const { storage } = createMemoryStorage()
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body })
    if (init.method === 'GET') {
      return { ok: true, json: async () => ({ ok: true, settings: { removeTimeContext: true } }) }
    }
    const parsed = JSON.parse(init.body)
    return { ok: true, json: async () => ({ ok: true, settings: parsed }) }
  }
  const store = createSettingsStore(storage, { location: { origin: 'http://127.0.0.1:3000' } }, fakeFetch)
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(store.getSnapshot().removeTimeContext, true)

  store.setSetting('removeTimeContext', false)
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(store.getSnapshot().removeTimeContext, false)
  assert.ok(calls.some(c => c.method === 'POST' && JSON.parse(c.body).removeTimeContext === false))
  store.dispose()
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
    let setBody = ''
    const setP = routes.get(TEMP_WORKSPACE_ROUTE).handler(setReq, { writeHead() {}, end(d) { setBody = d } })
    setReq.emit('data', Buffer.from(JSON.stringify({ action: 'set-dir', dir: customRoot })))
    setReq.emit('end')
    await setP
    assert.equal(JSON.parse(setBody).rootDir, customRoot)

    const allocReq = new EventEmitter()
    allocReq.method = 'POST'
    let allocBody = ''
    const allocP = routes.get(TEMP_WORKSPACE_ROUTE).handler(allocReq, { writeHead() {}, end(d) { allocBody = d } })
    allocReq.emit('data', Buffer.from('{}'))
    allocReq.emit('end')
    await allocP
    assert.ok(JSON.parse(allocBody).cwd.startsWith(customRoot))

    const resetReq = new EventEmitter()
    resetReq.method = 'POST'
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

test('apply registers "更多设置" settings.section, plugins.bundle.config, and workspace pin context menu', () => {
  const registeredSlots = []
  const registeredMenus = []
  const slots = {
    inject(slotName, register) {
      register()
    },
    register(opts, component) {
      registeredSlots.push({ opts, component })
      return () => {}
    },
  }
  const contextMenus = {
    register(def) {
      registeredMenus.push(def)
      return () => {}
    },
  }
  const effects = []
  const ctx = {
    workspaces: {
      list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} },
    },
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} },
    },
    slots,
    contextMenus,
    effect(fn) {
      effects.push(fn())
    },
  }

  apply(ctx)

  const settingsSlot = registeredSlots.find(entry => entry.opts.name === 'settings.section')
  assert.ok(settingsSlot, 'must register settings.section')
  assert.equal(settingsSlot.opts.id, 'tweakeroo')
  assert.equal(settingsSlot.opts.locale, LOCALE_NS)
  assert.equal(typeof settingsSlot.opts.label, 'function')
  assert.equal(settingsSlot.opts.label(), '更多设置')
  const rendered = settingsSlot.component()
  assert.equal(rendered.type, 'div')

  const bundleSlot = registeredSlots.find(entry => entry.opts.name === 'plugins.bundle.config')
  assert.ok(bundleSlot, 'must register plugins.bundle.config')
  assert.equal(bundleSlot.opts.key, 'dsh-tweakeroo')
  assert.equal(bundleSlot.component({ view: 'summary' }), null)
  assert.ok(bundleSlot.component({ view: 'detail' }))

  const pinMenu = registeredMenus.find(m => m.id === 'tweakeroo.workspace-pin')
  assert.ok(pinMenu, 'must register workspace pin context menu')
  assert.equal(pinMenu.target, 'workspace')
  // Default OFF: context menu returns empty array when workspacePinButton is false.
  assert.deepEqual(pinMenu.resolve({ workspaceId: 'ws-1' }), [])

  for (const cleanup of effects) cleanup()
})

test('i18n registers zh/en dictionaries with ctx.locale and switches reactively', () => {
  const registered = new Map()
  let activeLang = 'zh'
  let revision = 0
  let disposed = false
  const listeners = new Set()

  const locale = {
    register(ns, dicts) {
      registered.set(ns, dicts)
      return () => {
        disposed = true
        registered.delete(ns)
      }
    },
    bind(ns) {
      return (key) => {
        const entry = registered.get(ns)
        return entry?.[activeLang]?.[key] ?? key
      }
    },
    getSnapshot() {
      return { locale: activeLang, revision }
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }

  const cleanup = bindLocale({ locale })
  assert.ok(registered.has(LOCALE_NS), 'must register tweakeroo locale namespace')
  assert.ok(registered.get(LOCALE_NS).zh, 'must include zh dictionary')
  assert.ok(registered.get(LOCALE_NS).en, 'must include en dictionary')

  // Default zh
  assert.equal(t('section.label'), '更多设置')
  assert.equal(t('tab.general'), '基础微调')
  assert.equal(t('general.paste.linesUnit', { n: 15 }), '15 行')
  assert.equal(t('paste.meta', { chars: '1.2k', lines: 20 }), '1.2k字·20行')

  // Switch to en
  activeLang = 'en'
  revision += 1
  for (const fn of listeners) fn()

  assert.equal(t('section.label'), 'More Settings')
  assert.equal(t('tab.general'), 'General')
  assert.equal(t('general.paste.linesUnit', { n: 15 }), '15 lines')
  assert.equal(t('paste.meta', { chars: '1.2k', lines: 20 }), '1.2kch · 20L')
  assert.equal(t('pin.action'), 'Pin workspace')
  assert.equal(t('tempWs.menuItem'), 'Work without workspace')

  // Every key in zh exists in en and vice versa.
  const zhKeys = Object.keys(registered.get(LOCALE_NS).zh).sort()
  const enKeys = Object.keys(registered.get(LOCALE_NS).en).sort()
  assert.deepEqual(enKeys, zhKeys, 'zh and en dictionaries must have identical key sets')

  cleanup()
  assert.equal(disposed, true)
})

test('temp workspace directory buttons disable Save when unchanged and Reset when at default', () => {
  const def = 'C:\\Users\\demo\\.dsh\\tweakeroo\\temp-workspaces'

  // Not yet loaded -> both disabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: '', currentDir: '', defaultDir: '', dirSaving: false, dirLoaded: false }),
    { saveDisabled: true, resetDisabled: true },
  )

  // At default (exact match, or trailing slash / slash direction / Windows drive case)
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: def, currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: true },
  )
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'c:/Users/demo/.dsh/tweakeroo/temp-workspaces/', currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: true },
  )

  // At default, user types a custom path -> Save enabled, Reset enabled (to revert input to default)
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'D:\\tmp-chats', currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: false, resetDisabled: false },
  )

  // Saved custom path, input unchanged -> Save disabled, Reset enabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'D:\\tmp-chats', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: false },
  )
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'd:/tmp-chats/', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: false },
  )

  // Saved custom path, user edits input to another custom path -> both enabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'E:\\other', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: false, resetDisabled: false },
  )

  assert.equal(normalizeDirPath('  C:\\Foo\\Bar\\  '), 'c:/foo/bar')
  assert.equal(normalizeDirPath('/tmp/work///'), '/tmp/work')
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

test('settings search filters across all tabs by zh/en title, description, and aliases', () => {
  const { filterSettingsSearch, SETTINGS_SEARCH_INDEX, t } = loadClientModule()
  // Every indexed titleKey and descKey MUST resolve to a real translated string (never a raw key).
  for (const entry of SETTINGS_SEARCH_INDEX) {
    assert.notEqual(t(entry.titleKey), entry.titleKey, `missing i18n titleKey: ${entry.titleKey}`)
    assert.notEqual(t(entry.descKey), entry.descKey, `missing i18n descKey: ${entry.descKey}`)
  }

  assert.deepEqual(filterSettingsSearch(''), [])

  const removeHits = filterSettingsSearch('移除')
  assert.ok(removeHits.some((item) => item.id === 'time-context'))

  const compactHits = filterSettingsSearch('简化')
  assert.ok(compactHits.some((item) => item.id === 'time-context'))

  const polishHits = filterSettingsSearch('润色')
  assert.ok(polishHits.some((item) => item.id === 'prompt-polish' && item.tab === 'general'))

  const lanHits = filterSettingsSearch('3081')
  assert.ok(lanHits.some((item) => item.id === 'lan-access' && item.tab === 'general'))

  const soundHits = filterSettingsSearch('提示音')
  assert.ok(soundHits.some((item) => item.tab === 'notify'))

  const contextHits = filterSettingsSearch('system prompt')
  assert.ok(contextHits.some((item) => item.id === 'context-sections' && item.tab === 'context'))

  const multiToken = filterSettingsSearch('局域网 密码')
  assert.ok(multiToken.some((item) => item.id === 'lan-password'))

  assert.deepEqual(filterSettingsSearch('nonexistent-xyz-999'), [])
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

  // Mode 2: replace with 【字段N：文件地址】
  assert.equal(
    expandPastePlaceholders(draft, entries, 'file-path'),
    '请对比 【字段1：C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p1.txt】 和 【字段2：C:\\Users\\demo\\.dsh\\tweakeroo\\paste\\p2.txt】 的差异',
  )

  // Verify wrapKeyboardForSubmit preserves ES class private fields, prototype getters, and prototype methods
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
  assert.equal(wrappedKb.bindFilePicker(() => {}), 'bound')
  assert.equal(wrappedKb.submit('queue', 'enter'), 'ok')
  assert.equal(expandedBeforeSubmit, true)
  assert.deepEqual(realKb.getSubmitted(), [{ mode: 'queue', trigger: 'enter' }])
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

test('client apply never accesses uninjected Cordis properties (strict uiSession/remote inject guard)', () => {
  const clientMod = loadClientModule()
  const declared = new Set(clientMod.inject ?? [])
  const injectedServices = {
    workspaces: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    slots: { inject: () => () => {}, register: () => () => {}, wrap: () => () => {} },
  }
  const disposers = []
  const makeStrictCtx = (allowedSet, extraServices = {}) => new Proxy({
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
      return () => {}
    },
    inject(deps, cb) {
      const childAllowed = new Set([...allowedSet, ...deps])
      const childServices = { ...extraServices }
      if (deps.includes('uiSession')) {
        childServices.uiSession = {
          sessionStatus: { getSnapshot: () => new Map(), subscribe: () => () => {} },
        }
      }
      if (deps.includes('remote')) {
        childServices.remote = { $on: () => () => {} }
      }
      cb(makeStrictCtx(childAllowed, childServices))
      return () => {}
    },
    get(name) {
      if (allowedSet.has(name)) return extraServices[name] ?? injectedServices[name]
      return undefined
    },
  }, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && prop in target) return Reflect.get(target, prop, receiver)
      if (typeof prop === 'string' && allowedSet.has(prop)) {
        return extraServices[prop] ?? injectedServices[prop]
      }
      if (typeof prop === 'string' && ['uiSession', 'remote', 'locale', 'uiWorkspace', 'connection'].includes(prop)) {
        throw new Error(`cannot get property "${prop}" without inject`)
      }
      return undefined
    },
  })

  // Must NOT throw "cannot get property 'uiSession' without inject"
  clientMod.apply(makeStrictCtx(declared))
  for (const d of disposers) d()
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
  assert.equal(polishFetches[0].body.draft, '密码改为默认随机6位')

  const overlayTree = Overlay({ sessionId: 'sess-1', inputActions })
  assert.ok(overlayTree, 'overlay renders preview sheet after polish completes')
  const overlayBtns = findNodes(overlayTree, (n) => n.type === 'button')
  const applyBtn = overlayBtns[overlayBtns.length - 1]
  applyBtn.props.onClick()
  assert.equal(appliedDraft, '请实现自动生成6位随机数字密码并支持最低4位校验。')

  disposeEngine()
  store.dispose()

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

  const res = await svc.polish({ draft: '帮我修一下登录bug', style: 'engineering' })
  assert.equal(res.style, 'engineering')
  assert.equal(res.model.provider, 'deepseek')
  assert.equal(res.polished, '请排查并修复登录流程中的异常，定位根因后补充单元测试验证。')
  assert.equal(seenCalls.length, 1)
  assert.equal(configuredControls?.reasoningEffort, 'low')
  assert.equal(PROMPT_POLISH_ROUTE, '/plugins/tweakeroo/prompt-polish')
})

test('SelectDropdown renders custom animated combobox with grouped options and replaces native select', async () => {
  const { createUiPrimitives } = await import('../src/client/ui/primitives.js')
  const stateSlots = []
  let cursor = 0
  const statefulReact = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) }
    },
    useRef(init) {
      const idx = cursor++
      if (!(idx in stateSlots)) stateSlots[idx] = { current: init }
      return stateSlots[idx]
    },
    useState(init) {
      const idx = cursor++
      if (!(idx in stateSlots)) stateSlots[idx] = typeof init === 'function' ? init() : init
      const setter = (next) => {
        stateSlots[idx] = typeof next === 'function' ? next(stateSlots[idx]) : next
      }
      return [stateSlots[idx], setter]
    },
    useEffect() {},
  }
  const { SelectDropdown } = createUiPrimitives(statefulReact, null)

  let selected = 'chime'
  const groups = [
    { label: '', options: [{ value: 'none', label: '无' }, { value: 'chime', label: '清脆叮咚' }] },
    { label: '自定义提示音', options: [{ value: 'custom:ding.mp3', label: 'ding.mp3' }] },
  ]
  const renderTree = () => {
    cursor = 0
    return SelectDropdown({
      value: selected,
      groups,
      ariaLabel: '任务完成提示音',
      onChange: (next) => { selected = next },
    })
  }
  const findAll = (node, pred, acc = []) => {
    if (!node || typeof node !== 'object') return acc
    if (pred(node)) acc.push(node)
    for (const c of node.children || []) findAll(c, pred, acc)
    return acc
  }

  const closedTree = renderTree()
  const trigger = findAll(closedTree, (n) => n.props?.role === 'combobox')[0]
  assert.ok(trigger, 'should render combobox trigger button')
  assert.equal(trigger.props['aria-expanded'], false)
  assert.equal(findAll(closedTree, (n) => n.props?.role === 'listbox').length, 0)

  // Force open + mounted to inspect listbox options and selection
  trigger.props.onClick()
  stateSlots[6] = true // mounted
  stateSlots[7] = true // visible
  const openTree = renderTree()
  const listbox = findAll(openTree, (n) => n.props?.role === 'listbox')[0]
  assert.ok(listbox, 'should render listbox menu when open')
  const options = findAll(listbox, (n) => n.props?.role === 'option')
  assert.equal(options.length, 3)
  assert.equal(options[1].props['aria-selected'], true)

  // Clicking third option selects custom sound
  options[2].props.onClick()
  assert.equal(selected, 'custom:ding.mp3')

  // Verify no native <select> remains in settings UI files
  for (const rel of ['src/client/ui/NotifySoundTab.js', 'src/client/ui/PromptPolishCard.js', 'src/client/ui/LanAccessCard.js']) {
    const src = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
    assert.equal(src.includes("'select'"), false, `${rel} should not use native <select>`)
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
    const installedVersions = []
    const svc = createAboutDshService({
      dshHome: tempHome,
      fetchFn: fakeFetch,
      now: () => new Date('2026-12-14T06:00:00Z').getTime(),
      currentVersionOverride: '0.2.2-rc.5',
      platformOverride: 'win32',
      archOverride: 'x64',
      isDesktopOverride: false,
      execInstallFn: async (ver) => { installedVersions.push(ver); return 'ok' },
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

    // Valid semver install succeeds; invalid string rejected
    const ins = await svc.installVersion('v0.3.0-rc.1')
    assert.equal(ins.installed, true)
    assert.deepEqual(installedVersions, ['0.3.0-rc.1'])
    await assert.rejects(() => svc.installVersion('0.3.0; rm -rf /'), /Invalid version/)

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
    const aboutSrc = readFileSync(new URL('../src/client/ui/AboutDshTab.js', import.meta.url), 'utf8')
    const zhSrc = readFileSync(new URL('../src/client/locales/zh.js', import.meta.url), 'utf8')
    for (const forbidden of ['点「检查更新」后可从弹窗选择要安装的版本', '每日首次打开自动拉取', '最多 10 个版本']) {
      assert.equal(aboutSrc.includes(forbidden), false)
      assert.equal(zhSrc.includes(forbidden), false)
    }
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
})

test('createHostSyncedStorage syncs all client tweak settings between Desktop and LAN browser origins via Host', async () => {
  const clientMod = loadClientModule()
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-sync-'))
  const settingsPath = join(tempDir, 'tweakeroo.json')
  const routes = new Map()
  const hostDisposers = []
  const fakeCtx = {
    on: () => () => {},
    effect: (fn) => {
      const d = fn()
      if (typeof d === 'function') hostDisposers.push(d)
      return () => {}
    },
    inject(deps, cb) {
      if (Array.isArray(deps) && deps.includes('webServer')) {
        cb({
          webServer: {
            register(route) {
              routes.set(route.path, route.handler)
              return () => { routes.delete(route.path) }
            },
          },
        })
      }
    },
  }
  applyHost(fakeCtx, { settingsPath, dshHome: tempDir })

  const hostFetch = async (url, init = {}) => {
    const u = new URL(url, 'http://127.0.0.1:3081')
    const handler = routes.get(u.pathname)
    assert.ok(handler, `route ${u.pathname} should exist`)
    const req = new EventEmitter()
    req.method = init.method || 'GET'
    req.url = u.pathname + u.search
    let statusCode = 200
    let bodyOut = ''
    const res = {
      writeHead(code) { statusCode = code },
      end(chunk) { bodyOut = String(chunk || '') },
    }
    const done = handler(req, res)
    if (init.body) req.emit('data', Buffer.from(init.body, 'utf8'))
    req.emit('end')
    await done
    return {
      ok: statusCode >= 200 && statusCode < 300,
      status: statusCode,
      async json() { return JSON.parse(bodyOut) },
    }
  }

  try {
    // 1. Desktop browser already had tweaks enabled in its localStorage before upgrading
    const desktopRaw = createMemoryStorage()
    desktopRaw.storage.setItem('dsh-tweakeroo:settings', JSON.stringify({ workspaceRecentSort: true, quickAttachButton: true }))
    desktopRaw.storage.setItem('dsh-tweakeroo:prompt-presets', JSON.stringify({ enabled: true, customPresets: [{ id: 'custom:1', name: 'MyPreset', category: 'custom', body: 'Hello' }] }))
    desktopRaw.storage.setItem('dsh-tweakeroo:pinned-workspaces', JSON.stringify(['ws-top']))

    const desktopSync = clientMod.createHostSyncedStorage(desktopRaw.storage, null, hostFetch)
    const desktopSettings = clientMod.createSettingsStore(desktopSync.storage, desktopSync.win, hostFetch)
    const desktopPresets = clientMod.createPromptPresetsStore(desktopSync.storage, desktopSync.win)
    await desktopSync.hydrateFromHost()
    assert.equal(desktopSettings.getSnapshot().workspaceRecentSort, true)
    assert.equal(desktopSettings.getSnapshot().quickAttachButton, true)
    assert.equal(desktopPresets.getSnapshot().enabled, true)

    // 2. Fresh LAN browser (different origin -> empty localStorage) hydrates ALL tweaks from Host
    const lanRaw = createMemoryStorage()
    const lanSync = clientMod.createHostSyncedStorage(lanRaw.storage, null, hostFetch)
    const lanSettings = clientMod.createSettingsStore(lanSync.storage, lanSync.win, hostFetch)
    const lanPresets = clientMod.createPromptPresetsStore(lanSync.storage, lanSync.win)
    const lanPinned = clientMod.createPinnedWorkspacesStore(lanSync.storage, lanSync.win)
    const lanEffort = clientMod.createEffortSliderStore(lanSync.storage, lanSync.win)
    await lanSync.hydrateFromHost()

    assert.equal(lanSettings.getSnapshot().workspaceRecentSort, true, 'LAN inherits workspaceRecentSort')
    assert.equal(lanSettings.getSnapshot().quickAttachButton, true, 'LAN inherits quickAttachButton')
    assert.equal(lanPresets.getSnapshot().enabled, true, 'LAN inherits prompt-presets enabled')
    assert.equal(lanPresets.getSnapshot().customPresets.length, 1, 'LAN inherits custom presets')
    assert.deepEqual(lanPinned.getSnapshot(), ['ws-top'], 'LAN inherits pinned workspaces')

    // 3. Changing a setting on LAN browser persists back to Host for Desktop/other browsers
    lanEffort.update({ enabled: true, style: 'aurora' })
    await lanSync.flushPending()

    const thirdRaw = createMemoryStorage()
    const thirdSync = clientMod.createHostSyncedStorage(thirdRaw.storage, null, hostFetch)
    const thirdEffort = clientMod.createEffortSliderStore(thirdSync.storage, thirdSync.win)
    await thirdSync.hydrateFromHost()
    assert.equal(thirdEffort.getSnapshot().enabled, true)
    assert.equal(thirdEffort.getSnapshot().style, 'aurora')

    desktopSettings.dispose()
    desktopPresets.dispose()
    desktopSync.dispose()
    lanSettings.dispose()
    lanPresets.dispose()
    lanPinned.dispose()
    lanEffort.dispose()
    lanSync.dispose()
    thirdEffort.dispose()
    thirdSync.dispose()
  } finally {
    for (const d of hostDisposers) d()
    rmSync(tempDir, { recursive: true, force: true })
  }
})
