import test from 'node:test'
import assert from 'node:assert/strict'
import { createStreamGrowth } from '../src/client/features/smooth-stream.js'

// Numeric sizes and asynchronous completions only. No scrollport is supplied:
// the plugin can limit layout but must never take over a reader's position.
function track(initial, options = {}) {
  const state = { painted: initial, limit: Infinity, released: 0, runs: [] }
  const growth = createStreamGrowth(initial, {
    now: () => 0,
    visible: () => state.painted,
    limit(value) { state.limit = value },
    glide(from, to, finish, duration) {
      const run = { from, to, finish, duration, cancelled: false }
      state.runs.push(run)
      return () => { run.cancelled = true }
    },
    release() { state.limit = Infinity; state.released++ },
    ...options,
  })
  return Object.assign(state, growth)
}

test('the previous ceiling protects every commit, even if the host measures before resize delivery', () => {
  const s = track(920)
  const beforeObserver = content => Math.min(content, s.limit)
  assert.equal(beforeObserver(1000), 920)
  s.commit(1000)
  assert.equal(s.runs[0].from, 920)
  s.commit(1000) // Duplicate observation must not reset the transition.
  assert.equal(s.runs.length, 1)
  s.runs[0].finish()
  assert.equal(beforeObserver(1250), 1000)
  s.commit(1250)
  assert.equal(s.runs[1].from, 1000)
  assert.equal(s.released, 0)
})

test('a burst retargets from the painted size and guards the final flush against stale notifications', () => {
  const s = track(120, { measure: () => 450 })
  s.commit(200)
  s.painted = 151.25
  s.commit(450, false)
  const [old, last] = s.runs
  assert.ok(old.cancelled)
  assert.equal(last.from, 151.25)
  assert.equal(last.to, 450)
  old.finish()
  s.commit(200)
  s.commit(550) // Neither queued size matches the current layout.
  assert.equal(s.limit, 450)
  assert.equal(s.runs.length, 2)
  assert.equal(s.released, 0)
  last.finish()
  assert.equal(s.limit, Infinity)
  s.commit(880, true)
  s.dispose()
  assert.equal(s.released, 1)
  assert.equal(s.runs.length, 2)
})

test('a late resize or another image during the final glide follows the actual height', () => {
  for (const active of [undefined, false]) {
    const s = track(100)
    s.commit(225, false)
    s.painted = 165
    s.commit(425, active)
    const [old, last] = s.runs
    assert.equal(s.limit, 425)
    assert.ok(old.cancelled)
    assert.equal(last.from, 165)
    assert.equal(last.to, 425)
    old.finish()
    assert.equal(s.released, 0)
    last.finish()
    assert.equal(s.released, 1)
  }
})

test('a final reflow can precede its notification, but cannot extend the closing deadline', () => {
  let time = 0, natural = 225
  const s = track(100, { measure: () => natural, now: () => time })
  s.commit(225, false)
  time = 145
  natural = 425
  s.runs[0].finish() // Resize delivery is still pending.
  assert.equal(s.released, 0)
  assert.equal(s.runs[1].from, 225)
  assert.equal(s.runs[1].to, 425)
  time = 240
  s.painted = 400
  natural = 500
  s.commit(425)
  assert.equal(s.runs[2].to, 500)
  assert.equal(s.runs[2].duration, 50)
  time = 290
  natural = 525
  s.runs[2].finish()
  assert.equal(s.released, 1)
  assert.equal(s.runs.length, 3)
})

test('a synchronous live shrink can rebound before the observer samples it', () => {
  const s = track(240)
  s.commit(240)
  s.commit(192, true)
  const shown = natural => Math.min(natural, s.limit)
  assert.equal(shown(192), 192)
  // Back at the previously observed size: there will be no resize callback.
  assert.equal(shown(240), 240)
  assert.equal(s.runs.length, 0)
  s.commit(192, true)
  s.commit(192) // A persistent shrink does get reported.
  assert.equal(s.limit, 192)
  s.commit(240)
  assert.equal(s.runs[0].from, 192)
})

test('resuming a transient tool flush restores the last observed ceiling, not the last target', () => {
  const s = track(100)
  s.commit(240)
  s.painted = 120
  s.commit(192, false)
  const closing = s.runs[1]
  s.commit(192, true)
  // The body rebounds to 240 before the next observer delivery.
  closing.finish()
  assert.equal(s.released, 0)
  assert.equal(s.limit, 240)
  assert.equal(s.runs.at(-1).to, 240)
  s.runs.at(-1).finish()
  s.commit(192) // A confirmed shrink must still take effect after resuming.
  assert.equal(s.limit, 192)
})

test('an unchanged final height keeps an unfinished glide but releases an idle row immediately', () => {
  const s = track(0), idle = track(32)
  s.commit(96)
  s.commit(96, false)
  idle.commit(32, false)
  assert.equal(idle.released, 1)
  assert.equal(s.released, 0)
  assert.equal(s.runs.length, 1)
  assert.equal(s.runs[0].cancelled, false)
  s.runs[0].finish()
  assert.equal(s.released, 1)
})

test('a tool handoff can return to live text before the previous batch finishes', () => {
  const s = track(40)
  s.commit(80, false)
  s.commit(80, true)
  s.runs[0].finish()
  assert.equal(s.released, 0)
  s.commit(160)
  assert.equal(s.runs[1].from, 80)
  s.dispose()
  assert.ok(s.runs[1].cancelled)
  s.runs[1].finish()
  assert.equal(s.released, 1)
})

test('reasoning shrink is natural and never drives the separate answer height', () => {
  const thought = track(220), answer = track(24)
  thought.commit(500)
  thought.painted = 232
  answer.commit(100)
  for (const h of [232, 201, 148, 90, 32]) {
    thought.commit(h)
    assert.equal(thought.limit, h)
  }
  assert.equal(thought.runs.length, 1)
  assert.ok(thought.runs[0].cancelled)
  thought.commit(32, false)
  assert.equal(thought.released, 1)
  assert.equal(answer.limit, 100)
  assert.equal(answer.released, 0)
  assert.equal(answer.runs[0].cancelled, false)
})

test('disabling motion or replacing a step drops a pending flush and ignores late callbacks', () => {
  const s = track(40)
  s.commit(120, false)
  s.dispose()
  assert.equal(s.limit, Infinity)
  assert.ok(s.runs[0].cancelled)
  s.runs[0].finish()
  s.commit(100, true)
  assert.equal(s.released, 1)
  assert.equal(s.runs.length, 1)
})

test('animation failure still exposes the terminal content without retaining a limit', () => {
  const limits = []
  const s = createStreamGrowth(24, {
    visible: () => 24, limit: h => limits.push(h), glide: () => null, release: () => limits.push(null),
  })
  s.commit(240, false)
  assert.deepEqual(limits, [24, 240, null])
})
