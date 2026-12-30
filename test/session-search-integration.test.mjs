import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, rm, readFile, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { apply, SETTINGS_ROUTE } from '../lib/index.js'
import { supportsSessionSearch } from '../lib/host/services/session-search.js'
import { SESSION_SEARCH_ROUTE } from '../src/host/core/http-router.js'
import { CONTEXT_WEIGHTS_ROUTE } from '../src/host/services/context-weights.js'
import { bindSessionSearch, historyFailureKey, historyQuery, installSessionSearch, requestSessionSearch } from '../src/client/features/workspace/session-search.js'
import { createMemoryStorage, loadClientModule } from './helpers.mjs'

const relative = file => new URL('../' + file, import.meta.url)

test('only redistributed upstreams have versioned notices and real local source paths', async () => {
  const read = file => readFile(relative(file), 'utf8')
  const { upstreams } = JSON.parse(await read('upstreams.json'))
  const notices = await read('THIRD_PARTY_NOTICES.md')
  const manifest = JSON.parse(await read('package.json'))
  assert.ok(manifest.files.includes('THIRD_PARTY_NOTICES.md'))
  assert.ok(!manifest.files.includes('upstreams.json'))
  assert.deepEqual([...notices.matchAll(/^- \[([^\]]+)\]/gm)].map(m => m[1]).sort(), upstreams.map(u => `${u.name}@${u.trackedVersion}`).sort())
  for (const u of upstreams) {
    assert.ok(u.featuresAdopted.length && u.localFiles.length)
    for (const file of u.localFiles) await access(relative(file))
  }
  const references = (await read('README.md')).split('### 功能与交互参考')[1]
  const shipped = notices + JSON.stringify(manifest) + await read('lib/client.js')
  const names = [...references.matchAll(/\[`?(dsh-[\w-]+)`?\]/g)].map(m => m[1])
  assert.ok(names.length >= 12)
  for (const name of names) assert.ok(!shipped.includes(name), name)
})

test('workspace scope resolves a selected child to its parent and never broadens silently', () => {
  const options = { currentWorkspace: true, includeUser: true }
  const sessions = { list: { getSnapshot: () => ({ byId: {
    s: { id: 's', origin: 'subagent', parentId: 'main', retainedBy: { mainView: 1 } }, main: { id: 'main' },
  } }) } }
  const workspaces = { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w', sessionIds: ['main'] }] }) } }
  assert.equal(historyQuery({ sessions }, options, '片段', 'user'), null)
  assert.equal(historyQuery({ sessions, workspaces }, options, '片段', 'user').workspaceId, 'w')
  const doc = { defaultView: { location: { hostname: '192.168.1.2' } }, head: {}, addEventListener: assert.fail }
  installSessionSearch({}, { subscribe: assert.fail }, { doc })()
})

test('search subscribes on DSH Desktop and local web only, never on LAN or shell pages', () => {
  for (const [href, expected] of [
    ['dsh-app://app/', true], ['dsh-app://app/index.html', true],
    ['http://127.0.0.1:3456/', true], ['http://localhost:3456/', true], ['https://[::1]:3456/', true],
    ['dsh-app://shell/', false], ['dsh-app://app:123/', false], ['dsh-app://app.example/', false],
    ['http://app/', false], ['https://app/', false], ['http://192.168.1.2/', false],
    ['file:///fixture.html', false], ['dsh-app://localhost/', false], ['https://localhost.example/', false],
  ]) {
    let subscribed = false
    const doc = { defaultView: { location: new URL(href) }, head: {}, addEventListener: assert.fail }
    const store = {
      subscribe() { subscribed = true; return () => { subscribed = false } },
      getSnapshot: () => ({ sessionSearch: { enabled: false } }),
    }
    const dispose = installSessionSearch({}, store, { doc })
    assert.equal(subscribed, expected, href)
    dispose()
    assert.equal(subscribed, false, href)
  }
})

test('missing search endpoints are distinguished from an empty page and generic failures', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 405 }))
  for (const [status, key] of [[404, 'notLoaded'], [405, 'notLoaded'], [401, 'auth'], [403, 'localOnly'], [500, 'error']]) {
    fetchMock.mock.mockImplementation(async () => new Response(null, { status }))
    await assert.rejects(requestSessionSearch({ action: 'search', query: '目前' }), error => {
      assert.equal(historyFailureKey(error), key)
      return true
    })
  }
  fetchMock.mock.mockImplementation(async () => Response.json({ ok: true, groups: [] }))
  assert.deepEqual((await requestSessionSearch({ action: 'search', query: '目前' })).groups, [])
})

