import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { createFollowupService, followupUsage, selectionContext, parseSuggestedPrompts } from '../src/host/services/followups.js'
import { consumeSelectionStream } from '../src/client/features/prompts/selection-followup.js'
import { localPluginRequest } from '../src/client/core/services.js'
import { followupUsageLabel } from '../src/client/features/prompts/followup-suggestions.js'
import { apply } from '../lib/index.js'
import { INSTRUCTIONS_ROUTE, STORAGE_ROUTE, SELECTION_ROUTE, SUGGESTIONS_ROUTE } from '../src/host/core/http-router.js'
import { loadClientModule } from './helpers.mjs'

const msg = (role, text, kind = role) => ({ id: text, role, source: { kind }, content: [{ type: 'text', text }, { type: 'reasoning', text: 'secret' }] })
const turn = { sessionId: 's', turn: 7, seq: 103, count: 2 }
const side = { sessionId: 's', selection: 'quote', question: 'why?' }
const collect = async stream => { let text = ''; for await (const chunk of stream) text += chunk; return text }
function fixture() {
  const calls = []
  const messages = [msg('system', 'secret'), msg('developer', 'secret'), msg('user', 'request'), msg('user', 'secret', 'injection'), msg('tool', 'secret'), msg('assistant', 'reply', 'model')]
  const session = {
    requestHeader: () => ({ config: { provider: 'local', model: 'model' } }),
    readEvents: async (from, to) => from === 103 && to === 104 ? [{ type: 'assistant/message', data: { turn: 7, message: messages.at(-1) } }] : [],
    deriveMessages: () => messages,
    append: () => assert.fail('never modify transcript'),
  }
  const llm = { async *stream(options) {
    calls.push(options)
    yield { type: 'reasoning-delta', text: 'secret' }
    const text = options.purpose === 'tweakeroo-suggestions' ? '["First", "First", "Second", "Third"]' : '你好'
    yield { type: 'text-delta', index: 1, text }
    yield { type: 'block-end', index: 1, block: { type: 'text', text } }
    if (text === '你好') yield { type: 'block-end', index: 2, block: { type: 'text', text: '！' } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } }
  const service = createFollowupService({ getSession: id => id === 'missing' ? undefined : session, getLlm: () => llm, getDefaultModel: () => null })
  return { session, service, calls, llm }
}

test('follow-up streams use stable routing IDs isolated by session and purpose', async () => {
  const route = { provider: 'opencode-go', model: 'deepseek-v4.1-flash' }
  for (const prepared of [false, true]) {
    for (const mode of ['compact', 'custom', 'cache']) {
      const { service, session, calls, llm } = fixture()
      session.requestHeader = () => ({ config: route })
      if (prepared) llm.prepareCall = async config => ({ config, stream: llm.stream })
      const options = { mode, ...route }
      for (const sessionId of ['session-a', 'session-b', 'session-a']) {
        await service.suggest({ ...turn, sessionId, options, refresh: true })
        await collect(service.ask({ ...side, sessionId, options, contextMode: mode === 'cache' ? 'cache' : 'selection' }))
      }
      const ids = calls.map(req => req.sessionId)
      for (const id of ids) assert.match(id, /^[a-f0-9]{64}$/)
      assert.equal(new Set(ids.slice(0, 4)).size, 4)
      assert.deepEqual(ids.slice(4), ids.slice(0, 2))
      service.dispose()
    }
  }
})

test('suggestions use real session coordinates, share in-flight work and cache only the relevant session', async () => {
  const { service, calls } = fixture()
  await assert.rejects(service.suggest({ ...turn, seq: 102 }), /Closing event not found/)
  const [a, b] = await Promise.all([service.suggest(turn), service.suggest(turn)])
  assert.deepEqual(a, { items: ['First', 'Second'] })
  assert.deepEqual(a, b)
  await service.suggest(turn)
  assert.equal(calls.length, 1)
  const req = calls[0]
  assert.equal(req.model, 'model')
  assert.equal(req.provider, 'local')
  assert.equal(req.tools, undefined)
  assert.deepEqual(JSON.parse(req.messages[0].content[0].text), { user: 'request', reply: 'reply' })
  await service.suggest({ ...turn, refresh: true })
  assert.deepEqual(JSON.parse(calls[1].messages[0].content[0].text).avoid, a.items)
  await service.suggest({ ...turn, sessionId: 'other' })
  assert.equal(calls.length, 3)
  assert.deepEqual(parseSuggestedPrompts('```json\n{"items":["Foo"]}\n```', 2), ['Foo'])
  assert.deepEqual(parseSuggestedPrompts('1. Hello\n2. World', 2), ['Hello', 'World'])
  assert.deepEqual(parseSuggestedPrompts('["truncated', 2), [])
})

test('closing reply diagnostics distinguish preflight failures without invoking the model', async () => {
  const { session, service, calls } = fixture()
  const [answer] = await session.readEvents(103, 104)
  const messages = session.deriveMessages()
  for (const [event, context, reason] of [
    [{ type: 'turn/end' }, messages, /Turn ended without/],
    [{ type: 'step/end' }, messages, /received step\/end/],
    [{ ...answer, data: { turn: 8 } }, messages, /belongs to turn 8/],
    [{ ...answer, data: { ...answer.data, interrupted: true } }, messages, /interrupted/],
    [answer, [], /No assistant message/],
    [answer, [...messages, msg('assistant', 'other')], /differs from latest/],
    [answer, [...messages, msg('user', 'next')], /New user message/],
    [answer, [{ ...messages.at(-1), content: [] }], /contains no text/],
  ]) {
    session.readEvents = async () => [event]
    session.deriveMessages = () => context
    await assert.rejects(service.suggest(turn), reason)
  }
  assert.equal(calls.length, 0)
})

test('suggestions distinguish token limits, malformed output, empty text and provider errors without retrying', async () => {
  for (const [text, kind, message] of [
    ['', 'max-tokens', /max-tokens: 320/], ['["short', 'max-tokens', /max-tokens: 320/],
    ['["short', 'stop', /No valid suggestions/], ['', 'stop', /Empty model response/],
    ['', 'error', /provider quota exceeded/],
  ]) {
    const { service, llm } = fixture()
    let calls = 0
    llm.stream = async function* () {
      calls++
      if (text) yield { type: 'text-delta', index: 0, text }
      yield { type: 'finish', reason: { kind, failure: { message: 'provider quota exceeded' } } }
    }
    await assert.rejects(service.suggest(turn), message)
    assert.equal(calls, 1)
  }
})

test('shared suggestions abort only after the last client leaves and a retry starts cleanly', async () => {
  const { service, llm } = fixture()
  const original = llm.stream
  const calls = []
  llm.stream = async function* ({ signal }) {
    calls.push(signal)
    await once(signal, 'abort')
    signal.throwIfAborted()
  }
  const a = new AbortController(), b = new AbortController()
  const one = service.suggest(turn, a.signal), two = service.suggest(turn, b.signal)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls.length, 1)
  a.abort()
  await assert.rejects(one, { name: 'AbortError' })
  assert.equal(calls[0].aborted, false)
  b.abort()
  await assert.rejects(two, { name: 'AbortError' })
  assert.equal(calls[0].aborted, true)
  llm.stream = original
  assert.deepEqual((await service.suggest(turn)).items, ['First', 'Second'])
  service.dispose()
})

