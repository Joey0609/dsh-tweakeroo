import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionSearchService } from '../src/host/services/session-search.js'

const text = text => ({ type: 'text', text })
const turn = n => ({ type: 'turn/start', data: { turn: n } })
const title = title => ({ type: 'session/title', data: { title } })
const user = (s, ...blocks) => ({ type: 'user/message', data: { source: { kind: 'user' }, content: [text(s), ...blocks] } })
function mock(logs) {
  const counts = { list: 0, leases: 0, disposed: 0, reads: [] }
  const entries = () => Object.entries(logs).map(([id, log]) => ({ header: { id, origin: log.origin }, live: !!log.live, persisted: true }))
  const query = {
    async listSessions() { counts.list++; return entries() },
    async observeSession(id, options) {
      assert.equal(options.projectionMode, 'none')
      const log = logs[id]
      if (log.broken) throw Error('PRIVATE ERROR')
      counts.leases++
      log.data ||= { async readEvents(a, b) {
        counts.reads.push([id, a, b]); log.onRead?.()
        return log.events.slice(a, b).map((event, i) => ({ ...event, seq: i + a }))
      } }
      return {
        header: { id, origin: log.origin }, cursor: log.events.length - 1, data: log.data,
        inheritedEventCount: log.seed || 0, source: log.live ? 'live' : 'prepared',
        revision: log.live ? undefined : log.rev || 'a', [Symbol.dispose]() { counts.disposed++ },
      }
    },
  }
  const service = createSessionSearchService({
    getSessionQuery: () => query,
    getSessionPersistence: () => ({ list: () => entries().map(({ header }) => ({ header, revision: logs[header.id].rev || 'a' })) }),
    getWorkspaces: () => Object.entries(logs).map(([id, log]) => ({ id: log.workspace || 'w', sessionIds: [id] })),
    getArchivedSessionIds: () => Object.keys(logs).filter(id => logs[id].archived),
  })
  return { counts, service, search: (query, opts = {}, signal) => service.handle({ action: 'search', query, ...opts }, signal) }
}

test('search matches literal Chinese substrings, only human text and latest title by default', async () => {
  const injected = user('自动注入上下文')
  injected.data.source.kind = 'context'
  const { search, counts } = mock({ a: { events: [title('旧标题'), turn(3), injected, user('如何复用上下文缓存？'),
    { type: 'assistant/message', data: { turn: 3, message: { content: [text('回复上下文'), { type: 'reasoning', text: '思考' }] } } },
    { type: 'tool/result', data: { turn: 3, message: { content: [text('工具上下文')] }, meta: { text: '隐私' } } }, title('新标题')] } })
  const { groups: [group] } = await search('上下文')
  assert.equal(group.title, '新标题')
  assert.deepEqual(group.hits, [{ role: 'user', seq: 3, turn: 3, snippet: '如何复用上下文缓存？' }])
  assert.equal((await search('新标')).groups[0].hits[0].role, 'title')
  assert.equal((await search('旧标题')).groups.length, 0)
  assert.deepEqual((await search('上下文', { includeTools: true, includeAssistant: true })).groups[0].hits.map(h => h.role), ['user', 'assistant', 'tool'])
  for (const q of ['自动注入', '思考', '隐私']) assert.equal((await search(q, { includeTools: true, includeAssistant: true })).groups.length, 0)
  assert.equal((await search('上下文', { mode: 'assistant' })).groups[0].total, 1)
  assert.equal((await search('上下文', { includeUser: false })).groups.length, 0)
  assert.equal(counts.leases, counts.disposed)
})

test('workspace membership, archival and session origin are respected even on targeted queries', async () => {
  const events = [turn(1), user('检索内容')]
  const logs = { a: { events, archived: true }, b: { events, workspace: 'b' }, side: { events, origin: 'side' },
    sub: { events, origin: 'subagent' }, fork: { events, seed: 2 }, rew: { events, seed: 2, origin: 'rewind' }, bad: { broken: true } }
  const { search } = mock(logs)
  const page = await search('内容', { mode: 'user' })
  assert.deepEqual(page.groups.map(g => g.sessionId), ['b', 'rew'])
  assert.equal(page.partial, true); assert.equal(page.skipped, 1)
  assert.doesNotMatch(JSON.stringify(page), /PRIVATE/)
  assert.equal((await search('内容', { workspaceId: 'w', sessionId: 'b' })).groups.length, 0)
  assert.equal((await search('内容', { sessionId: 'a' })).groups.length, 0)
  assert.equal((await search('内容', { includeArchived: true })).groups[0].archived, true)
  logs.a.archived = false
  assert.equal((await search('内容', { sessionId: 'a' })).groups[0].archived, false)
})

