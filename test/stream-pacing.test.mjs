import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceRevealCount, advanceStreamFrame, streamBoundary } from '../src/client/features/stream-pacing.js'
import { createSmoothStreamStore, parseSmoothStreamSettings, TWEAKEROO_SMOOTH_STREAM_KEY } from '../src/client/features/smooth-stream.js'
import { createMemoryStorage } from './helpers.mjs'

test('first enable defaults to fade and growth, but re-enabling preserves saved choices', () => {
  const expected = { enabled: true, logarithmicFade: true, controlScroll: true,
    thinkRunning: 'expanded', thinkSettled: 'collapsed', motionPreference: 'auto' }
  assert.deepEqual(parseSmoothStreamSettings('{"enabled":true}'), expected)
  const { storage } = createMemoryStorage()
  const store = createSmoothStreamStore(storage, null)
  assert.equal(store.getSnapshot().enabled, false)
  store.update({ enabled: true })
  assert.deepEqual(store.getSnapshot(), expected)
  store.update({ controlScroll: false, logarithmicFade: false })
  store.update({ enabled: false })
  store.dispose()
  const restored = createSmoothStreamStore(storage, null)
  restored.update({ enabled: true })
  assert.deepEqual(restored.getSnapshot(), { ...expected, controlScroll: false, logarithmicFade: false })
  restored.dispose()
})

test('old pace choices are ignored without resetting any other preferences', () => {
  const expected = { enabled: true, logarithmicFade: false, controlScroll: true,
    thinkRunning: 'collapsed', thinkSettled: 'expanded', motionPreference: 'force-smooth' }
  for (const preset of ['realtime', 'balanced', 'silky', 'paragraph', 'invalid']) {
    assert.deepEqual(parseSmoothStreamSettings(JSON.stringify({ ...expected, preset })), expected)
  }
  assert.equal('preset' in parseSmoothStreamSettings(null), false)
  const { storage } = createMemoryStorage()
  const key = TWEAKEROO_SMOOTH_STREAM_KEY
  storage.setItem(key, JSON.stringify({ ...expected, preset: 'realtime' }))
  const store = createSmoothStreamStore(storage, null)
  assert.deepEqual(store.getSnapshot(), expected)
  const initial = store.getSnapshot()
  store.update({ preset: 'paragraph' })
  assert.equal(store.getSnapshot(), initial)
  store.update({ controlScroll: false })
  assert.deepEqual(JSON.parse(storage.getItem(key)), { ...expected, controlScroll: false })
  store.dispose()
})

test('fractional time is preserved, background gaps bounded and commits capped on long answers', () => {
  const clock = {}
  assert.equal(advanceRevealCount(0, 2, 8, clock), 0)
  assert.equal(advanceRevealCount(0, 2, 8, clock), 1)
  assert.equal(advanceRevealCount(0, 200, 60000), advanceRevealCount(0, 200, 100))
  const text = '长'.repeat(5000)
  const c = {}
  assert.equal(advanceStreamFrame(c, 0, text, 17), 0)
  assert.ok(advanceStreamFrame(c, 0, text, 17) > 270)
})

test('fixed silky pace does not wait for punctuation or the end of a Markdown block', () => {
  for (const text of ['短回复', '第一句。第二句。', '```js\nconst x =', '| 名称 | 值 |\n| ---']) {
    assert.equal(advanceStreamFrame({}, 0, text, 16), 1)
  }
  const clock = {}
  const shown = advanceRevealCount(0, 10, 16, clock)
  assert.ok(Math.abs(shown + clock.credit - (65 + 10 * 2.4) * 0.016) < 1e-8)
})

test('grapheme boundaries keep modifiers, combining marks, ZWJ and flags together', () => {
  for (const glyph of ['🧑🏽‍💻', '🌤️', 'e\u0301', '🇨🇳', '\r\n']) {
    for (let n = 1; n < glyph.length; n++) assert.equal(streamBoundary('a' + glyph + 'b', 1 + n), 1 + glyph.length)
  }
})