test('cache mode preserves the derived prefix and tool history, never appends or borrows the main cursor', async () => {
  const { session, service, calls, llm } = fixture()
  const prefix = structuredClone(session.deriveMessages())
  const tools = [{ name: 'sample', parameters: {}, description: 'test' }]
  const config = { provider: 'local', model: 'model', reasoningEffort: 'high', temperature: 0.5, maxTokens: 8192 }
  session.requestHeader = () => ({ config, tools })
  session.toolHistory = () => ({ tools, updates: [] })
  const stream = llm.stream
  llm.prepareCall = async (cfg, signal, resolve) => ({ config: resolve(cfg, { reasoning: { efforts: [{id:'low'}] } }), async *stream(req) {
    for await (const event of stream(req)) {
      if (event.type === 'finish') yield { type: 'usage', usage: { inputTokens: 8, cacheWriteTokens: 2, cacheReadTokens: 90, outputTokens: 4 } }
      yield event
    }
  } })
  const options = { mode: 'cache', provider: 'other', model: 'ignore', effort: 'low', maxTokens: 601 }
  const batch = await service.suggest({ ...turn, options })
  assert.deepEqual(batch.usage, { read: 90, total: 100, output: 4 })
  assert.equal((await service.suggest({ ...turn, options })).reused, true)
  let usage
  await collect(service.ask({ ...side, options, contextMode: 'cache' }, null, value => { usage = value }))
  assert.deepEqual(usage, batch.usage)
  assert.equal(calls.length, 2)
  for (const req of calls) {
    assert.deepEqual(req.messages.slice(0, -1), prefix)
    assert.equal(req.messages.at(-1).role, 'user')
    assert.equal(req.system, undefined)
    assert.ok(req.sessionId && req.sessionId !== turn.sessionId)
    assert.deepEqual(req.tools, tools)
    assert.deepEqual(req.toolHistory, session.toolHistory())
    assert.equal(req.reasoningEffort, 'high')
    assert.equal(req.provider, 'local')
    assert.equal(req.maxTokens, 601)
  }
  assert.deepEqual(session.deriveMessages(), prefix)
  assert.equal(config.maxTokens, 8192)
  await assert.rejects(collect(service.ask({ ...side, options, contextMode: 'selection' })), /Conflicting/)
  session.requestHeader = () => undefined
  await assert.rejects(service.suggest({ ...turn, options }), /No configured/)
})

