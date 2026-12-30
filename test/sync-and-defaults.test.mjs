import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ARCHIVE_CLEANER_ROUTE,
  SETTINGS_ROUTE,
  apply as applyHost,
} from '../lib/index.js'
import { createMemoryStorage, loadClientModule } from './helpers.mjs'
import { followupOptions } from '../src/host/services/followup-options.js'
const followupDefaults = { suggestionOptions: followupOptions(), selectionOptions: followupOptions(null, true) }

const {
  TWEAKEROO_SETTINGS_STORAGE_KEY,
  createSettingsStore,
  parseTweakerooSettings,
  parseSmoothStreamSettings,
  parsePasteDockSettings,
  parseEffortSliderSettings,
  parseNotifySoundSettings,
  name,
  inject,
  apply,
} = loadClientModule()

test('client.js registers cleanly with DSH __ModuleLoader__ contract as dsh-tweakeroo', () => {
  assert.equal(name, 'tweakeroo-client')
  assert.deepEqual(inject, ['workspaces', 'sessions', 'slots'])
  assert.equal(typeof apply, 'function')
})

const portableDefaults = {
  workspaceAppearanceMap: {}, workspaceEmojiSlots: [], activeSessionColor: '', activeSessionHighlight: false, workspaceColors: false, workspaceIcons: false, promptStash: false,
  composerFullscreen: false, messageTimestamp: false,
}

test('v1.4 opt-ins, workspace icons and existing toggles survive partial updates and reload', () => {
  const storage = Object.assign(createMemoryStorage().storage, { __isHostSynced: true })
  const store = createSettingsStore(storage)
  const { workspaceAppearanceMap, workspaceEmojiSlots, activeSessionColor, ...flags } = portableDefaults
  const appearance = { project: { color: '#3979d8', icon: 'chip' } }
  store.setSetting('composerEasterEggs', true)
  store.setSetting('workspaceAppearanceMap', appearance)
  for (const key of Object.keys(flags)) store.setSetting(key, true)
  const saved = parseTweakerooSettings(storage.getItem(TWEAKEROO_SETTINGS_STORAGE_KEY))
  for (const key of Object.keys(flags)) assert.equal(saved[key], true, key)
  assert.deepEqual(saved.workspaceAppearanceMap, appearance)
  assert.equal(saved.composerEasterEggs, true)
  store.dispose()
})

test('the emoji palette and selected workspace icon persist together across reloads', () => {
  const storage = Object.assign(createMemoryStorage().storage, { __isHostSynced: true })
  const store = createSettingsStore(storage)
  let changes = 0
  store.subscribe(() => changes++)
  const slots = ['', '🧑🏽‍💻', '', '', '', '', '', '🧪']
  const map = { a: { icon: '🧪', color: '#abcdef' } }
  store.setWorkspaceAppearance(map, slots)
  assert.equal(changes, 1)
  store.setSetting('workspaceIcons', true)
  store.dispose()
  const restored = createSettingsStore(storage)
  assert.deepEqual(restored.getSnapshot().workspaceEmojiSlots, slots)
  assert.deepEqual(restored.getSnapshot().workspaceAppearanceMap, map)
  restored.setWorkspaceAppearance(map, [])
  assert.deepEqual(restored.getSnapshot().workspaceEmojiSlots, [])
  assert.deepEqual(restored.getSnapshot().workspaceAppearanceMap, map)
  restored.dispose()
})

