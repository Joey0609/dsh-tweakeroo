import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deleteArchivedSession } from '../src/host/services/archive-delete.js'
import { confirmArchiveDelete, installArchiveDelete } from '../src/client/features/workspace/archive-delete.js'
import { bindLocale } from '../src/client/core/i18n.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { registerHttpRoutes } from '../src/host/core/http-router.js'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tweakeroo-delete-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const id = 'session-123'
  const dir = join(root, 'project', id)
  mkdirSync(dir, { recursive: true })
  const log = join(dir, 'session.v4.jsonl.zstd')
  const old = join(dir, 'session.jsonl.zstd')
  const unrelated = join(dir, 'notes.jsonl')
  const neighbor = join(root, 'project', id + '-other', 'session.v4.jsonl.zstd')
  mkdirSync(join(root, 'project', id + '-other'))
  for (const file of [log, old, unrelated, neighbor]) writeFileSync(file, 'fixture')
  const events = []
  const ws = { sessionIds: [id], detachSession: key => events.push('detach:' + key) }
  const access = {
    registry: { enqueueOperation: fn => fn(), archivedSessionIds: [id], list: () => [ws], unarchiveSession: key => events.push('clear:' + key) },
    sessions: { get: () => undefined },
    store: { root, stat: async () => ({ header: { id }, revision: 'v1', location: { kind: 'jsonl', path: log } }),
      acquireWriteLease: async () => ({ release: () => events.push('release') }) },
    removed: key => events.push('remove:' + key), cache: { table: { delete: key => events.push('cache:' + key) } },
  }
  const run = (body = {}) => deleteArchivedSession({ sessionId: id, confirmed: true, ...body }, access)
  return { id, access, log, old, neighbor, unrelated, run, events }
}

test('delete one archive: remove only its exact log generations, release and update indexes', async t => {
  const { run, log, old, unrelated, neighbor, events, id } = fixture(t)
  assert.deepEqual(await run(), { deleted: true })
  assert.deepEqual([log, old, unrelated, neighbor].map(f => existsSync(f)), [false, false, true, true])
  assert.deepEqual(events, ['release', 'remove:' + id, 'cache:' + id, 'clear:' + id, 'detach:' + id])
})

test('reject missing confirmation, path input, live session, non-archive, other file and shared storage', async t => {
  const { access, run, log, neighbor, id, events } = fixture(t)
  assert.equal((await run({ confirmed: 'true' })).error, 'invalid')
  assert.equal((await run({ sessionId: '../bad' })).error, 'invalid')
  access.registry.archivedSessionIds = []
  assert.equal((await run()).error, 'stale')
  access.registry.archivedSessionIds = [id]
  access.sessions.get = () => ({})
  assert.deepEqual(await run(), { error: 'busy', reason: 'loaded' })
  access.sessions.get = () => undefined
  const origLease = access.store.acquireWriteLease
  access.store.acquireWriteLease = async () => { throw Object.assign(new Error('owned'), { name: 'SessionAlreadyOwnedError' }) }
  assert.deepEqual(await run(), { error: 'busy', reason: 'lease' })
  access.store.acquireWriteLease = async () => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }) }
  assert.deepEqual(await run(), { error: 'busy', reason: 'lease' })
  access.store.acquireWriteLease = async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }) }
  assert.deepEqual(await run(), { error: 'failed', reason: 'lease' })
  access.store.acquireWriteLease = origLease
  for (const location of [{ kind: 'jsonl', path: neighbor }, { kind: 'sqlite', path: log }]) {
    access.store.stat = async () => ({ header: { id }, location })
    assert.equal((await run()).error, 'unsupported')
  }
  assert.ok(existsSync(log) && existsSync(neighbor))
  assert.deepEqual(events, [])
})

