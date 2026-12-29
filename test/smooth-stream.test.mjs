import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact, createMemoryStorage, loadClientModule } from './helpers.mjs'

// Simulate independent React component hook lifetimes and commit effects.
// Exercise the shipped bundle through its actual assistant-step slot takeover.
function hookFixture() {
  let current
  const depsEqual = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  function next() {
    assert.ok(current, 'hook called outside render')
    return [current, current.cursor++]
  }
  const R = {
    ...createFakeReact(),
    useRef(value) {
      const [c, i] = next()
      return c.hooks[i] ??= { current: value }
    },
    useEffect(fn, deps) {
      const [c, i] = next()
      const prior = c.hooks[i]
      if (depsEqual(prior?.deps, deps)) return
      c.effects.push(() => {
        prior?.cleanup?.()
        c.hooks[i] = { deps, cleanup: fn() }
      })
    },
    useMemo(fn, deps) {
      const [c, i] = next()
      const prior = c.hooks[i]
      if (depsEqual(prior?.deps, deps)) return prior.value
      const value = fn()
      c.hooks[i] = { deps, value }
      return value
    },
    useState(initial) {
      const [c, i] = next()
      const state = c.hooks[i] ??= { value: typeof initial === 'function' ? initial() : initial }
      return [state.value, value => { state.value = typeof value === 'function' ? value(state.value) : value }]
    },
  }
  function render(c, component, props) {
    c.cursor = 0
    c.effects = []
    current = c
    let result
    try { result = component(props) } finally { current = undefined }
    for (const commit of c.effects) commit()
    return result
  }
  function dispose(c) {
    for (const h of c.hooks) h?.cleanup?.()
    c.hooks = []
  }
  return { R, render, dispose, component: () => ({ hooks: [] }) }
}

function fixture(t, prefs = {}) {
  const hooks = hookFixture()
  const { createSmoothStreamStore, installSmoothStreamEngine } = loadClientModule(hooks.R)
  const { storage } = createMemoryStorage()
  const store = createSmoothStreamStore(storage, {})
  store.update({ enabled: true, logarithmicFade: false, motionPreference: 'force-reduced', ...prefs })
  const original = () => null
  const entry = { options: { key: 'assistant-step' }, component: original }
  const off = installSmoothStreamEngine({ slots: { inject(_name, cb) { return cb() }, entries() { return [entry] } } }, store)
  const wrapper = hooks.component()
  const rows = new Map()
  let renderRow
  const calls = []
  const useDisclosure = () => {
    const [open, setOpen] = hooks.R.useState(false)
    const setter = hooks.R.useMemo(() => value => { calls.push([renderRow, value]); setOpen(value) }, [setOpen])
    return { expanded: open, setExpanded: setter, toggle: () => setOpen(value => !value) }
  }
  function render(status, blocks = [], key = 'step:1', session = 'session:1', groupPart) {
    const props = { node: { key, data: { status, blocks } }, sessionId: session, groupPart, useDisclosure }
    let element = hooks.render(wrapper, entry.component, props)
    while (element.type === 'div') element = element.children[0]
    assert.equal(element.type, original)
    return element.props
  }
  function row(props, key) {
    if (!rows.has(key)) rows.set(key, hooks.component())
    renderRow = key
    return hooks.render(rows.get(key), props.useDisclosure)
  }
  t.after(() => {
    for (const c of rows.values()) hooks.dispose(c)
    hooks.dispose(wrapper)
    off()
    store.dispose()
  })
  return { render, row, calls, store, unmount: () => hooks.dispose(wrapper) }
}

test('native running status applies policy on first late reasoning row, each later row and settlement', t => {
  const f = fixture(t)
  f.render('running') // No reasoning block at stream start.
  let p = f.render('running', [{ kind: 'reasoning', text: 'first' }])
  f.row(p, 'first')
  assert.equal(f.row(p, 'first').expanded, true)
  assert.deepEqual(f.calls, [['first', true]])

  // Respect the reader's manual collapse for the rest of this phase.
  f.row(p, 'first').toggle()
  p = f.render('running', [{ kind: 'reasoning', text: 'first longer' }, { kind: 'reasoning', text: 'second' }])
  assert.equal(f.row(p, 'first').expanded, false)
  f.row(p, 'second')
  assert.equal(f.row(p, 'second').expanded, true)
  assert.deepEqual(f.calls, [['first', true], ['second', true]])

  p = f.render('settled', p.node.data.blocks)
  f.row(p, 'first')
  f.row(p, 'second')
  assert.equal(f.row(p, 'second').expanded, false)
  assert.deepEqual(f.calls, [['first', true], ['second', true], ['second', false]])

  // Manual disclosure of a completed message is not overridden.
  f.row(p, 'second').toggle()
  assert.equal(f.row(p, 'second').expanded, true)
  assert.equal(f.calls.length, 3)
})