test('appearance-only writes and storage events keep unrelated feature subscribers idle', () => {
  const storage = Object.assign(createMemoryStorage().storage, { __isHostSynced: true })
  let receive
  const store = createSettingsStore(storage, {
    addEventListener(type, fn) { if (type === 'storage') receive = fn },
    removeEventListener(type, fn) { if (receive === fn) receive = null },
  })
  const { features } = store
  const original = features.getSnapshot()
  let all = 0, updates = 0
  store.subscribe(() => all++)
  const unsubscribe = features.subscribe(() => updates++)
  const map = { a: { color: '#123456', icon: 'chip' } }
  store.setWorkspaceAppearance(map)
  store.setSetting('workspaceEmojiSlots', ['🦀'])
  store.setWorkspaceAppearance(map, ['🦀'])
  assert.equal(all, 2)
  assert.deepEqual(parseTweakerooSettings(storage.getItem(TWEAKEROO_SETTINGS_STORAGE_KEY)).workspaceAppearanceMap, map)
  const remote = patch => receive({ key: TWEAKEROO_SETTINGS_STORAGE_KEY, newValue: JSON.stringify({ ...store.getSnapshot(), ...patch }) })
  remote({ workspaceAppearanceMap: { b: { icon: '🦀' } } })
  assert.equal(all, 3)
  assert.equal(updates, 0)
  assert.equal(features.getSnapshot(), original)
  assert.equal(store.getSnapshot().workspaceAppearanceMap.b.icon, '🦀')
  remote({ workspaceAppearanceMap: map, workspaceIcons: true })
  assert.equal(updates, 1)
  assert.equal(features.getSnapshot().workspaceIcons, true)
  features.setSetting('workspaceColors', true)
  assert.equal(updates, 2)
  assert.equal(store.getSnapshot().workspaceColors, true)
  assert.deepEqual(store.getSnapshot().workspaceAppearanceMap, map)
  unsubscribe()
  features.setSetting('workspaceIcons', false)
  assert.equal(updates, 2)
  store.dispose()
  assert.equal(receive, null)
})