test('restore during lock acquisition prevents deletion', async t => {
  const { access, run, log, events } = fixture(t)
  access.store.acquireWriteLease = async () => {
    access.registry.archivedSessionIds = []
    return { release: () => events.push('release') }
  }
  assert.equal((await run()).error, 'stale')
  assert.ok(existsSync(log))
  assert.deepEqual(events, ['release'])
})

test('authenticated delete route refuses LAN and foreign origins before looking up any session', async t => {
  const { access, id, log } = fixture(t)
  let route
  const clientPrefs = {}
  const stop = registerHttpRoutes({ register(r) { if (r.path.endsWith('/archive-delete')) route = r } }, {
    archiveAccess: () => access, getSettings: () => ({ clientPrefs }),
  })
  t.after(stop)
  assert.equal(route.auth, 'required')
  async function post(headers) {
    const req = Readable.from([JSON.stringify({ sessionId: id, confirmed: true })])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3000', 'content-type': 'application/json', ...headers }
    req.socket = { remoteAddress: '127.0.0.1' }
    const res = Object.assign(new EventEmitter(), { writeHead(status) { this.status = status }, end(data) { this.body = JSON.parse(data) } })
    await route.handler(req, res)
    return res
  }
  assert.equal((await post({ 'x-tweakeroo-lan': '1' })).status, 403)
  assert.equal((await post({ origin: 'https://example.com' })).status, 403)
  assert.deepEqual((await post({})).body, { ok: false, error: 'disabled' })
  clientPrefs['dsh-tweakeroo:settings'] = JSON.stringify({ archiveDelete: true })
  assert.ok(existsSync(log))
  access.registry.deleteSession = () => { throw Error('must not call native deletion') }
  access.registry.canDeleteSessions = false
  assert.deepEqual((await post({ origin: 'http://127.0.0.1:3000' })).body, { ok: false, error: 'unsupported' })
  assert.ok(existsSync(log))
  delete access.registry.canDeleteSessions
  assert.deepEqual((await post({ origin: 'http://127.0.0.1:3000' })).body, { ok: true, deleted: true })
  assert.ok(!existsSync(log))
})

function element() {
  return { children: [], style: {}, setAttribute() {}, appendChild(child) { this.children.push(child) },
    focus() { this.focused = true }, showModal() { this.open = true }, close() { this.open = false; this.onclose() }, remove() {} }
}

test('confirmation has two localized lines, cancel is focused, backdrop cancels, double-click sends one request', async () => {
  const doc = { body: element(), createElement: element }
  const calls = []
  const open = () => confirmArchiveDelete(doc, 's1', '<新会话>', async (...args) => { calls.push(args); return { ok: true, deleted: true } })
  const dialog = open()
  const [title, warning, , buttons] = dialog.children[0].children
  assert.equal(title.textContent, '你确定要删除这个会话吗？')
  assert.equal(warning.textContent, '‘<新会话>’ 将会永久失去！（真的很久！）')
  assert.ok(buttons.children[0].focused)
  dialog.onclick({ target: dialog })
  assert.equal(dialog.open, false)
  assert.equal(calls.length, 0)
  const dispose = bindLocale({ locale: { getSnapshot: () => ({ locale: 'en' }), register: () => () => {} } })
  try {
    const en = open()
    assert.equal(en.children[0].children[1].textContent, '‘<新会话>’ will be lost forever! (A long time!)')
    const confirm = en.children[0].children[3].children[1]
    await Promise.all([confirm.onclick(), confirm.onclick()])
    assert.deepEqual(calls, [['/plugins/tweakeroo/archive-delete', { sessionId: 's1', confirmed: true }]])
    assert.equal(en.open, false)
  } finally { dispose() }
})