test('legacy streaming alias, reversed preferences and interrupted terminal state', t => {
  const f = fixture(t, { thinkRunning: 'collapsed', thinkSettled: 'expanded' })
  let p = f.render('streaming', [{ kind: 'reasoning', text: 'first' }])
  assert.equal(f.row(p, 'first').expanded, false)
  assert.deepEqual(f.calls, [])
  p = f.render('interrupted', p.node.data.blocks)
  f.row(p, 'first')
  assert.equal(f.row(p, 'first').expanded, true)
  assert.deepEqual(f.calls, [['first', true]])
})

for (const kind of ['text', 'tool-call', 'image']) {
  test(`first ${kind} finishes thinking before the assistant step ends; manual reopen wins`, t => {
    const f = fixture(t)
    const thought = { kind: 'reasoning', text: '考虑选项' }
    const render = (status, blocks) => f.render(status, blocks, 'step', 'session', 'reasoning')
    let p = render('running', [thought])
    f.row(p, 'A')
    assert.equal(f.row(p, 'A').expanded, true)
    const blocks = [thought, { kind, text: '' }]
    p = render('running', blocks)
    f.row(p, 'A')
    assert.equal(f.row(p, 'A').expanded, false)
    f.row(p, 'A').toggle()
    for (const status of ['running', 'settled']) {
      p = render(status, [...blocks, { kind: 'text', text: '正文' }])
      assert.equal(f.row(p, 'A').expanded, true)
    }
    assert.deepEqual(f.calls, [['A', true], ['A', false]])
  })
}

test('only the newest nonblank tail is active, even across consecutive reasoning blocks', t => {
  const f = fixture(t)
  const first = { kind: 'reasoning', text: '第一段' }
  const second = { kind: 'reasoning', text: '第二段' }
  const blank = { kind: 'reasoning', text: ' \n' }
  let p = f.render('running', [first])
  f.row(p, 'A')
  p = f.render('running', [first, blank, second])
  f.row(p, 'A')
  f.row(p, 'B')
  assert.equal(f.row(p, 'A').expanded, false)
  assert.equal(f.row(p, 'B').expanded, true)
  f.row(p, 'A').toggle()
  p = f.render('running', [first, blank, second, { kind: 'text', text: '答' }])
  f.row(p, 'A')
  f.row(p, 'B')
  assert.equal(f.row(p, 'A').expanded, true)
  assert.equal(f.row(p, 'B').expanded, false)
  assert.deepEqual(f.calls, [['A', true], ['A', false], ['B', true], ['B', false]])
})

test('coalesced reasoning and answer apply only after-thinking preference, without opening first', t => {
  const f = fixture(t)
  const p = f.render('running', [{ kind: 'reasoning', text: '已完成' }, { kind: 'text', text: '正文' }])
  assert.equal(f.row(p, 'first').expanded, false)
  assert.deepEqual(f.calls, [])
})

test('settled history and reused step/session remain untouched, including when settled preference is expanded', t => {
  const f = fixture(t, { thinkSettled: 'expanded' })
  let p = f.render('settled', [{ kind: 'reasoning', text: 'history' }])
  assert.equal(f.row(p, 'history').expanded, false)
  f.render('running', [], 'step:2')
  p = f.render('settled', p.node.data.blocks, 'step:2', 'session:other')
  assert.equal(f.row(p, 'other').expanded, false)
  assert.deepEqual(f.calls, [])
})

test('a reasoning row first mounted at settlement still uses the settled preference once', t => {
  const f = fixture(t, { thinkSettled: 'expanded' })
  f.render('running', [])
  const p = f.render('settled', [{ kind: 'reasoning', text: 'late' }])
  f.row(p, 'late')
  assert.equal(f.row(p, 'late').expanded, true)
  assert.deepEqual(f.calls, [['late', true]])
})

