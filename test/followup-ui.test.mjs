import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { createFakeReact, fakeMutationObserver } from './helpers.mjs'
import { handleFollowupKey, installFollowupSuggestions } from '../src/client/features/prompts/followup-suggestions.js'
import { installSelectionFollowup, renderSelectionMarkdown } from '../src/client/features/prompts/selection-followup.js'
import { StorageTab, StorageFileActions } from '../src/client/ui/tabs/StorageTab.js'
import { InstructionsTab } from '../src/client/ui/tabs/InstructionsTab.js'
import { createFollowupCard } from '../src/client/ui/cards/FollowupCard.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'

// A small synchronous hook driver: exercise mounting, settings, requests and re-rendered handlers.
function hooks() {
  const state = []
  let cursor = 0
  const R = {
    ...createFakeReact(),
    useState(value) {
      const i = cursor++
      if (!(i in state)) state[i] = typeof value === 'function' ? value() : value
      return [state[i], next => { state[i] = next }]
    },
    useRef(value) { return this.useState({ current: value })[0] },
    useEffect(fn) { const i = cursor++; if (!(i in state)) state[i] = fn() },
    render(component, props) { cursor = 0; return component({ ...props, R }) },
  }
  return R
}
function find(node, type) {
  if (node?.type === type) return node
  for (const child of node?.children?.flat() || []) {
    const match = find(child, type)
    if (match) return match
  }
}
const ui = { ActionButton: 'action', SegmentedControl: 'mode', SelectDropdown: 'select' }
const slotMock = () => ({
  inject(name, fn) { return fn() },
  register(spec, render) { this[spec.name] = render; return () => { delete this[spec.name] } },
})

test('follow-up cards retain independent mode, reasoning and budget controls across reload', () => {
  let value = null
  const storage = { __isHostSynced: true, getItem: () => value, setItem: (_, next) => { value = next } }
  const store = createSettingsStore(storage)
  const Card = createFollowupCard(createFakeReact(), { ...ui, SettingRow: 'row', ExpandableCard: 'card' }, store)
  const render = selection => Card({ selection, state: store.getSnapshot(), disclosure: { open: false } }).children.filter(c => c.type === 'row').map(c => c.props.control.props)
  const suggestion = render(false)
  assert.equal(suggestion[0].value, 'tail')
  suggestion[1].onChange(2)
  suggestion[0].onChange('input')
  assert.equal(render(false)[1].value, 1)
  assert.equal(render(false)[1].disabled, true)
  render(false)[1].onChange(3)
  suggestion[0].onChange('tail')
  assert.equal(render(false)[1].value, 2)
  assert.equal(render(false)[1].disabled, false)
  suggestion[0].onChange('input')
  assert.equal(suggestion[2].value, 'compact')
  assert.equal(suggestion.at(-1).value, 30)
  suggestion.at(-1).onChange(49)
  suggestion[2].onChange('cache')
  assert.equal(render(false)[3].disabled, true)
  const selection = render(true)
  selection[0].onChange('custom')
  selection[1].onChange('recent')
  render(true)[1].onChange(JSON.stringify(['local', 'tiny']))
  store.dispose()
  const reopened = createSettingsStore(storage)
  const { suggestionOptions: a, selectionOptions: b } = reopened.getSnapshot()
  assert.equal(reopened.getSnapshot().followupPosition, 'input')
  assert.equal(reopened.getSnapshot().followupCount, 2)
  assert.deepEqual([a.mode, a.timeoutMs, b.mode, b.context, b.model], ['cache', 49000, 'custom', 'recent', 'tiny'])
  reopened.dispose()
})

test('input placement requests one suggestion, scopes its placeholder and preserves drafts', async () => {
  const R = hooks(), slots = slotMock(), counts = []
  const prefs = { followupSuggestions: true, followupCount: 3, followupPosition: 'input' }
  let draft = '', select
  const register = slots.register.bind(slots)
  slots.register = (spec, render) => { if (spec.select) select = spec.select; return register(spec, render) }
  const stop = installFollowupSuggestions({ slots }, { getSnapshot: () => prefs }, async (_, init) => {
    counts.push(JSON.parse(init.body).count)
    return Response.json({ ok: true, items: ['Next?', 'Extra'] })
  }, R)
  const props = { sessionId: 'inline', turn: { turn: 2, status: 'closed' }, seq: 10,
    useChat: fn => fn({ timeline: { turnOrder: [2] } }), useInput: fn => fn({ draft, phase: 'plain' }) }
  const tail = slots['conversation.chat.turnTail']
  const row = tail(props)
  assert.equal(R.render(row.type, row.props), null)
  await tick()
  draft = 'existing'
  assert.equal(R.render(row.type, row.props), null)
  draft = ''
  const inline = R.render(row.type, row.props)
  assert.equal(inline.props.text, 'Next?')
  hooks().render(inline.type, inline.props)
  assert.equal(select({ sessionId: 'other' }), null)
  assert.equal(select(props), 'Next?')
  prefs.followupPosition = 'tail'
  assert.equal(R.render(row.type, tail(props).props).children[0].children[0], 'Next?')
  assert.deepEqual(counts, [1])
  inline.props.dismiss()
  assert.equal(tail(props), null)
  stop()
})

