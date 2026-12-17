import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SELECTION_FOLLOWUP_API,
  SELECTION_FOLLOWUP_LIMITS,
  SELECTION_FOLLOWUP_MODES,
  clampSelectionText,
  createSelectionFollowupRequest,
} from '../src/client/features/prompts/selection-followup.js'

test('request sends context mode, selection, and only prior follow-up turns', () => {
  assert.equal(SELECTION_FOLLOWUP_API, '/plugins/tweakeroo/selection-followup')
  const request = createSelectionFollowupRequest({
    sessionId: 'session-a',
    selection: ' selected text ',
    question: ' next question ',
    contextMode: 'recent',
    history: [
      { role: 'user', text: 'earlier question' },
      { role: 'assistant', text: 'earlier answer' },
      { role: 'system', text: 'must not leak' },
    ],
  })
  assert.deepEqual(request, {
    sessionId: 'session-a',
    selection: 'selected text',
    question: 'next question',
    contextMode: 'recent',
    history: [
      { role: 'user', text: 'earlier question' },
      { role: 'assistant', text: 'earlier answer' },
    ],
  })
  assert.equal('context' in request, false)
  assert.equal(request.history.some(({ text }) => text === request.question), false)
})

test('selection entry modes are validated and text is bounded', () => {
  assert.deepEqual(SELECTION_FOLLOWUP_MODES, ['selection', 'recent', 'all', 'cache'])
  assert.equal(createSelectionFollowupRequest({ contextMode: 'cache' }).contextMode, 'cache')
  assert.equal(createSelectionFollowupRequest({ contextMode: 'untrusted' }).contextMode, 'selection')
  assert.equal(clampSelectionText('x'.repeat(3000)).length, 2000)
  assert.equal(SELECTION_FOLLOWUP_LIMITS.chars, 24000)
  assert.equal(createSelectionFollowupRequest({ question: '  ' }).question, '')
})

test('history is filtered, bounded by count, and accepts only user and assistant', () => {
  const history = Array.from({ length: 24 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    text: `turn-${index}`,
  }))
  history.push({ role: 'system', text: 'private' })
  const request = createSelectionFollowupRequest({ history })
  assert.equal(request.history.length, 20)
  assert.equal(request.history.at(-1).text, 'turn-23')
  assert.ok(request.history.every(({ role }) => role === 'user' || role === 'assistant'))
})