test('running status enables typewriter reveal; settled restores complete text', t => {
  const f = fixture(t, { motionPreference: 'force-smooth' })
  const oldRAF = globalThis.requestAnimationFrame, oldCancel = globalThis.cancelAnimationFrame
  let scheduled = 0
  globalThis.requestAnimationFrame = () => ++scheduled
  globalThis.cancelAnimationFrame = () => {}
  t.after(() => {
    if (oldRAF === undefined) delete globalThis.requestAnimationFrame
    else globalThis.requestAnimationFrame = oldRAF
    if (oldCancel === undefined) delete globalThis.cancelAnimationFrame
    else globalThis.cancelAnimationFrame = oldCancel
  })
  f.render('running', [{ kind: 'text', text: 'a' }])
  const next = [{ kind: 'text', text: 'abcdef' }]
  const p = f.render('running', next)
  assert.equal(p.node.data.blocks[0].text, 'a')
  assert.equal(next[0].text, 'abcdef', 'do not mutate host blocks')
  assert.ok(scheduled > 0)
  assert.equal(f.render('settled', next).node.data.blocks[0].text, 'abcdef')
})

function playback(t, hz, prefs) {
  let time = 1000, id = 0
  const queue = new Map()
  const globals = {
    performance: { now: () => time },
    requestAnimationFrame(fn) { queue.set(++id, fn); return id },
    cancelAnimationFrame(key) { queue.delete(key) },
  }
  for (const [name, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior)
      else delete globalThis[name]
    })
  }
  const f = fixture(t, { motionPreference: 'force-smooth', ...prefs })
  const show = (text, status = 'running', groupPart, key, kind = 'text') => {
    const blocks = Object.freeze([Object.freeze({ kind, text })])
    return f.render(status, blocks, key, undefined, groupPart).node.data.blocks[0].text
  }
  function frame() {
    time += 1000 / hz
    for (const [key, fn] of [...queue]) if (queue.delete(key)) fn(time)
  }
  return { ...f, queue, frame, show }
}

for (const hz of [60, 120, 144, 240]) {
  test(`shipped wrapper consumes a 600-character burst in the same time at ${hz} Hz`, t => {
    const f = playback(t, hz, { preset: 'realtime' })
    f.show('a')
    const full = 'a'.repeat(601)
    assert.equal(f.show(full), 'a')
    let ticks = 0, shown = 1
    while (f.queue.size && ticks < 2 * hz) {
      assert.equal(f.queue.size, 1)
      f.frame()
      const next = f.show(full).length
      assert.ok(next >= shown)
      shown = next
      ticks++
    }
    assert.equal(shown, full.length)
    assert.equal(f.queue.size, 0)
    assert.ok(Math.abs(ticks / hz - 1.35) < .04, `elapsed ${ticks / hz}s`)
  })
}

test('rewrites, patches, new steps, interrupts and unmount never leak pending frames', t => {
  const f = playback(t, 120)
  const long = '内容'.repeat(500)
  assert.equal(f.show(long), '内')
  assert.equal(f.show(long.slice(0, 8)), long.slice(0, 8))
  assert.equal(f.queue.size, 0)
  f.show(long)
  assert.equal(f.show('已修订'), '已修订')
  assert.equal(f.queue.size, 0)
  assert.equal(f.show(long, 'running', undefined, 'step:2'), '内')
  assert.equal(f.queue.size, 1)
  assert.equal(f.show(long, 'interrupted', undefined, 'step:2'), long)
  assert.equal(f.queue.size, 0)
  assert.equal(f.show('🧑🏽‍💻写代码'), '🧑🏽‍💻')
  f.unmount()
  assert.equal(f.queue.size, 0)
})

test('grouped steps animate only their own tail; motion off flushes a running queue', t => {
  const f = playback(t, 60)
  const long = 'abcdefghij'
  assert.equal(f.show(long, 'running', 'reasoning'), long)
  assert.equal(f.show(long, 'running', 'response', undefined, 'reasoning'), long)
  assert.equal(f.queue.size, 0)
  assert.equal(f.show(long, 'running', 'reasoning', undefined, 'reasoning'), 'a')
  assert.equal(f.queue.size, 1)
  f.store.update({ motionPreference: 'force-reduced' })
  assert.equal(f.show(long, 'running', 'reasoning', undefined, 'reasoning'), long)
  assert.equal(f.queue.size, 0)
})

test('old paragraph preference cannot delay the first complete emoji or break a split surrogate', t => {
  const f = playback(t, 120, { preset: 'paragraph' })
  assert.equal(f.show('\ud83d'), '')
  assert.equal(f.queue.size, 0)
  assert.equal(f.show('😀aa'), '😀')
  let visible = ''
  for (let i = 2; i < 16; i++) {
    visible = f.show('😀' + 'a'.repeat(i))
    f.frame()
  }
  assert.ok(visible.startsWith('😀'))
  assert.equal(f.show('😀' + 'a'.repeat(16), 'settled'), '😀' + 'a'.repeat(16))
  assert.equal(f.queue.size, 0)
})