test('image filter matches only user image names and accompanying text without opening attachments', async () => {
  const image = { type: 'image', attachment: { name: 'C:\\private\\草稿.PNG', get data() { throw Error('bytes read') } } }
  const { search } = mock({ x: { events: [turn(1), user('草稿'), user('试试这个', image)] } })
  const opts = { mode: 'image' }
  const [hit] = (await search('草稿.png', opts)).groups[0].hits
  assert.equal(hit.seq, 2); assert.equal(hit.hasImage, true)
  assert.equal((await search('试试', opts)).groups[0].total, 1)
  assert.equal((await search('private', opts)).groups.length, 0)
  assert.equal((await search('PNG')).groups.length, 0)
})

test('cold revisions and stable live cuts reuse documents; live appends only read the tail; rebuild invalidates', async () => {
  const logs = { cold: { events: [user('abc')] }, live: { live: true, events: [turn(2), user('abc')] } }
  const { search, counts, service } = mock(logs)
  assert.equal(counts.list, 0)
  await Promise.all([search('abc'), search('ABC')])
  assert.equal(counts.reads.length, 2)
  logs.live.events.push(user('追加'))
  logs.cold.events = [user('追加')]; logs.cold.rev = 'b'
  const { groups } = await search('追加', { mode: 'user' })
  assert.equal(groups.length, 2); assert.equal(groups[1].hits[0].turn, 2)
  assert.deepEqual(counts.reads.slice(-2), [['cold', 0, 1], ['live', 2, 3]])
  await service.handle({ action: 'rebuild' })
  assert.equal(counts.reads.length, 4)
  await search('追加'); assert.equal(counts.reads.length, 6)
  assert.equal(counts.leases, counts.disposed)
})

test('advancing a live cut under a narrower filter preserves all previously indexed roles', async () => {
  const live = { live: true, events: [turn(1), user('提问')] }
  const { search } = mock({ x: live })
  assert.equal((await search('提问', { includeAssistant: true })).groups[0].total, 1)
  live.events.push({ type: 'assistant/message', data: { turn: 1, message: { content: [text('追加回复')] } } })
  assert.equal((await search('追加回复')).groups.length, 0)
  assert.equal((await search('追加回复', { mode: 'assistant' })).groups[0].hits[0].seq, 2)
})

test('paging at session and message boundaries keeps every matching event reachable', async () => {
  const events = [title('primary'), turn(1), ...Array.from({ length: 15 }, (_, i) => user(`match ${i}`))]
  const { search } = mock(Object.fromEntries(Array.from({ length: 31 }, (_, n) => [`s${n}`, { events }])))
  const page = await search('match')
  assert.equal(page.hasMore, true); assert.equal(page.groups.length, 30)
  const next = await search('match', { offset: page.nextOffset })
  assert.equal(next.hasMore, false); assert.equal(next.groups[0].sessionId, 's30')
  const first = page.groups[0]
  assert.equal(first.hasMore, true); assert.equal(first.total, 15)
  const [rest] = (await search('match', { sessionId: first.sessionId, hitOffset: first.nextHitOffset })).groups
  assert.equal(rest.hasMore, false); assert.deepEqual(rest.hits.map(h => h.seq), [14, 15, 16])
})

test('invalid inputs do not touch the corpus; cancellation releases the observation and never caches partial rows', async () => {
  const abort = new AbortController()
  const { search, service, counts } = mock({ a: { events: [user('question')], onRead: () => abort.abort() } })
  assert.equal((await search(' ')).groups.length, 0)
  assert.equal((await search('xx', { offset: -1 })).ok, false)
  assert.equal((await search('xx', { mode: 'anything' })).ok, false)
  assert.equal(counts.list, 0)
  await assert.rejects(search('question', {}, abort.signal), { name: 'AbortError' })
  assert.equal(counts.disposed, 1)
  await search('question'); assert.equal(counts.reads.length, 2)
  service.dispose()
  assert.equal((await search('question')).ok, false)
})

test('incremental onGroup streams matched sessions in order as batches complete', async () => {
  const { service } = mock({
    s1: { events: [user('alpha hit 1')] },
    s2: { events: [user('no match')] },
    s3: { events: [user('alpha hit 2')] },
    s4: { events: [user('alpha hit 3')] },
    s5: { events: [user('alpha hit 4')] },
  })
  const streamed = []
  const result = await service.handle({ action: 'search', query: 'alpha' }, undefined, group => streamed.push(group.sessionId))
  assert.equal(result.ok, true)
  assert.deepEqual(streamed, ['s1', 's3', 's4', 's5'])
  assert.deepEqual(result.groups.map(g => g.sessionId), streamed)
})
