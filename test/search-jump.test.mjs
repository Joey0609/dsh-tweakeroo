import test from 'node:test'
import assert from 'node:assert/strict'
import { createSearchJump } from '../src/client/features/workspace/search-jump.js'

const hit = { sessionId: 'one', seq: 23, turn: 1, role: 'user', query: '会话', snippet: '搜索会话' }
function fixture(t, events, rows, load = async () => {}) {
  const calls = []
  const doc = new EventTarget()
  const root = {
    getAttribute: k => k === 'data-conversation-session' ? 'one' : 'main',
    querySelectorAll: () => rows.map(({ key, text, kind = 'user' }) => ({
      getAttribute: k => ({ 'data-chat-turn': '1', 'data-chat-node-key': key, 'data-chat-flow-kind': kind })[k],
      hasAttribute: () => false, textContent: text,
      scrollIntoView: () => calls.push(['scroll', key]),
      animate: () => { calls.push(['highlight', key]); return { cancel: () => calls.push(['clear', key]) } },
    })),
    querySelector: () => null,
  }
  doc.querySelectorAll = () => [{ getAttribute: k => k === 'data-conversation-session' ? 'one' : 'embedded' }, root]
  globalThis.document = doc
  const services = {
    uiWorkspace: { openSession: id => calls.push(['open', id]) },
    sessions: { binding: () => ({
      session: { getSnapshot: () => ({ openState: 'open', hasMore: true }), loadThrough: seq => { calls.push(['load', seq]); return load() } },
      eventSource: { getSnapshot: () => ({ entries: events.map(event => ({ type: 'event', event })) }) },
    }) },
  }
  const jump = createSearchJump({ get: k => services[k] })
  t.after(() => { jump.dispose(); delete globalThis.document })
  return { jump, calls, doc }
}

test('title opens just the session and disposal prevents more navigation', async t => {
  const { jump, calls } = fixture(t, [], [])
  assert.equal(await jump.open({ ...hit, role: 'title' }), true)
  jump.dispose()
  assert.equal(await jump.open(hit), false)
  assert.deepEqual(calls, [['open', 'one']])
})

test('loads prior history and resolves repeated text by user event ID, disposing highlight', async t => {
  const events = []
  const { jump, calls } = fixture(t, events, [{ key: '13:input-messagea', text: hit.snippet }, { key: '13:input-messageb', text: hit.snippet }], async () => {
    events.push({ type: 'user/message', seq: 23, data: { id: 'b' } })
  })
  await jump.open(hit)
  jump.dispose()
  assert.deepEqual(calls, [['open', 'one'], ['load', 23], ['scroll', '13:input-messageb'], ['highlight', '13:input-messageb'], ['clear', '13:input-messageb']])
})

test('assistant step is resolved independently from live anchor and highlighting can be disabled', async t => {
  const { jump, calls } = fixture(t, [{ type: 'assistant/message', seq: 23, data: { turn: 1, step: 3 } }], [{ key: '14:assistant-step1:3', kind: 'assistant-step', text: '答案' }])
  await jump.open({ ...hit, role: 'assistant', highlight: false })
  assert.deepEqual(calls, [['open', 'one'], ['load', 23], ['scroll', '14:assistant-step1:3']])
})

test('a replacement navigation or user input abandons an outstanding shared load immediately', async t => {
  const { jump, calls, doc } = fixture(t, [], [], () => new Promise(() => {}))
  const first = jump.open(hit)
  await jump.open({ sessionId: 'two', role: 'title' })
  await first
  const second = jump.open(hit)
  doc.dispatchEvent(new Event('wheel'))
  await second
  assert.deepEqual(calls, [['open', 'one'], ['load', 23], ['open', 'two'], ['open', 'one'], ['load', 23]])
})

test('rejected history load leaves the target session open', async t => {
  const { jump, calls } = fixture(t, [], [], async () => { throw new Error('gone') })
  assert.equal(await jump.open(hit), true)
  assert.deepEqual(calls, [['open', 'one'], ['load', 23]])
})

test('a cross-element keyword is painted by range and the next navigation removes it', async t => {
  const { jump, doc } = fixture(t, [], [{ key: 'fallback', text: hit.snippet }])
  const text = [{ data: '搜索会' }, { data: '话' }]
  const registry = new Map()
  const boundary = []
  let removed = false
  doc.defaultView = { CSS: { highlights: registry }, Highlight: class {} }
  doc.createTreeWalker = () => { let i = 0; return { nextNode: () => text[i++] } }
  doc.createRange = () => ({ setStart: (node, index) => boundary.push([node, index]), setEnd: (node, index) => boundary.push([node, index]) })
  doc.createElement = () => ({ remove: () => { removed = true } })
  doc.head = { appendChild() {} }
  await jump.open(hit)
  assert.deepEqual(boundary, [[text[0], 2], [text[1], 1]])
  assert.equal(registry.size, 1)
  await jump.open({ sessionId: 'two', role: 'title' })
  assert.equal(registry.size, 0)
  assert.equal(removed, true)
})