test('ghost accepts only explicit Tab in an empty editor; Esc never inserts or sends', () => {
  const editor = { textContent: '', hasAttribute: () => false, getAttribute: key => key === 'contenteditable' ? 'true' : null }
  const ghost = { isConnected: true, checkVisibility: () => true }
  const events = []
  const actions = { captureInsertion: () => 9, insertText: (text, rev) => { events.push([text, rev]); return true } }
  const press = patch => handleFollowupKey({ target: editor, key: 'Tab', preventDefault() { events.push('prevent') }, stopPropagation() {}, ...patch }, editor, ghost, actions, 'Next?', () => events.push('dismiss'))
  for (const patch of [{ key: 'Enter' }, { shiftKey: true }, { isComposing: true }, { target: {} }]) press(patch)
  editor.textContent = 'new draft'; press(); editor.textContent = ''
  ghost.checkVisibility = () => false; press(); ghost.checkVisibility = () => true
  assert.deepEqual(events, [])
  press({ key: 'Escape' }); press()
  assert.deepEqual(events, ['prevent', 'dismiss', ['Next?', 9], 'prevent', 'dismiss'])
})

test('suggestion timer counts seconds, resets on refresh and stops on unmount', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] })
  const R = hooks(), slots = slotMock()
  const stop = installFollowupSuggestions({ slots }, { getSnapshot: () => ({ followupSuggestions: true }) },
    async () => Response.json({ ok: true, items: ['Next?'] }), R)
  const row = slots['conversation.chat.turnTail']({ sessionId: 'timer', turn: { turn: 1, status: 'closed' }, seq: 7,
    useChat: fn => fn({ timeline: { turnOrder: [1] } }), useInput: fn => fn({ draft: '' }) })
  const render = () => R.render(row.type, row.props)
  function checkTimer() {
    const timer = find(render(), 'span').children[1]
    const clock = hooks()
    let cleanup
    const text = () => {
      const { useState, useEffect } = R
      R.useState = clock.useState
      R.useEffect = fn => clock.useEffect(() => (cleanup = fn()))
      try { return clock.render(timer.type, timer.props).children[0] }
      finally { Object.assign(R, { useState, useEffect }) }
    }
    assert.equal(text(), ' 0s')
    t.mock.timers.tick(1000)
    assert.equal(text(), ' 1s')
    t.mock.timers.tick(2000)
    assert.equal(text(), ' 3s')
    cleanup()
    t.mock.timers.tick(1000)
    assert.equal(text(), ' 3s')
  }
  checkTimer()
  await tick()
  assert.equal(find(render(), 'span'), undefined)
  const refresh = render().children.find(n => n?.type === 'div').children[0].props.onClick()
  checkTimer()
  await refresh
  assert.equal(find(render(), 'span'), undefined)
  stop()
})

test('dismissing a loading suggestion or disabling the feature cancels its fetch', async () => {
  const slots = slotMock(), signals = []
  const prefs = { followupSuggestions: true }
  let sync
  const store = { getSnapshot: () => prefs, subscribe(fn) { sync = fn } }
  const R = hooks()
  const dispose = installFollowupSuggestions({ slots }, store, (_, { signal }) => {
    signals.push(signal)
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  }, R)
  const start = sessionId => {
    const row = slots['conversation.chat.turnTail']({
      sessionId, turn: { turn: 1, status: 'closed' }, seq: 7,
      useChat: select => select({ timeline: { turnOrder: [1] } }), useInput: select => select({ draft: '' }),
    })
    return hooks().render(row.type, row.props)
  }
  const row = start('dismiss')
  start('disable')
  await tick()
  assert.equal(signals.length, 2)
  row.children.find(n => n?.type === 'div').children[1].props.onClick()
  assert.deepEqual(signals.map(s => s.aborted), [true, false])
  prefs.followupSuggestions = false
  sync()
  assert.equal(signals[1].aborted, true)
  dispose()
})

test('suggestion errors show the actual cause and only manual refresh sends another request', async () => {
  const R = hooks(), slots = slotMock(), calls = []
  const prefs = { followupSuggestions: true, followupPosition: 'input', suggestionOptions: { mode: 'cache', timeoutMs: 49000 } }
  const stop = installFollowupSuggestions({ slots }, { getSnapshot: () => prefs }, async (_, init) => {
    calls.push(JSON.parse(init.body))
    switch (calls.length) {
      case 1: return Response.json({ ok: false, error: 'Provider 429: quota exceeded, Bearer private-data' }, { status: 400 })
      case 2: return Response.json({ ok: false, error: 'The operation was aborted due to timeout' }, { status: 400 })
      case 3: return Response.json({ ok: false, error: 'max-tokens: 320' }, { status: 400 })
      case 4: return new Response('<html>gateway</html>', { status: 502 })
      case 5: throw new Error('Failed to fetch')
      case 6: return Response.json({ ok: true, items: [] })
      case 7: return Response.json({ ok: false, error: 'Closing reply differs from latest assistant message' }, { status: 400 })
      default: return Response.json({ ok: true, items: ['Next?'] })
    }
  }, R)
  const row = slots['conversation.chat.turnTail']({ sessionId: 'errors', turn: { turn: 4, status: 'closed' }, seq: 52,
    useChat: fn => fn({ timeline: { turnOrder: [4] } }), useInput: fn => fn({ draft: '', phase: 'plain' }) })
  const render = () => R.render(row.type, row.props)
  render()
  await tick()
  assert.equal(calls.length, 1)
  for (const reason of [/HTTP 400.*Provider 429: quota exceeded/, /49/, /max-tokens: 320/, /HTTP 502.*JSON/, /Failed to fetch/, /items=0/, /(?:ID 不一致|differs from latest).*turn=4, seq=52/]) {
    const result = render()
    const text = find(result, 'span').children[0]
    assert.match(text, reason)
    assert.doesNotMatch(text, /private-data|建议暂不可用|Suggestions unavailable/)
    await find(result, 'button').props.onClick()
  }
  assert.equal(render().props.text, 'Next?')
  assert.equal(calls.length, 8)
  assert.ok(calls.every((req, index) => req.options.mode === 'cache' && req.refresh === (index > 0)))
  stop()
})