test('only releases before 0.4.0-alpha.2 support the legacy sidebar search', () => {
  for (const version of ['0.3.0-rc.5', '0.3.10', '0.4.0-alpha.0', '0.4.0-alpha1', 'v0.4.0-alpha.1+build.42']) {
    assert.equal(supportsSessionSearch(version), true, version)
  }
  for (const version of ['0.4.0-alpha2', '0.4.0-alpha.2', 'dsh-v0.4.0-alpha.2+desktop.1', '0.4.0-alpha10',
    '0.4.0-alpha.10', '0.4.0-beta.1', '0.4.0-rc.1', '0.4.0', '0.4.1-alpha.1', '0.10.0', '1.0.0', '', 'unknown', null]) {
    assert.equal(supportsSessionSearch(version), false, String(version))
  }
})

test('Host gates search independently of saved preferences, context snapshots and archive access', async t => {
  const home = await mkdtemp(join(tmpdir(), 'twk-search-version-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const settingsPath = join(home, 'settings.json')
  const key = 'dsh-tweakeroo:settings'
  const saved = JSON.stringify({ sessionSearch: { enabled: true, includeTools: true }, sessionFind: true })
  await writeFile(settingsPath, JSON.stringify({ clientPrefs: { [key]: saved } }))
  for (const [version, expected] of [['0.4.0-alpha.1', true], ['0.4.0-alpha2', false], ['0.4.0', false], ['unknown', false]]) {
    const routes = new Map(), injections = new Set(), cleanups = []
    const webServer = { register(r) { routes.set(r.path, r); return () => routes.delete(r.path) } }
    const ctx = {
      get: key => key === 'clientModules' ? { graph: () => ({ release: { version } }) } : undefined,
      effect: fn => cleanups.push(fn()),
      inject(keys, fn) {
        for (const key of keys) injections.add(key)
        if (keys.includes('webServer')) cleanups.push(fn({ webServer }))
      },
    }
    try {
      apply(ctx, { dshHome: home, settingsPath })
      assert.ok(injections.has('sessionQuery'), version)
      assert.ok(injections.has('tokenMeter'), version)
      assert.ok(injections.has('compaction'), version)
      assert.ok(routes.has(CONTEXT_WEIGHTS_ROUTE), version)
      assert.equal(routes.has(SESSION_SEARCH_ROUTE), expected, version)
      assert.ok(injections.has('sessionPersistence'))
      assert.ok(routes.has('/plugins/tweakeroo/archive-delete'))
      let payload
      await routes.get(SETTINGS_ROUTE).handler({ method: 'GET' }, {
        writeHead(status) { assert.equal(status, 200) }, end(body) { payload = JSON.parse(body) },
      })
      assert.equal(payload.capabilities.sessionSearch, expected, version)
      assert.equal(payload.settings.clientPrefs[key], saved)
      assert.ok(!Object.hasOwn(payload.settings, 'capabilities'))
    } finally {
      for (const fn of cleanups.reverse()) if (typeof fn === 'function') fn()
    }
    assert.equal(routes.size, 0)
  }
})

test('saved search stays inert until Host confirmation; refresh, downgrade and disposal never duplicate subscriptions', async () => {
  const client = loadClientModule()
  const { storage } = createMemoryStorage()
  const key = client.TWEAKEROO_SETTINGS_STORAGE_KEY
  const saved = JSON.stringify({ sessionSearch: { enabled: true, includeTools: true }, sessionFind: true })
  storage.setItem(key, saved)
  const settings = { clientPrefs: { [key]: saved } }
  let capabilities, subscriptions = 0, active = 0
  const calls = []
  const sync = client.createHostSyncedStorage(storage, null, async (url, init) => {
    calls.push([url, init.method])
    return Response.json({ ok: true, settings, capabilities })
  })
  const store = client.createSettingsStore(sync.storage, sync.win)
  const stop = bindSessionSearch({}, {
    getSnapshot: store.getSnapshot,
    subscribe(fn) {
      subscriptions++; active++
      const off = store.subscribe(fn)
      return () => { active--; off() }
    },
  }, sync.sessionSearchAvailable, { doc: { head: {}, addEventListener: assert.fail, defaultView: { location: new URL('dsh-app://app/') } } })
  assert.equal(active, 0)
  for (const supported of [undefined, false, true, true, false, true]) {
    capabilities = { sessionSearch: supported }
    await sync.hydrateFromHost()
    assert.equal(active, supported ? 1 : 0)
    assert.equal(store.getSnapshot().sessionSearch.enabled, true)
    assert.equal(store.getSnapshot().sessionFind, true)
  }
  assert.equal(subscriptions, 2)
  assert.equal(storage.getItem(key), saved)
  assert.deepEqual(calls, Array(6).fill([SETTINGS_ROUTE, 'GET']))
  stop(); store.dispose(); sync.dispose()
  assert.equal(active, 0)
})

test('built Host binds the session query, requires local authenticated JSON and releases observations', async t => {
  const home = await mkdtemp(join(tmpdir(), 'twk-search-'))
  const cleanups = [], routes = new Map()
  let reads = 0, releases = 0, live = false
  const deps = {
    clientModules: { graph: () => ({ release: { version: '0.4.0-alpha.1' } }) },
    webServer: { register(spec) { routes.set(spec.path, spec); return () => routes.delete(spec.path) } },
    workspaceRegistry: { list: () => [{ id: 'w', sessionIds: ['one'] }], archivedSessionIds: [] },
    sessionQuery: {
      listSessions: () => [{ header: { id: 'one' }, live, persisted: true }],
      observeSession: () => ({ header: { id: 'one' }, cursor: 1, source: live ? 'live' : 'prepared',
        revision: live ? undefined : 'v1', [Symbol.dispose]() { releases++ }, data: liveData }),
    },
    sessionPersistence: { list: () => [{ header: { id: 'one' }, revision: 'v1' }] },
  }
  const message = '目前 支持搜索历史消息，还可以筛选图片'
  const liveData = { readEvents() { reads++; return [
    { seq: 0, type: 'session/title', data: { title: '演示项目' } },
    { seq: 1, type: 'user/message', data: { id: '1', source: { kind: 'user' }, content: [{ type: 'text', text: message }] } },
  ] } }
  const ctx = { get: key => deps[key], effect: fn => cleanups.push(fn()), inject(keys, fn) { if (deps[keys[0]]) cleanups.push(fn(deps)) } }
  const server = createServer((req, res) => routes.get(req.url).handler(req, res))
  t.after(async () => {
    server.closeAllConnections(); server.close()
    for (const fn of cleanups.reverse()) if (typeof fn === 'function') fn()
    await rm(home, { recursive: true, force: true })
  })
  apply(ctx, { dshHome: home, settingsPath: join(home, 'settings.json') })
  assert.equal(routes.get(SESSION_SEARCH_ROUTE).auth, 'required')
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}${SESSION_SEARCH_ROUTE}`
  const post = (headers, body = { action: 'search', query: '搜索', workspaceId: 'w' }) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
  assert.equal((await fetch(url)).status, 405)
  assert.equal((await post({ 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post({ Origin: 'https://example.org' })).status, 403)
  assert.equal((await post({ 'x-tweakeroo-lan': '1' })).status, 403)
  assert.equal((await post({}, { query: 'a'.repeat(8192) })).status, 400)
  assert.equal(reads, 0)
  const response = await post()
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal((await response.json()).groups[0].hits[0].snippet, message)
  await post(); assert.equal(reads, 1); assert.equal(releases, 1)
  live = true
  for (const mode of ['all', 'user', 'title']) {
    const body = historyQuery({}, { includeUser: true, includeAssistant: false }, '目前', mode)
    const page = await (await post({}, body)).json()
    assert.equal(page.partial, false)
    assert.deepEqual(page.groups.flatMap(group => group.hits.map(hit => [hit.role, hit.snippet])), mode === 'title' ? [] : [['user', message]])
  }
  assert.equal(reads, 2); assert.equal(releases, 4)
  assert.equal((await (await post({}, { action: 'rebuild' })).json()).ok, true)
  await post(); assert.equal(reads, 3); assert.equal(releases, 5)
  const ndjsonRes = await post({}, { action: 'search', query: '搜索', workspaceId: 'w', streamFormat: 'ndjson' })
  assert.match(ndjsonRes.headers.get('Content-Type'), /^application\/x-ndjson/)
  const lines = (await ndjsonRes.text()).trim().split('\n').map(line => JSON.parse(line))
  assert.equal(lines.length, 2)
  assert.equal(lines[0].progress.group.sessionId, 'one')
  assert.equal(lines[0].progress.group.hits[0].snippet, message)
  assert.equal(lines[1].ok, true)
  assert.equal(lines[1].groups.length, 1)
})
