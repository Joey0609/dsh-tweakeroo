import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SELECTION_FOLLOWUP_API,
  SELECTION_FOLLOWUP_LIMITS,
  SELECTION_FOLLOWUP_MODES,
  clampSelectionText,
  createSelectionFollowupRequest,
  selectionPanelRect,
} from '../src/client/features/prompts/selection-followup.js'

test('all eight resize handles move only their own edges and respect the original minimum', () => {
  const win = { innerWidth: 1200, innerHeight: 900 }
  const base = { left: 240, top: 120, width: 420, height: 560 }
  assert.deepEqual(selectionPanelRect(win, { left: 240, top: 120 }), base)
  for (const [edge, left, top, width, height] of [
    ['n', 240, 80, 420, 600], ['s', 240, 120, 420, 600],
    ['w', 160, 120, 500, 560], ['e', 240, 120, 500, 560],
    ['nw', 160, 80, 500, 600], ['ne', 240, 80, 500, 600],
    ['sw', 160, 120, 500, 600], ['se', 240, 120, 500, 600],
  ]) {
    const dx = edge.includes('w') ? -80 : 80
    const dy = edge.includes('n') ? -40 : 40
    const grown = selectionPanelRect(win, base, edge, dx, dy)
    assert.deepEqual(grown, { left, top, width, height }, edge)
    assert.deepEqual(selectionPanelRect(win, grown, edge, -10 * dx, -10 * dy), base, edge)
  }
})

test('resizing and moving use the actual panel size and stay inside the viewport', () => {
  const win = { innerWidth: 1200, innerHeight: 900 }
  const base = { left: 240, top: 120, width: 640, height: 700 }
  assert.deepEqual(selectionPanelRect(win, base, 'nw', -2000, -2000), { left: 12, top: 12, width: 868, height: 808 })
  assert.deepEqual(selectionPanelRect(win, base, 'se', 2000, 2000), { left: 240, top: 120, width: 948, height: 768 })
  assert.deepEqual(selectionPanelRect(win, base, '', 2000, 2000), { ...base, left: 548, top: 188 })
  const small = { innerWidth: 375, innerHeight: 460 }
  const fit = { left: 12, top: 12, width: 351, height: 436 }
  assert.deepEqual(selectionPanelRect(small, base), fit)
  assert.deepEqual(selectionPanelRect(small, fit, 'nw', 20, 20), fit)
  assert.deepEqual(selectionPanelRect(small, fit, 'se', -20, -20), fit)
})

test('compact panels grow from the measured content height without jumping to the long-answer limit', () => {
  const win = { innerWidth: 1200, innerHeight: 900 }
  const compact = { left: 200, top: 450, width: 420, height: 296, minHeight: 296 }
  const resized = selectionPanelRect(win, compact, 'n', 0, -40)
  assert.deepEqual(resized, { left: 200, top: 410, width: 420, height: 336 })
  assert.deepEqual(selectionPanelRect(win, { ...resized, minHeight: 296 }, 'n', 0, 80), { left: 200, top: 450, width: 420, height: 296 })
  assert.deepEqual(selectionPanelRect(win, compact, 'w', -20, -300), { left: 180, top: 450, width: 440, height: 296 })
})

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