test('custom route gets compact text only; limits and selected route are part of the suggestion key', async () => {
  const { session, service, calls } = fixture()
  session.deriveMessages().at(-1).content[0].text = 'a'.repeat(2000)
  const options = { mode: 'custom', provider: 'other', model: 'small', effort: 'medium', maxTokens: 700, maxContextChars: 150 }
  await service.suggest(turn)
  await service.suggest({ ...turn, options })
  await collect(service.ask({ ...side, options, contextMode: 'recent' }))
  assert.equal(calls.length, 3)
  assert.equal(calls[0].maxTokens, 320)
  for (const req of calls.slice(1)) {
    assert.equal(req.provider, 'other')
    assert.equal(req.model, 'small')
    assert.equal(req.maxTokens, 700)
    assert.equal(req.reasoningEffort, 'medium')
    assert.equal(req.tools, undefined)
    assert.doesNotMatch(JSON.stringify(req.messages), /secret/)
  }
  assert.equal(JSON.parse(calls[1].messages[0].content[0].text).reply.length, 150)
  await assert.rejects(collect(service.ask({ ...side, options, contextMode: 'cache' })), /Conflicting/)
  await assert.rejects(service.suggest({ ...turn, options: { mode: 'custom' } }), /No configured/)
})

test('usage labels distinguish reads, zero hits, omissions and reused batches', () => {
  const u = followupUsage({ inputTokens: 8, cacheReadTokens: 90, cacheWriteTokens: 2 })
  assert.match(followupUsageLabel(u), /90 \/ 100 tokens · 90.0%/)
  assert.match(followupUsageLabel(followupUsage({ inputTokens: 5, cacheReadTokens: 0 })), /0.0%/)
  assert.doesNotMatch(followupUsageLabel(followupUsage({ inputTokens: 5 })), /%/)
  assert.equal(followupUsageLabel(u, true), '')
})

test('selection decoder handles split UTF-8 and rejects truncated usage frames', async () => {
  const headers = { 'Content-Type': 'application/x-ndjson' }
  const bytes = new TextEncoder().encode('{"text":"问答"}\n{"done":true,"usage":{"read":50,"total":60}}\n')
  const res = new Response(new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(Uint8Array.of(b)); c.close() } }), { headers })
  let text = ''
  assert.deepEqual(await consumeSelectionStream(res, chunk => { text += chunk }), { read: 50, total: 60 })
  assert.equal(text, '问答')
  await assert.rejects(consumeSelectionStream(new Response('{"text":"a"}\n', { headers }), () => {}))
})