test('turn tail uses the current draft, requests once and does not submit', async () => {
  const R = hooks()
  const slots = slotMock()
  const calls = []
  const prefs = { followupSuggestions: true, followupCount: 1 }
  const store = { getSnapshot: () => prefs }
  const dispose = installFollowupSuggestions({ slots }, store, async (path, init) => {
    calls.push(JSON.parse(init.body)); return Response.json({ ok: true, items: ['Next?', 'Extra'], usage: { read: 9, total: 10 } })
  }, R)
  let draft = 'old'
  const props = {
    sessionId: 'test', turn: { turn: 4, status: 'closed' }, seq: 52,
    useChat: select => select({ timeline: { turnOrder: [1, 4] } }),
    useInput: select => select({ draft }),
    inputActions: { setDraft(next) { draft = next }, submit() { assert.fail('must not submit') } },
  }
  const tail = slots['conversation.chat.turnTail']
  assert.equal(tail({ ...props, turn: { turn: 1, status: 'closed' } }), null)
  assert.equal(calls.length, 0)
  const row = tail(props)
  R.render(row.type, row.props)
  await tick()
  draft = 'changed while loading'
  const result = R.render(row.type, row.props)
  assert.equal(calls.length, 1)
  assert.equal(result.children[0].children[0], 'Next?')
  assert.equal(result.props.style.padding, 0)
  const edge = { style: {}, previousElementSibling: {}, nextElementSibling: {}, parentElement: { matches: s => s === '[data-turn-tail]' }, ownerDocument: { defaultView: { getComputedStyle: () => ({ rowGap: '16px' }) } } }
  result.props.ref(edge)
  assert.deepEqual(edge.style, { marginBlockStart: '-10px', marginBlockEnd: '-10px' })
  const actions = node => node.children.find(n => n?.type === 'div').children
  assert.match(actions(result)[0].props.title, /90\.0%/)
  const cached = hooks().render(row.type, row.props)
  assert.equal(actions(cached)[0].props.title, actions(cached)[0].props['aria-label'])
  assert.doesNotMatch(JSON.stringify(cached), /已复用建议|Reused suggestions|90\.0%/)
  result.children[0].props.onClick()
  assert.equal(draft, 'changed while loading\nNext?')
  prefs.suggestionOptions = { mode: 'cache', maxTokens: 888 }
  const updated = tail(props)
  assert.equal(updated.props.cacheKey, row.props.cacheKey)
  const changed = R.render(updated.type, updated.props)
  assert.equal(calls.length, 1)
  await actions(changed)[0].props.onClick()
  assert.equal(calls[1].refresh, true)
  assert.equal(calls[1].options.mode, 'cache')
  assert.equal(calls[1].options.maxTokens, 888)
  actions(changed)[1].props.onClick()
  assert.equal(R.render(updated.type, updated.props), null)
  assert.equal(tail(props), null)
  assert.ok(tail({ ...props, sessionId: 'another-session' }))
  assert.ok(tail({ ...props, seq: 54, turn: { turn: 5, status: 'closed' }, useChat: select => select({ timeline: { turnOrder: [4, 5] } }) }))
  assert.equal(calls.length, 2)
  dispose()
})

test('storage only lists on mount and renders category chart after an explicit scan', async t => {
  const actions = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const { action } = JSON.parse(init.body)
    actions.push(action)
    return Response.json({ ok: true, workspaceOptions: [], dshHome: { files: 1, directories: 2, totals: { sessions: 100 }, totalBytes: 100, largest: [{ path: 'session.jsonl', bytes: 100 }] } })
  })
  const R = hooks()
  const tab = R.render(StorageTab, { ui })
  await tick()
  assert.deepEqual(actions, ['list'])
  await find(tab, 'action').props.onClick()
  assert.deepEqual(actions, ['list', 'scan'])
  const result = R.render(StorageTab, { ui })
  assert.ok(find(result, 'details'))
  assert.match(JSON.stringify(result), /100\.0%/)
})

test('live scan reads split UTF-8 before completion, supports cancellation and rejects truncation', async t => {
  let writer
  const enc = new TextEncoder()
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const body = JSON.parse(init.body)
    if (body.action === 'list') return Response.json({ ok: true, workspaceOptions: [{ id: 'w', name: '项目' }] })
    assert.equal(body.streamFormat, 'ndjson')
    return new Response(new ReadableStream({ start(c) {
      writer = c
      init.signal.addEventListener('abort', () => c.error(init.signal.reason), { once: true })
      const bytes = enc.encode(JSON.stringify({ progress: { phase: 2, phases: 2, files: 37, directories: 8, totalBytes: 2048, directory: '构建目录' } }) + '\n')
      const split = bytes.findIndex(v => v > 127) + 1
      c.enqueue(bytes.slice(0, split)); c.enqueue(bytes.slice(split))
    } }), { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } })
  })
  const R = hooks(), render = () => R.render(StorageTab, { ui })
  render(); await tick(); find(render(), 'select').props.onChange('w')
  const scanning = find(render(), 'action').props.onClick()
  await tick()
  const active = JSON.stringify(render())
  for (const text of ['progressbar', '2/2 · 项目', '37 文件', '8 目录', '2.0 KiB', '构建目录']) assert.ok(active.includes(text), text)
  await find(render(), 'action').props.onClick(); await scanning
  assert.match(JSON.stringify(render()), /扫描已取消/)
  assert.doesNotMatch(JSON.stringify(render()), /progressbar|构建目录/)
  const truncated = find(render(), 'action').props.onClick(); writer.close(); await truncated
  assert.match(JSON.stringify(render()), /插件响应无效/)
  const complete = find(render(), 'action').props.onClick()
  const fullPath = 'F:\\项目 A\\构建目录\\test.apk'
  writer.enqueue(enc.encode(JSON.stringify({ ok: true, dshHome: { files: 1, directories: 2, totals: { other: 50 }, largest: [{ path: 'test.apk', fullPath, bytes: 50 }] } }) + '\n'))
  writer.close(); await complete
  assert.equal(find(render(), StorageFileActions).props.path, fullPath)
  assert.doesNotMatch(JSON.stringify(render()), /progressbar|构建目录.*progressbar|扫描已取消|插件响应无效/)
})