for (const url of ['dsh-app://app/', 'http://127.0.0.1:3000/', 'http://app/', 'dsh-app://shell/', 'http://192.168.1.2/']) test(`archive actions on ${url}`, () => {
  const original = globalThis.window
  globalThis.window = { location: new URL(url) }
  try {
    const components = []
    const slots = { inject: (_, mount) => mount(), register: (_, c) => { components.push(c); return () => components.pop() } }
    const list = { subscribe() {}, getSnapshot: () => ({ archivedSessionIds: ['old'] }) }
    const R = { createElement: (tag, props) => ({ tag, props }), useSyncExternalStore: (_, read) => read() }
    let menu
    const inject = (deps, install) => {
      assert.deepEqual(deps, ['contextMenus'])
      return install({ contextMenus: { register(item) { menu = item; return () => { menu = null } } } })
    }
    const settings = createSettingsStore({ __isHostSynced: true })
    const dispose = installArchiveDelete({ inject, slots, workspaces: { list } }, R, settings)
    assert.equal(components.length, 0)
    assert.equal(menu, undefined)
    settings.setSetting('archiveDelete', true)
    if (!['app', '127.0.0.1'].includes(window.location.hostname) || url === 'http://app/') {
      assert.equal(components.length, 0)
      assert.equal(menu, undefined)
      dispose()
      return
    }
    assert.equal(components.length, 1)
    assert.equal(menu.target, 'session')
    assert.equal(menu.order, 610)
    assert.deepEqual(menu.resolve({ sessionId: 'new' }), [])
    const [action] = menu.resolve({ sessionId: 'old', displayTitle: '测试桌面' })
    assert.equal(action.afterContent, true)
    assert.equal(action.danger, true)
    assert.equal(action.label, '永久删除')
    globalThis.window.document = { body: element(), createElement: element }
    action.run()
    const dialog = window.document.body.children[0]
    assert.equal(dialog.children[0].children[1].textContent, '‘测试桌面’ 将会永久失去！（真的很久！）')
    dialog.close()
    list.getSnapshot = () => ({ archivedSessionIds: [] })
    action.run()
    assert.equal(window.document.body.children.length, 1)
    list.getSnapshot = () => ({ archivedSessionIds: ['old'] })
    for (const render of components) {
      assert.equal(render({ sessionId: 'new' }), null)
      assert.equal(render({ sessionId: 'old', useSessionAccess: () => false }), null)
      const rendered = render({ sessionId: 'old' })
      assert.equal(rendered.props['aria-label'], '永久删除')
      assert.equal(rendered.props.style.width, 24)
      assert.equal(rendered.props.style.height, 24)
      assert.equal(rendered.props.style.margin, -4)
      assert.equal(rendered.props.style.padding, 0)
      assert.equal(rendered.props.style.justifyContent, 'center')
    }
    action.run()
    const pending = window.document.body.children[1]
    settings.setSetting('archiveDelete', false)
    assert.equal(pending.open, false)
    assert.equal(menu, null)
    assert.equal(components.length, 0)
    action.run()
    assert.equal(window.document.body.children.length, 2)
    settings.setSetting('archiveDelete', true)
    assert.equal(components.length, 1)
    dispose()
    assert.equal(menu, null)
    assert.equal(components.length, 0)
  } finally { if (original === undefined) delete globalThis.window; else globalThis.window = original }
})

test('busy and write-lease failures render distinct localized messages attributing loaded sessions to DSH', async () => {
  const doc = { body: element(), createElement: element }
  async function runWith(reply) {
    const dialog = confirmArchiveDelete(doc, 's1', '测试', async () => reply)
    const confirm = dialog.children[0].children[3].children[1]
    await confirm.onclick()
    return dialog.children[0].children[2].textContent
  }
  assert.equal(await runWith({ ok: false, error: 'busy', reason: 'loaded' }),
    '因 DSH 限制，本次启动后已加载的会话会被 DSH 持续占用，暂未提供释放接口（插件无法安全卸载）。请重启 DSH 后再删除。')
  assert.equal(await runWith({ ok: false, error: 'busy' }),
    '因 DSH 限制，本次启动后已加载的会话会被 DSH 持续占用，暂未提供释放接口（插件无法安全卸载）。请重启 DSH 后再删除。')
  assert.equal(await runWith({ ok: false, error: 'busy', reason: 'lease' }),
    '会话写锁仍被占用（可能被 DSH 或其他进程持有）。请先关闭相关会话或重启 DSH 后重试。')
  assert.equal(await runWith({ ok: false, error: 'failed', reason: 'lease' }),
    '获取会话写锁时发生异常，未删除任何文件。请检查权限或重启 DSH 后重试。')
  const dispose = bindLocale({ locale: { getSnapshot: () => ({ locale: 'en' }), register: () => () => {} } })
  try {
    assert.match(await runWith({ ok: false, error: 'busy', reason: 'loaded' }), /Due to a DSH limitation/)
    assert.match(await runWith({ ok: false, error: 'busy', reason: 'lease' }), /write lock is still held/)
    assert.match(await runWith({ ok: false, error: 'failed', reason: 'lease' }), /Failed to acquire the session write lock/)
  } finally { dispose() }
})