test('parseTweakerooSettings defaults ALL tweaks to OFF (no-op on fresh load)', () => {
  assert.deepEqual(parseTweakerooSettings(null), {
    ...portableDefaults,
    archiveDelete: false,
    ...followupDefaults,
    workspaceRecentSort: false,
    workspaceRunningFirst: false,
    workspacePinButton: false,
    removeTimeContext: false,
    timeContextMode: 'default',
    tempWorkspaceSession: false,
    quickAttachButton: false,
    smartList: false,
    composerEasterEggs: false,
    preciseCacheHit: false,
    contextPanel: false,
    connectorMonitor: false,
    sessionFind: false,
    enterForNewline: false,
    claudeAttachmentCards: false,
    attachmentCardStyle: 'claude',
    followupSuggestions: false, followupCount: 3, followupPosition: 'tail', selectionFollowup: false,
  })
  assert.deepEqual(parseTweakerooSettings('not-json'), {
    ...portableDefaults,
    archiveDelete: false,
    ...followupDefaults,
    workspaceRecentSort: false,
    workspaceRunningFirst: false,
    workspacePinButton: false,
    removeTimeContext: false,
    timeContextMode: 'default',
    tempWorkspaceSession: false,
    quickAttachButton: false,
    smartList: false,
    composerEasterEggs: false,
    preciseCacheHit: false,
    contextPanel: false,
    connectorMonitor: false,
    sessionFind: false,
    enterForNewline: false,
    claudeAttachmentCards: false,
    attachmentCardStyle: 'claude',
    followupSuggestions: false, followupCount: 3, followupPosition: 'tail', selectionFollowup: false,
  })
  assert.deepEqual(
    parseTweakerooSettings(JSON.stringify({
      workspaceRecentSort: true,
      workspaceRunningFirst: true,
      workspacePinButton: true,
      removeTimeContext: true,
      tempWorkspaceSession: true,
      quickAttachButton: true,
      smartList: true,
      composerEasterEggs: true,
      preciseCacheHit: true,
      contextPanel: true,
      archiveDelete: true,
      connectorMonitor: true,
      sessionFind: true,
      enterForNewline: true,
      claudeAttachmentCards: true,
      attachmentCardStyle: 'compact',
      followupSuggestions: true, followupCount: 2, followupPosition: 'input', selectionFollowup: true,
    })),
    {
      ...portableDefaults,
      ...followupDefaults,
      workspaceRecentSort: true,
      workspaceRunningFirst: true,
      workspacePinButton: true,
      removeTimeContext: true,
      timeContextMode: 'remove',
      tempWorkspaceSession: true,
      quickAttachButton: true,
      smartList: true,
      composerEasterEggs: true,
      preciseCacheHit: true,
      contextPanel: true,
      archiveDelete: true,
      connectorMonitor: true,
      sessionFind: true,
      enterForNewline: true,
      claudeAttachmentCards: true,
      attachmentCardStyle: 'compact',
      followupSuggestions: true, followupCount: 2, followupPosition: 'input', selectionFollowup: true,
    },
  )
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

test('contextPanel preference defaults off and persists through updates and reload', () => {
  const storage = Object.assign(createMemoryStorage().storage, { __isHostSynced: true })
  const store = createSettingsStore(storage)
  assert.equal(store.getSnapshot().contextPanel, false)
  store.setSetting('contextPanel', true)
  assert.equal(store.getSnapshot().contextPanel, true)
  assert.equal(parseTweakerooSettings(storage.getItem(TWEAKEROO_SETTINGS_STORAGE_KEY)).contextPanel, true)
  store.dispose()

  const restored = createSettingsStore(storage)
  assert.equal(restored.getSnapshot().contextPanel, true)
  restored.dispose()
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
    req.headers = { ...(init.headers || {}) }
    if (req.method === 'POST' && !req.headers['content-type']) req.headers['content-type'] = 'application/json'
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
    desktopRaw.storage.setItem('dsh-tweakeroo:settings', JSON.stringify({ workspaceRecentSort: true, quickAttachButton: true, smartList: true, enterForNewline: true, contextPanel: true, workspaceEmojiSlots: ['', '🚀'], activeSessionHighlight: true, activeSessionColor: '#345678' }))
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
    assert.equal(lanSettings.getSnapshot().smartList, true)
    assert.deepEqual(lanSettings.getSnapshot().workspaceEmojiSlots, ['', '🚀'])
    assert.equal(lanSettings.getSnapshot().enterForNewline, true)
    assert.equal(lanSettings.getSnapshot().contextPanel, true)
    assert.equal(lanSettings.getSnapshot().activeSessionHighlight, true)
    assert.equal(lanSettings.getSnapshot().activeSessionColor, '#345678')
    assert.equal(lanPresets.getSnapshot().enabled, true, 'LAN inherits prompt-presets enabled')
    assert.equal(lanPresets.getSnapshot().customPresets.length, 1, 'LAN inherits custom presets')
    assert.deepEqual(lanPinned.getSnapshot(), ['ws-top'], 'LAN inherits pinned workspaces')

    // 3. Changing a setting on LAN browser persists back to Host for Desktop/other browsers
    lanEffort.update({ enabled: true, style: 'aurora' })
    lanSettings.setSetting('activeSessionHighlight', false)
    lanSettings.setSetting('activeSessionColor', '#abcdef')
    await lanSync.flushPending()

    const thirdRaw = createMemoryStorage()
    const thirdSync = clientMod.createHostSyncedStorage(thirdRaw.storage, null, hostFetch)
    const thirdEffort = clientMod.createEffortSliderStore(thirdSync.storage, thirdSync.win)
    const thirdSettings = clientMod.createSettingsStore(thirdSync.storage, thirdSync.win, hostFetch)
    await thirdSync.hydrateFromHost()
    assert.equal(thirdEffort.getSnapshot().enabled, true)
    assert.equal(thirdEffort.getSnapshot().style, 'aurora')
    assert.equal(thirdSettings.getSnapshot().activeSessionHighlight, false)
    assert.equal(thirdSettings.getSnapshot().activeSessionColor, '#abcdef')

    desktopSettings.dispose()
    desktopPresets.dispose()
    desktopSync.dispose()
    lanSettings.dispose()
    lanPresets.dispose()
    lanPinned.dispose()
    lanEffort.dispose()
    lanSync.dispose()
    thirdEffort.dispose()
    thirdSettings.dispose()
    thirdSync.dispose()
  } finally {
    for (const d of hostDisposers) d()
    rmSync(tempDir, { recursive: true, force: true })
  }
})

test('upgraded DSH origin with empty localStorage never clobbers Host clientPrefs, and archive/LAN startup stay lazy', async () => {
  const clientMod = loadClientModule()
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-tweakeroo-upgrade-'))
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

  // Seed a v1.0.1-style tweakeroo.json: timeContextMode=remove, no clientPrefs yet.
  writeFileSync(settingsPath, JSON.stringify({
    removeTimeContext: true,
    timeContextMode: 'remove',
    clientPrefs: {},
  }, null, 2), 'utf8')

  try {
    applyHost(fakeCtx, { settingsPath, dshHome: tempDir })

    const hostFetch = async (url, init = {}) => {
      const u = new URL(url, 'http://127.0.0.1:3081')
      const handler = routes.get(u.pathname)
      assert.ok(handler, `route ${u.pathname} should exist`)
      const req = new EventEmitter()
      req.method = init.method || 'GET'
      req.url = u.pathname + u.search
      req.headers = { ...(init.headers || {}) }
      if (req.method === 'POST' && !req.headers['content-type']) req.headers['content-type'] = 'application/json'
      let statusCode = 200
      let bodyOut = ''
      const res = {
        writeHead(code) { statusCode = code },
        end(chunk = '') { bodyOut += String(chunk) },
      }
      const pending = handler(req, res)
      if (init.body) req.emit('data', Buffer.from(String(init.body)))
      req.emit('end')
      await pending
      return { ok: statusCode >= 200 && statusCode < 300, status: statusCode, json: async () => JSON.parse(bodyOut) }
    }

    // Verify LAN access did NOT write lan-access.json or run scrypt on plugin load.
    assert.equal(existsSync(join(tempDir, 'tweakeroo', 'lan-access.json')), false)

    // Verify archive-cleaner configOnly=1 returns config with zero disk scan.
    const archRes = await hostFetch('/plugins/tweakeroo/archive-cleaner?configOnly=1')
    assert.equal(archRes.ok, true)
    const archJson = await archRes.json()
    assert.equal(archJson.ok, true)
    assert.equal(archJson.config.enabled, false)
    assert.equal(archJson.preview.timestamp, 0)

    // 1. Fresh upgraded DSH origin opens with empty localStorage:
    //    must reflect timeContextMode='remove' locally, and MUST NOT seed all-false into Host clientPrefs.
    const freshRaw = createMemoryStorage()
    const freshSync = clientMod.createHostSyncedStorage(freshRaw.storage, null, hostFetch)
    const freshSettings = clientMod.createSettingsStore(freshSync.storage, freshSync.win, hostFetch)
    await freshSync.hydrateFromHost()
    assert.equal(freshSettings.getSnapshot().timeContextMode, 'remove')
    assert.equal(freshSettings.getSnapshot().workspaceRecentSort, false)

    const diskAfterFresh = JSON.parse(readFileSync(settingsPath, 'utf8'))
    assert.equal(diskAfterFresh.clientPrefs?.['dsh-tweakeroo:settings'], undefined)

    // 2. Old origin with real user settings connects -> seeds Host cleanly!
    const oldRaw = createMemoryStorage()
    oldRaw.storage.setItem(
      'dsh-tweakeroo:settings',
      JSON.stringify({
        workspaceRecentSort: true,
        workspacePinButton: true,
        removeTimeContext: true,
        timeContextMode: 'remove',
        tempWorkspaceSession: true,
        quickAttachButton: true,
      }),
    )
    const oldSync = clientMod.createHostSyncedStorage(oldRaw.storage, null, hostFetch)
    const oldSettings = clientMod.createSettingsStore(oldSync.storage, oldSync.win, hostFetch)
    await oldSync.hydrateFromHost()

    const diskAfterOld = JSON.parse(readFileSync(settingsPath, 'utf8'))
    assert.ok(typeof diskAfterOld.clientPrefs?.['dsh-tweakeroo:settings'] === 'string')
    const persisted = JSON.parse(diskAfterOld.clientPrefs['dsh-tweakeroo:settings'])
    assert.equal(persisted.workspaceRecentSort, true)
    assert.equal(persisted.quickAttachButton, true)

    // 3. Re-hydrating fresh origin now pulls all real settings from Host!
    await freshSync.hydrateFromHost()
    assert.equal(freshSettings.getSnapshot().workspaceRecentSort, true)
    assert.equal(freshSettings.getSnapshot().quickAttachButton, true)

    freshSettings.dispose()
    freshSync.dispose()
    oldSettings.dispose()
    oldSync.dispose()
  } finally {
    for (const d of hostDisposers) d()
    rmSync(tempDir, { recursive: true, force: true })
  }
})
