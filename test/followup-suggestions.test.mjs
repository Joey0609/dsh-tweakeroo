import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createFollowupRequest,
  followupRequestKey,
  installFollowupSuggestions,
  isLatestClosedTurn,
  mergeSuggestionIntoDraft,
  normalizeFollowupCount,
} from '../src/client/features/prompts/followup-suggestions.js'

test('normalizes suggestion count to one through three', () => {
  assert.equal(normalizeFollowupCount(1), 1)
  assert.equal(normalizeFollowupCount(2.9), 2)
  assert.equal(normalizeFollowupCount(8), 3)
  assert.equal(normalizeFollowupCount(0), 1)
  assert.equal(normalizeFollowupCount('bad'), 3)
})

test('only the upstream newest closed Turn record is eligible', () => {
  const timeline = { turnOrder: [4, 7, 9] }
  assert.equal(isLatestClosedTurn({ turn: 9, status: 'closed' }, timeline), true)
  assert.equal(isLatestClosedTurn({ turn: 7, status: 'closed' }, timeline), false)
  assert.equal(isLatestClosedTurn({ turn: 9, status: 'running' }, timeline), false)
  assert.equal(isLatestClosedTurn({ turn: 9, status: 'closed' }, {}), false)
  assert.equal(isLatestClosedTurn({ turn: '9', status: 'closed' }, timeline), false)
})

test('builds only the host request coordinates and preferences', () => {
  assert.deepEqual(createFollowupRequest({ sessionId: 'session-a', turn: 9, seq: 42, count: 2 }), {
    sessionId: 'session-a', turn: 9, seq: 42, count: 2, refresh: false,
  })
  assert.deepEqual(createFollowupRequest({ sessionId: 'session-a', turn: 9, seq: 42, count: 8, refresh: true }), {
    sessionId: 'session-a', turn: 9, seq: 42, count: 3, refresh: true,
  })
  assert.equal(createFollowupRequest({ sessionId: 's', turn: undefined, seq: 4, count: 1 }), null)
})

test('keys cache by session, turn, and closing sequence', () => {
  assert.equal(followupRequestKey('s', 9, 42), 's|9|42')
  assert.notEqual(followupRequestKey('s', 9, 42), followupRequestKey('s', 9, 43))
  assert.notEqual(followupRequestKey('s', 9, 42), followupRequestKey('other', 9, 42))
})

test('insertion preserves an existing draft without submitting', () => {
  assert.equal(mergeSuggestionIntoDraft('', 'Explain more'), 'Explain more')
  assert.equal(mergeSuggestionIntoDraft('My draft', 'Explain more'), 'My draft\nExplain more')
  assert.equal(mergeSuggestionIntoDraft('My draft\n', 'Explain more'), 'My draft\nExplain more')
  assert.equal(mergeSuggestionIntoDraft('My draft', ''), 'My draft')
})

test('registration follows settings enabled changes and disposes cleanly', () => {
  let value = { followupSuggestions: false, followupCount: 2 }
  const listeners = new Set()
  let registrations = 0
  let unregistrations = 0
  const store = {
    getSnapshot: () => value,
    subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback) },
    update(next) { value = next; for (const callback of [...listeners]) callback() },
  }
  const slots = {
    register() { registrations += 1; return () => { unregistrations += 1 } },
    inject(_slot, callback) { return callback() },
  }
  const ReactStub = { createElement() {} }
  const dispose = installFollowupSuggestions({ slots }, store, () => {}, ReactStub)
  assert.equal(registrations, 0)
  store.update({ followupSuggestions: true, followupCount: 2 })
  assert.equal(registrations, 1)
  store.update({ followupSuggestions: true, followupCount: 3 })
  assert.equal(registrations, 1)
  store.update({ followupSuggestions: false, followupCount: 3 })
  assert.equal(unregistrations, 1)
  dispose()
  assert.equal(listeners.size, 0)
})