test('tool requests cannot start an agent loop or execute a tool', async () => {
  const { service, llm } = fixture()
  let attempts = 0
  llm.stream = async function * () {
    attempts++
    yield { type: 'tool-call-delta', argumentsDelta: '{}' }
    yield { type: 'finish', reason: { kind: 'tool-calls' } }
  }
  await assert.rejects(service.suggest({ ...turn, options: { mode: 'cache' } }), /Tool calls are disabled/)
  assert.equal(attempts, 1)
})

test('configured routes use prepareCall and the lightest supported reasoning effort', async () => {
  const { service, llm, calls } = fixture()
  llm.prepareCall = async (config, signal, resolve) => {
    assert.equal(signal.aborted, false)
    const info = { reasoning: { efforts: [{ id: 'high' }, { id: 'minimal' }] } }
    return { config: resolve(config, info), stream: llm.stream }
  }
  await service.suggest(turn)
  assert.equal(calls[0].reasoningEffort, 'minimal')
  assert.equal(calls[0].provider, 'local')
})

test('selection is context-free by default; explicit history omits private messages and tools', async () => {
  const { service, calls, session } = fixture()
  assert.equal(await collect(service.ask(side)), '你好！')
  assert.deepEqual(JSON.parse(calls[0].messages[0].content[0].text).context, [])
  const history = [{ role: 'system', text: 'secret' }, { role: 'user', text: 'last' }]
  await collect(service.ask({ ...side, contextMode: 'all', history }))
  assert.doesNotMatch(JSON.stringify(calls[1].messages), /secret/)
  const data = JSON.parse(calls[1].messages[0].content[0].text)
  assert.deepEqual(data.history, [history[1]])
  assert.deepEqual(data.context.map(x => x.text), ['request', 'reply'])
  session.deriveMessages = () => Array.from({ length: 10 }, (_, i) => msg('user', `${i}`))
  assert.deepEqual(selectionContext(session, 'recent').map(x => x.text), ['5', '6', '7', '8', '9'])
  await assert.rejects(collect(service.ask({ ...side, sessionId: 'missing' })), /unavailable/)
  await assert.rejects(collect(service.ask(side, AbortSignal.abort())), { name: 'AbortError' })
  service.dispose()
  await assert.rejects(collect(service.ask(side)), { name: 'AbortError' })
  assert.equal(calls.length, 2)
})

