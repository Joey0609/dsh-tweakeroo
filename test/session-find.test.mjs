import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionFindMatches, sessionFindShortcut } from '../src/client/features/workspace/session-find.js'

const positions = (chunks, query) => {
  const parts = chunks.map(data => ({ data }))
  return sessionFindMatches(parts, query).map(({ start, from, end, to }) => [parts.indexOf(start), from, parts.indexOf(end), to])
}

test('find handles inline formatting, repeated text and exact node boundaries', () => {
  assert.deepEqual(positions(['aB', 'cabc', 'abc'], 'ABC'), [[0, 0, 1, 1], [1, 1, 1, 4], [2, 0, 2, 3]])
  assert.deepEqual(positions(['🙂匹', '配', '中🙂匹配'], '🙂匹配'), [[0, 0, 1, 1], [2, 1, 2, 5]])
  assert.deepEqual(positions(['a.b aab A.B'], 'a.b'), [[0, 0, 0, 3], [0, 8, 0, 11]])
  assert.deepEqual(positions(['[x] (x)'], '[x]'), [[0, 0, 0, 3]])
  assert.deepEqual(positions(['ab'], ''), [])
  assert.deepEqual(positions([], 'x'), [])
})

test('plain find shortcut leaves fork, IME, global search and handled events alone', () => {
  const key = { key: 'f', ctrlKey: true }
  assert.equal(sessionFindShortcut(key), true)
  assert.equal(sessionFindShortcut({ code: 'KeyF', metaKey: true }), true)
  for (const patch of [{ ctrlKey: false }, { altKey: true }, { shiftKey: true }, { isComposing: true }, { defaultPrevented: true }, { key: 'g' }]) {
    assert.equal(sessionFindShortcut({ ...key, ...patch }), false)
  }
})