test('live charts use each root as denominator and restore saved details on cancel', async t => {
  let writer
  const dshHome = { files: 3, directories: 2, totals: { logs: 20, sessions: 80 }, totalBytes: 100, reasons: { links: 2 }, skipped: 2 }
  const workspace = { id: 'w', name: '项目', files: 2, directories: 4, totalBytes: 50, totals: { build: 10, source: 40 } }
  t.mock.method(globalThis, 'fetch', (_, init) => {
    if (JSON.parse(init.body).action === 'list') return Response.json({ ok: true, workspaceOptions: [{ id: 'w', name: '项目' }], lastScan: { dshHome, scannedAt: 1710000000000, workspace: { ...workspace, largest: [{ path: 'old.file', bytes: 12 }], reasons: { permission: 3 }, incomplete: true } } })
    return new Response(new ReadableStream({ start(c) {
      writer = c
      init.signal.addEventListener('abort', () => c.error(init.signal.reason), { once: true })
    } }), { headers: { 'Content-Type': 'application/x-ndjson' } })
  })
  const R = hooks(), render = () => R.render(StorageTab, { ui })
  render(); await tick()
  assert.equal(find(render(), 'select').props.value, 'w')
  for (const text of ['上次扫描', 'old.file', '链接 2', '仅统计已扫描部分 · 权限不足 3']) assert.ok(JSON.stringify(render()).includes(text), text)
  const scan = find(render(), 'action').props.onClick()
  async function update(build) {
    const progress = { phase: 2, phases: 2, files: 5, directories: 6, totalBytes: 140 + build, dshHome, workspace: { ...workspace, totalBytes: build + 40, totals: { source: 40, build } } }
    writer.enqueue(new TextEncoder().encode(JSON.stringify({ progress }) + '\n')); await tick()
    const sections = render().children.filter(c => c?.type === 'section')
    assert.equal(sections.length, 2)
    assert.match(JSON.stringify(sections[0]), /会话: 80\.0%/)
    assert.doesNotMatch(JSON.stringify(render()), /old\.file|上次扫描|权限不足/)
    return sections[1].children[1].children.find(c => c.props.key === 'build').props
  }
  const a = await update(10), b = await update(120)
  assert.equal(a.title, '构建: 20.0%')
  assert.equal(b.title, '构建: 75.0%')
  assert.equal(a.style.background, b.style.background)
  await find(render(), 'action').props.onClick(); await scan
  assert.match(JSON.stringify(render()), /old\.file/)
  assert.doesNotMatch(JSON.stringify(render()), /扫描未完整|构建: 75\.0%/)
})

test('cancelling an early scan leaves workspace discovery alive', async t => {
  let finishList
  t.mock.method(globalThis, 'fetch', (_, init) => new Promise((resolve, reject) => {
    if (JSON.parse(init.body).action === 'list') finishList = () => resolve(Response.json({ ok: true, workspaceOptions: [{ id: 'demo', name: 'Demo' }] }))
    init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true })
  }))
  const R = hooks(), render = () => R.render(StorageTab, { ui })
  const pending = find(render(), 'action').props.onClick()
  await find(render(), 'action').props.onClick(); await pending
  finishList(); await tick()
  assert.deepEqual(find(render(), 'select').props.options.at(-1), { value: 'demo', label: 'Demo' })
})

test('DSH_HOME opens through local storage route without accepting client paths', async t => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push([url, JSON.parse(options.body)])
    return Response.json(calls.length === 1 ? { ok: true, opened: true } : { ok: false, error: 'invalid_action' })
  }
  const R = hooks(), render = () => R.render(StorageFileActions, { path: 'C:\\Users\\demo\\.dsh', home: true, folder: true })
  await render().children[0].props.onClick()
  assert.deepEqual(calls, [['/plugins/tweakeroo/storage-inspector', { action: 'open-home' }]])
  assert.equal(render().children[0].props['data-done'], true)
  await render().children[0].props.onClick()
  assert.match(JSON.stringify(render()), /重启 DSH/)
})

// DSH 0.3 exposes each Remote namespace as a separate Cordis service. The
// nested getter requires injection, whereas an explicit service lookup does not.
function desktopFilesContext(desktopFiles) {
  const remote = {
    get desktopFiles() { throw new Error('cannot get property "desktopFiles" without inject') },
  }
  return {
    reflect: {
      get(name) {
        if (name === 'remote') return remote
        if (name === 'remote.desktopFiles') return desktopFiles
      },
    },
  }
}