test('native deletion contract blocks legacy host requests even without backend capability; alpha.1 internal delete still works', async t => {
  const { access, run, log, events } = fixture(t)
  access.registry.deleteSession = () => { throw new Error('must never cascade') }
  // alpha.1 has the internal method, alpha.2 introduced canDeleteSessions.
  for (const canDeleteSessions of [true, false]) {
    access.registry.canDeleteSessions = canDeleteSessions
    assert.deepEqual(await run(), { error: 'unsupported' })
    assert.ok(existsSync(log))
    assert.deepEqual(events, [])
  }
  delete access.registry.canDeleteSessions
  assert.deepEqual(await run(), { deleted: true })
})

test('a native capability arriving during a legacy write lease refuses deletion', async t => {
  const { access, run, log, events } = fixture(t)
  access.store.acquireWriteLease = async () => {
    access.registry.deleteSession = () => { throw Error('do not cascade') }
    access.registry.canDeleteSessions = true
    return { release: () => events.push('release') }
  }
  assert.deepEqual(await run(), { error: 'unsupported' })
  assert.ok(existsSync(log))
  assert.deepEqual(events, ['release'])
})

test('native capability hides legacy settings effects, even when native deletion is unavailable; closes stale legacy dialog', () => {
  const original = globalThis.window
  globalThis.window = { location: new URL('dsh-app://app/'), document: { body: element(), createElement: element } }
  try {
    const listeners = new Set()
    let snapshot = { archivedSessionIds: ['old'] }
    const list = { subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }, getSnapshot: () => snapshot }
    const workspaces = { list }
    let menu, button = false
    const slots = { inject: (_, mount) => mount(), register() { button = true; return () => { button = false } } }
    const ctx = { workspaces, slots, inject: (_, mount) => mount({ contextMenus: {
      register(entry) { menu = entry; return () => { menu = null } },
    } }) }
    const settings = createSettingsStore({ __isHostSynced: true })
    settings.setSetting('archiveDelete', true)
    const dispose = installArchiveDelete(ctx, {}, settings)
    assert.ok(menu && button)
    const stale = menu.resolve({ sessionId: 'old', displayTitle: 'test' })[0]
    stale.run()
    const dialog = window.document.body.children[0]
    assert.ok(dialog.open)
    snapshot = { ...snapshot, capabilities: { sessionDelete: false } }
    for (const cb of listeners) cb()
    assert.equal(dialog.open, false)
    assert.equal(menu, null)
    assert.equal(button, false)
    // A previously captured action cannot re-open a destructive dialog.
    stale.run()
    assert.equal(window.document.body.children.length, 1)
    assert.equal(settings.getSnapshot().archiveDelete, true)
    snapshot = { archivedSessionIds: ['old'] }
    workspaces.deleteSession = () => { throw Error('not called') }
    for (const cb of listeners) cb()
    assert.equal(menu, null)
    dispose()
    assert.equal(listeners.size, 0)
  } finally {
    if (original === undefined) delete globalThis.window
    else globalThis.window = original
  }
})
