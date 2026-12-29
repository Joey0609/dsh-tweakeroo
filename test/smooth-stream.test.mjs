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
  function render(status, blocks = [], key = 'step:1', session = 'session:1') {
    const props = { node: { key, data: { status, blocks } }, sessionId: session, useDisclosure }
    return hooks.render(wrapper, entry.component, props).children[0].props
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
  return { render, row, calls, store }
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