test('storage card opens the scanned directory itself, not its parent', async () => {
  const path = 'F:\\项目 A\\论文'
  const calls = []
  const desktopFiles = { async open(request) { calls.push(request); return { opened: true } } }
  const ctx = desktopFilesContext(desktopFiles)
  const R = hooks()
  const render = () => R.render(StorageFileActions, { ctx, path, folder: true })
  const buttons = render().children.filter(c => c.type === 'button')
  assert.deepEqual(buttons.map(b => b.props['aria-label']), ['打开文件夹'])
  assert.deepEqual(calls, [])
  await buttons[0].props.onClick()
  assert.deepEqual(calls, [{ path }])
  assert.equal(render().children[0].props['data-done'], true)
  assert.doesNotMatch(JSON.stringify(render()), /打开文件夹失败/)
  desktopFiles.open = async () => ({ opened: false, ok: true })
  await buttons[0].props.onClick()
  assert.match(JSON.stringify(render()), /打开文件夹失败/)
  desktopFiles.open = async () => ({ ok: true })
  await buttons[0].props.onClick()
  assert.equal(render().children[0].props['data-done'], true)
})

test('storage actions copy exact paths and use desktop open/reveal only on click', async t => {
  const path = 'F:\\项目 A\\a & b (1).apk'
  const calls = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => calls.push(text) } } })
  t.after(() => { if (original) Object.defineProperty(globalThis, 'navigator', original); else delete globalThis.navigator })
  const desktopFiles = { async open(request, signal) { calls.push(request); assert.ok(signal instanceof AbortSignal); return { opened: true } } }
  const ctx = desktopFilesContext(desktopFiles)
  const R = hooks(), render = () => R.render(StorageFileActions, { ctx, path })
  const buttons = render().children.filter(c => c.type === 'button')
  assert.deepEqual(buttons.map(b => b.props['aria-label']), ['复制完整路径', '打开文件', '打开所在文件夹'])
  assert.deepEqual(calls, [])
  for (const [i, button] of buttons.entries()) {
    await button.props.onClick()
    assert.equal(render().children[i].props['data-done'], true)
  }
  assert.deepEqual(calls, [path, { path }, { path, action: 'reveal' }])
  desktopFiles.open = async () => ({ ok: false })
  await buttons[1].props.onClick()
  assert.match(JSON.stringify(render()), /打开文件失败/)
  await buttons[0].props.onClick()
  assert.doesNotMatch(JSON.stringify(render()), /打开文件失败/)
})

test('DSH_HOME desktop fallback resolves the optional namespace when host requests it', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    calls.push(JSON.parse(init.body))
    return Response.json({ ok: false, error: 'use_desktop' })
  })
  const path = 'C:\\Users\\demo\\.dsh'
  const ctx = desktopFilesContext({ async open(request) { calls.push(request); return { opened: true } } })
  const R = hooks(), render = () => R.render(StorageFileActions, { ctx, path, home: true, folder: true })
  await render().children[0].props.onClick()
  assert.deepEqual(calls, [{ action: 'open-home' }, { path }])
  assert.equal(render().children[0].props['data-done'], true)
})

test('storage actions handle a missing optional desktop namespace without throwing', async () => {
  const R = hooks(), render = () => R.render(StorageFileActions, {
    ctx: desktopFilesContext(undefined), path: 'F:\\demo', folder: true,
  })
  await render().children[0].props.onClick()
  assert.match(JSON.stringify(render()), /当前环境不支持打开本机文件/)
})

test('a stale Host returning an empty 405 shows a restart status and supports retry', async t => {
  const props = { ui, draft: { current: null } }
  const R = hooks()
  let available = false
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (!available) return new Response(null, { status: 405 })
    return JSON.parse(init.body).action === 'list'
      ? Response.json({ ok: true, scopes: [{ id: 'shared', root: 'test' }] })
      : Response.json({ ok: true, text: 'reloaded', revision: 'rev' })
  })
  R.render(InstructionsTab, props)
  await tick()
  const failed = R.render(InstructionsTab, props)
  assert.match(JSON.stringify(failed), /重启 DSH|restart DSH/)
  assert.doesNotMatch(JSON.stringify(failed), /Unexpected end/)
  available = true
  await find(failed, 'action').props.onClick()
  assert.equal(find(R.render(InstructionsTab, props), 'textarea').props.value, 'reloaded')
})

function instructionButtons(tab) {
  const [, buttons] = tab.children[0].children[1].children
  const [cancel, save] = buttons.children
  return { cancel: cancel.props, save: save.props }
}

test('empty 200 while saving keeps the draft intact and hides JSON parser details', async t => {
  const draft = { current: { scopes: [{ id: 'shared', root: 'test' }], target: { scope: 'shared', name: 'AGENTS.md' }, doc: { text: 'old', revision: 'rev' }, text: 'new' } }
  const R = hooks()
  t.mock.method(globalThis, 'fetch', async () => new Response(null))
  const tab = R.render(InstructionsTab, { ui, draft })
  await instructionButtons(tab).save.onClick()
  assert.equal(draft.current.text, 'new')
  const result = R.render(InstructionsTab, { ui, draft })
  assert.match(JSON.stringify(result), /HTTP 200/)
  assert.doesNotMatch(JSON.stringify(result), /Unexpected end/)
  instructionButtons(result).cancel.onClick()
  const reset = R.render(InstructionsTab, { ui, draft })
  assert.equal(find(reset, 'textarea').props.value, 'old')
  assert.equal(draft.current, null)
  assert.doesNotMatch(JSON.stringify(reset), /HTTP 200/)
})