test('host composition: authenticated JSON routes, LAN isolation, local workspace list and streaming response', async t => {
  const root = await mkdtemp(join(tmpdir(), 'tweakeroo-host-'))
  const project = join(root, 'project')
  const home = join(root, 'home')
  await mkdir(home)
  await mkdir(project)
  const { session, llm } = fixture()
  const routes = new Map()
  const cleanups = []
  const deps = {
    webServer: { register(spec) { routes.set(spec.path, spec); return () => routes.delete(spec.path) } },
    workspaceRegistry: { list: () => [{ id: 'one', title: 'Demo', path: project }] },
    sessions: { get: () => session }, llm,
  }
  const ctx = { get: key => deps[key], effect: fn => cleanups.push(fn()), inject(keys, fn) { if (deps[keys[0]]) cleanups.push(fn(deps)) } }
  const server = createServer((req, res) => routes.get(req.url).handler(req, res))
  t.after(async () => {
    server.closeAllConnections(); server.close()
    for (const fn of cleanups.reverse()) if (typeof fn === 'function') fn()
    await rm(root, { recursive: true, force: true })
  })
  apply(ctx, { dshHome: home, settingsPath: join(home, 'settings.json') })
  for (const key of [INSTRUCTIONS_ROUTE, STORAGE_ROUTE, SELECTION_ROUTE, SUGGESTIONS_ROUTE]) assert.equal(routes.get(key).auth, 'required')
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const post = (path, body, headers) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
  assert.equal((await fetch(base + SELECTION_ROUTE)).status, 405)
  assert.equal((await post(INSTRUCTIONS_ROUTE, {}, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post(INSTRUCTIONS_ROUTE, {}, { Origin: 'https://example.org' })).status, 403)
  for (const key of [INSTRUCTIONS_ROUTE, STORAGE_ROUTE]) assert.equal((await post(key, { action: 'list' }, { 'x-tweakeroo-lan': '1' })).status, 403)
  const listed = await (await post(INSTRUCTIONS_ROUTE, { action: 'list' })).json()
  assert.deepEqual(listed.scopes.map(s => s.id), ['shared', 'global'])
  const target = { scope: 'global', name: 'AGENTS.md' }
  const saved = await (await post(INSTRUCTIONS_ROUTE, { action: 'save', ...target, revision: null, text: 'hello' })).json()
  assert.equal(saved.ok, true)
  assert.equal((await (await post(INSTRUCTIONS_ROUTE, { action: 'read', ...target })).json()).text, 'hello')
  assert.equal((await (await post(INSTRUCTIONS_ROUTE, { action: 'read', ...target, scope: 'workspace:one' })).json()).ok, false)
  await writeFile(join(project, 'demo.txt'), 'hello')
  const storage = await (await post(STORAGE_ROUTE, { action: 'scan', workspaceId: 'one' })).json()
  assert.equal(storage.ok, true, storage.error)
  assert.equal(storage.workspace.totalBytes, 5)
  const scan = { action: 'scan', workspaceId: 'one', streamFormat: 'ndjson' }
  assert.equal((await post(STORAGE_ROUTE, scan, { 'x-tweakeroo-lan': '1' })).status, 403)
  const progress = []
  const streamed = await localPluginRequest(base + STORAGE_ROUTE, scan, true, undefined, p => progress.push(p))
  assert.equal(streamed.workspace.largest[0].fullPath, join(project, 'demo.txt'))
  assert.equal(progress[0].phase, 1)
  assert.equal(progress.at(-1).phase, 2)
  assert.equal(progress.at(-1).totalBytes, streamed.dshHome.totalBytes + 5)
  const refused = await localPluginRequest(base + STORAGE_ROUTE, { ...scan, workspaceId: project }, true, undefined, () => assert.fail('invalid root must not start a scan'))
  assert.equal(refused.error, 'workspace_not_registered')
  assert.deepEqual((await (await post(SUGGESTIONS_ROUTE, turn)).json()).items, ['First', 'Second'])
  assert.equal(await (await post(SELECTION_ROUTE, side)).text(), '你好！')
  const framed = await post(SELECTION_ROUTE, { ...side, streamFormat: 'ndjson' })
  let result = ''
  assert.equal(await consumeSelectionStream(framed, text => { result += text }), null)
  assert.equal(result, '你好！')
  assert.equal((await post(SELECTION_ROUTE, {})).status, 400)

  // A dropped HTTP connection must reach the provider, not just hide the result.
  const client = new AbortController()
  const deadline = AbortSignal.timeout(5000)
  let stopped
  llm.stream = async function* ({ signal }) {
    stopped = once(signal, 'abort', { signal: deadline })
    client.abort()
    await stopped
    signal.throwIfAborted()
  }
  await assert.rejects(fetch(base + SUGGESTIONS_ROUTE, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...turn, refresh: true }), signal: AbortSignal.any([client.signal, deadline]),
  }), { name: 'AbortError' })
  assert.ok(stopped)
  await stopped
})

test('built settings search exposes all four features', () => {
  const { filterSettingsSearch } = loadClientModule()
  for (const [key, id] of [['AGENTS.md', 'instructions'], ['磁盘', 'storage'], ['智能追问', 'followup-suggestions'], ['划词', 'selection-followup']]) {
    assert.ok(filterSettingsSearch(key).some(row => row.id === id))
  }
})