test('instructions retain the draft across settings remounts; save sends the loaded revision', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const body = JSON.parse(init.body)
    requests.push(body)
    const scopes = [{ id: 'global', root: 'test' }, { id: 'shared', root: '.agents' }, { id: 'workspace:old', root: 'unused' }]
    return Response.json({ ok: true, scopes, text: '# original', revision: 'revision1' })
  })
  const props = { ui, draft: { current: null } }
  const R = hooks()
  R.render(InstructionsTab, props)
  await tick()
  const editor = R.render(InstructionsTab, props)
  const [toolbar, path, pane] = editor.children
  const [files, actions] = toolbar.children
  assert.deepEqual(files.children.map(n => n.type), ['select', 'action'])
  assert.deepEqual(find(actions, 'mode').props.options.map(o => o.value), ['edit', 'preview'])
  assert.equal(instructionButtons(editor).cancel.label, '取消')
  assert.equal(instructionButtons(editor).cancel.disabled, true)
  assert.equal(instructionButtons(editor).save.disabled, true)
  assert.match(path.children[0], /\.agents\/AGENTS\.md$/)
  assert.ok(find(pane, 'textarea'))
  assert.equal(requests[1].scope, 'shared')
  assert.deepEqual(find(editor, 'select').props.options.map(o => o.value), ['global', 'shared'])
  find(editor, 'textarea').props.onChange({ target: { value: '# draft' } })
  assert.deepEqual(requests.map(r => r.action), ['list', 'read'])
  const reopened = hooks()
  const tab = reopened.render(InstructionsTab, props)
  assert.equal(find(tab, 'textarea').props.value, '# draft')
  const { save } = instructionButtons(tab)
  assert.equal(save.tone, 'primary')
  assert.equal(save.disabled, false)
  const pendingSave = save.onClick()
  assert.equal(instructionButtons(reopened.render(InstructionsTab, props)).cancel.disabled, true)
  await pendingSave
  assert.deepEqual(requests.at(-1), { action: 'save', scope: 'shared', name: 'AGENTS.md', text: '# draft', revision: 'revision1' })
  assert.equal(props.draft.current, null)
  const render = () => reopened.render(InstructionsTab, props)
  find(render(), 'textarea').props.onChange({ target: { value: '# discard' } })
  find(render(), 'mode').props.onChange('preview')
  const preview = render()
  assert.ok(find(preview, 'article'))
  const { cancel } = instructionButtons(preview)
  assert.equal(cancel.disabled, false)
  cancel.onClick()
  const reset = render()
  assert.equal(find(reset, 'textarea').props.value, '# draft')
  assert.equal(instructionButtons(reset).cancel.disabled, true)
  assert.equal(instructionButtons(reset).save.disabled, true)
  assert.equal(props.draft.current, null)
  assert.deepEqual(requests.map(r => r.action), ['list', 'read', 'save'])
})

test('native selection pill only calls the model after explicit send; a session change clears the panel', async t => {
  class Element extends EventTarget {
    style = {}; children = []; attrs = {}; textContent = ''; value = ''
    constructor(tag) { super(); this.tag = tag }
    set innerHTML(value) {
      this._html = value
      for (const [, tag, key] of value.matchAll(/<(\w+)[^>]*? (data-\w+)/g)) {
        const child = new Element(tag); child.setAttribute(key, ''); this.append(child)
      }
    }
    get innerHTML() { return this._html || '' }
    setAttribute(key, value) { this.attrs[key] = value }
    getAttribute(key) { return this.attrs[key] }
    append(...items) {
      for (const item of items) {
        if (typeof item === 'string') this.textContent += item
        else { item._parent = this; this.children.push(item) }
      }
    }
    appendChild(item) { this.append(item) }
    replaceChildren(...items) { this.children = []; this.append(...items) }
    querySelectorAll(tag) { return this.children.filter(el => el.tag === tag) }
    querySelector(key) { return this.children.find(el => key.slice(1, -1) in el.attrs) }
    focus() {}
    contains(other) { return other === this || this.children.some(c => c.contains?.(other)) }
    remove() {
      if (!this._parent) return
      const i = this._parent.children.indexOf(this)
      if (i >= 0) this._parent.children.splice(i, 1)
      this._parent = null
    }
  }
  const requests = []
  const observers = []
  const win = Object.assign(new EventTarget(), { innerWidth: 800, innerHeight: 600, ResizeObserver: fakeMutationObserver(observers), fetch: async (_, init) => {
    requests.push(JSON.parse(init.body)); return new Response('answer')
  } })
  const doc = Object.assign(new EventTarget(), { body: new Element('body'), head: new Element('head'), getElementById: () => null, createElement: tag => new Element(tag) })
  const preview = new Element('div')
  renderSelectionMarkdown(doc, preview, '# Title\n**bold** `example`\n<img src=x>\n```\nhello\n```')
  assert.deepEqual(preview.children.map(c => c.tag), ['strong', 'div', 'div', 'pre'])
  assert.deepEqual(preview.children[1].children.map(c => c.tag), ['strong', 'code'])
  assert.equal(preview.children[2].textContent, '<img src=x>')
  globalThis.document = doc; globalThis.window = win
  t.after(() => { delete globalThis.document; delete globalThis.window })
  const slots = slotMock()
  let changeSession
  const sessions = { list: { subscribe: fn => { changeSession = fn }, getSnapshot: () => ({ byId: {} }) } }
  const modelDirectories = { directoryFor: () => ({ store: { getSnapshot: () => ({
    current: { provider: 'google', model: 'gemini-hydrogen' },
    providers: [{ id: 'google', name: 'Google', models: [
      { id: 'gemini-hydrogen', name: 'Gemini Hydrogen', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }] } },
      { id: 'gemini-pro', name: 'Gemini Pro', reasoning: { efforts: [{ id: 'minimal', name: 'Minimal' }, { id: 'xhigh', name: 'XHigh' }] } },
    ] }],
  }) } }) }
  const prefs = { selectionFollowup: true, selectionOptions: { maxTokens: 3500, effort: 'low' } }
  const dispose = installSelectionFollowup({ slots, sessions, modelDirectories }, { getSnapshot: () => prefs }, createFakeReact())
  const action = slots['conversation.chat.selection-actions']
  const ask = action({ sessionId: 'abc', readText: () => 'quote', clearSelection() {}, dismiss() {} })
  assert.equal(ask.props.className, 'dsh-twk-sf-action')
  ask.props.onClick()
  const panel = doc.body.children[0]
  assert.equal(panel.hidden, false)
  const css = doc.head.children.find(el => el.id === 'dsh-tweakeroo-selection-followup-style').textContent
  assert.match(css, /\.dsh-twk-sf-action \{[^}]*padding:5px 10px;[^}]*font:var\(--dsw-font-xs-13,/)
  assert.match(css, /\.dsh-twk-sf \{[^}]*overflow:visible;[^}]*border:0;[^}]*box-shadow:[^}]*var\(--sf-blue\)/)
  assert.match(css, /\.dsh-twk-sf:has\(\[data-resize\][^{]+\{ box-shadow:[^}]*var\(--sf-blue\)/)
  assert.match(css, /\[data-answer\] \{[^}]*flex:1 1 auto;[^}]*overflow:auto/)
  assert.equal(panel.style.height || '', '')
  assert.equal(panel.style.minHeight, '')
  assert.equal(panel.style.maxHeight, '560px')
  panel.offsetHeight = 296
  win.dispatchEvent(new Event('resize'))
  assert.equal(panel.style.top, '292px')
  const pin = panel.querySelector('[data-pin]')
  assert.equal(pin.getAttribute('aria-pressed'), 'false')
  pin.dispatchEvent(new Event('click'))
  assert.equal(pin.getAttribute('aria-pressed'), 'true')
  const outside = new Event('pointerdown')
  Object.defineProperty(outside, 'target', { value: doc.body })
  doc.dispatchEvent(outside)
  assert.equal(panel.hidden, false)
  pin.dispatchEvent(new Event('click'))
  assert.equal(pin.getAttribute('aria-pressed'), 'false')
  assert.equal(panel.querySelector('[data-modes]').children.at(-1).hidden, true)
  assert.equal(requests.length, 0)
  const footer = panel.querySelector('[data-actions]')
  const send = footer.querySelector('[data-send]')
  assert.ok(send.children.some(el => String(el.innerHTML || '').includes('<svg') || el.children?.length))
  const optionsWrap = footer.querySelector('[data-options]')
  const [modelWrap, effortWrap, capWrap] = optionsWrap.children
  const [modelTrigger, effortTrigger, capTrigger] = [modelWrap.children[0], effortWrap.children[0], capWrap.children[0]]
  assert.equal(modelTrigger.children[0].textContent, '跟随 (Gemini Hydrogen)')
  assert.equal(effortTrigger.children[0].textContent, 'Low')
  assert.equal(capTrigger.children[0].textContent, '3500 tokens')
  const openMenu = (trigger) => {
    trigger.dispatchEvent(new Event('click'))
    const menu = doc.body.children.findLast(el => el.attrs?.role === 'listbox')
    const inner = menu.children[0]
    const options = inner.children.filter(el => el.attrs?.role === 'option')
    return { menu, inner, options }
  }
  // Model menu displays provider group header, and selecting a model shows ONLY model name on trigger.
  const modelMenu = openMenu(modelTrigger)
  assert.ok(modelMenu.inner.children.some(el => el.textContent === 'Google'))
  assert.deepEqual(modelMenu.options.map(o => o.children[0].textContent), ['跟随 (Gemini Hydrogen)', 'Gemini Hydrogen', 'Gemini Pro'])
  modelMenu.options[2].dispatchEvent(new Event('click'))
  assert.equal(modelTrigger.children[0].textContent, 'Gemini Pro')
  // Switching model dynamically updates effort options to that model's configured efforts (no "最低").
  const effortMenu = openMenu(effortTrigger)
  assert.deepEqual(effortMenu.options.map(o => o.children[0].textContent), ['跟随', 'Minimal', 'XHigh'])
  effortMenu.options[2].dispatchEvent(new Event('click'))
  assert.equal(effortTrigger.children[0].textContent, 'XHigh')
  const capMenu = openMenu(capTrigger)
  assert.ok(capMenu.options.some(o => o.children[0].textContent === '3500 tokens'))
  capMenu.options.find(o => o.children[0].textContent === '1024 tokens').dispatchEvent(new Event('click'))
  assert.equal(requests.length, 0)
  for (const question of ['one', 'two']) {
    panel.querySelector('[data-question]').value = question
    send.dispatchEvent(new Event('click'))
    assert.equal(modelTrigger.disabled, true)
    assert.equal(effortTrigger.disabled, true)
    assert.equal(capTrigger.disabled, true)
    await tick()
    assert.equal(modelTrigger.disabled, false)
    assert.equal(effortTrigger.disabled, false)
    assert.equal(capTrigger.disabled, false)
    assert.equal(requests.at(-1).options.mode, 'custom')
    assert.equal(requests.at(-1).options.provider, 'google')
    assert.equal(requests.at(-1).options.model, 'gemini-pro')
    assert.equal(requests.at(-1).options.effort, 'xhigh')
    assert.equal(requests.at(-1).options.maxTokens, 1024)
  }
  assert.equal(requests[0].contextMode, 'selection')
  assert.deepEqual(requests[1].history, [{ role: 'user', text: 'one' }, { role: 'assistant', text: 'answer' }])
  assert.deepEqual(prefs.selectionOptions, { maxTokens: 3500, effort: 'low' })
  // The growing answer keeps the panel and its footer on screen.
  panel.offsetHeight = 560
  observers[0].trigger()
  assert.deepEqual([panel.style.width, panel.style.top, panel.style.minHeight], ['420px', '28px', ''])
  // Dragging the header moves the window without leaving the viewport.
  const startLeft = parseFloat(panel.style.left)
  const startTop = parseFloat(panel.style.top)
  const pointer = (el, type, clientX, clientY, pointerId = 1) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { button: 0, clientX, clientY, pointerId }))
  pointer(panel.querySelector('[data-header]'), 'pointerdown', 100, 100)
  pointer(doc, 'pointermove', 70, 90)
  pointer(doc, 'pointerup', 70, 90)
  assert.equal(parseFloat(panel.style.left), startLeft - 30)
  assert.equal(parseFloat(panel.style.top), startTop - 10)
  assert.equal(panel.style.minHeight, '')
  const handles = panel.children.filter(el => el.getAttribute('data-resize'))
  assert.deepEqual(handles.map(el => el.style.cursor).sort(), ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'].map(dir => `${dir}-resize`))
  const corner = handles.find(el => el.getAttribute('data-resize') === 'nw')
  pointer(corner, 'pointerdown', 100, 100)
  pointer(doc, 'pointermove', 60, 50, 2)
  assert.equal(panel.style.width, '420px')
  pointer(doc, 'pointermove', 60, 50)
  pointer(doc, 'pointercancel', 60, 50)
  pointer(doc, 'pointermove', 0, 0)
  const bounds = () => [panel.style.left, panel.style.top, panel.style.width, panel.style.minHeight]
  assert.deepEqual(bounds(), ['298px', '12px', '460px', '566px'])
  assert.equal(panel.style.maxHeight, '566px')
  for (const [target, reason] of [[corner, 'lostpointercapture'], [win, 'blur']]) {
    pointer(corner, 'pointerdown', 100, 100)
    pointer(target, reason, 100, 100)
    pointer(doc, 'pointermove', 0, 0)
    assert.deepEqual(bounds(), ['298px', '12px', '460px', '566px'], reason)
  }
  Object.assign(win, { innerWidth: 375, innerHeight: 460 })
  win.dispatchEvent(new Event('resize'))
  assert.deepEqual(bounds(), ['12px', '12px', '351px', '436px'])
  assert.equal(panel.style.maxHeight, '436px')
  Object.assign(win, { innerWidth: 800, innerHeight: 600 })
  win.dispatchEvent(new Event('resize'))
  assert.deepEqual(bounds(), ['298px', '12px', '460px', '566px'])
  // Opening a second selection keeps the asked window open and opens a new window; cache mode locks both model & effort.
  prefs.selectionOptions.mode = 'cache'
  action({ sessionId: 'abc', readText: () => 'quote2', clearSelection() {}, dismiss() {} }).props.onClick()
  const openPanels = doc.body.children.filter(el => el.attrs?.role === 'dialog')
  assert.equal(openPanels.length, 2)
  const panel2 = openPanels[1]
  assert.deepEqual([panel2.style.width, panel2.style.minHeight], ['420px', ''])
  panel2.offsetHeight = 296
  win.dispatchEvent(new Event('resize'))
  const leftEdge = panel2.children.find(el => el.getAttribute('data-resize') === 'w')
  pointer(leftEdge, 'pointerdown', 100, 100)
  pointer(doc, 'pointermove', 50, 100)
  pointer(doc, 'pointerup', 50, 100)
  assert.deepEqual([panel2.style.width, panel2.style.minHeight, panel2.style.top], ['470px', '', '292px'])
  const footer2 = panel2.querySelector('[data-actions]')
  const [m2, e2, c2] = footer2.querySelector('[data-options]').children.map(w => w.children[0])
  assert.equal(m2.disabled, true)
  assert.equal(m2.children[0].textContent, '跟随 (Gemini Hydrogen)')
  assert.equal(e2.disabled, true)
  assert.equal(e2.children[0].textContent, '跟随')
  assert.equal(c2.children[0].textContent, '3500 tokens')
  const modes2 = panel2.querySelector('[data-modes]').children
  modes2[0].dispatchEvent(new Event('click'))
  assert.equal(m2.disabled, false)
  assert.equal(e2.disabled, false)
  assert.equal(e2.children[0].textContent, 'Low')
  assert.equal(requests.length, 2)
  // Session switch auto-closes only the unasked/unpinned window; pinned or asked windows require manual close.
  changeSession()
  assert.equal(panel2.hidden, true)
  assert.equal(observers[1].target, null)
  assert.equal(panel.hidden, false)
  pointer(corner, 'pointerdown', 100, 100)
  panel.querySelector('[data-close]').dispatchEvent(new Event('click'))
  pointer(doc, 'pointermove', 0, 0)
  assert.deepEqual(bounds(), ['298px', '12px', '460px', '566px'])
  assert.equal(panel.hidden, true)
  assert.equal(observers[0].target, null)
  dispose()
  assert.equal(slots['conversation.chat.selection-actions'], undefined)
})
