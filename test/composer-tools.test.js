import test from 'node:test'
import assert from 'node:assert/strict'
import { expandComposerCard, installComposerTools } from '../src/client/features/composer/composer-tools.js'

test('composer expansion registers once and cleans up on disable and disposal', () => {
  let sync, active = 0, prefs = {}
  const store = {
    subscribe(fn) { sync = fn; return () => { sync = null } },
    getSnapshot: () => prefs,
  }
  const slots = {
    inject(name, register) { assert.equal(name, 'conversation.input.right'); return register() },
    register(spec, render) {
      assert.equal(spec.id, 'tweakeroo-composer-tools')
      assert.equal(typeof render, 'function')
      active++
      return () => { active-- }
    },
  }
  const dispose = installComposerTools({ slots }, store)
  assert.equal(active, 0)
  prefs.composerFullscreen = true; sync(); assert.equal(active, 1)
  sync(); assert.equal(active, 1)
  prefs = {}; sync(); assert.equal(active, 0)
  prefs.composerFullscreen = true; sync(); dispose()
  assert.equal(active, 0)
  assert.equal(sync, null)
})

test('expansion keeps the native editor, respects IME and popups, removes listeners and marker', () => {
  const listeners = new Map()
  const attrs = new Set()
  let closes = 0, focused = false, menu = false
  const editor = { focus() { focused = true } }
  const boundary = new Set()
  const card = {
    parentElement: { setAttribute: key => boundary.add(key), removeAttribute: key => boundary.delete(key) },
    ownerDocument: {
      defaultView: { getComputedStyle: () => ({ transform: 'matrix(1,0,0,1,0,0)', contain: 'paint' }) },
      addEventListener(k, fn, capture) { assert.ok(capture); listeners.set(k, fn) },
      removeEventListener(k, fn, capture) { assert.ok(capture); assert.equal(listeners.get(k), fn); listeners.delete(k) },
    },
    querySelector: selector => selector.includes('contenteditable') ? editor : menu,
    contains: target => target === editor,
    getBoundingClientRect: () => ({ left: 12, top: 12, right: 500, bottom: 500 }),
    setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name),
  }
  const cleanup = expandComposerCard(card, () => { closes++ })
  assert.ok(focused && attrs.has('data-tk-expanded'))
  assert.equal(boundary.size, 0)
  const e = { target: editor, key: 'Escape', preventDefault() {}, stopPropagation() {} }
  listeners.get('keydown')({ ...e, isComposing: true })
  listeners.get('keydown')({ ...e, key: 'Enter' })
  menu = true; listeners.get('keydown')(e); menu = false
  assert.equal(listeners.has('click'), false, 'other panels stay interactive')
  assert.equal(closes, 0)
  listeners.get('keydown')(e)
  assert.equal(closes, 1)
  cleanup()
  assert.equal(attrs.size, 0)
  assert.equal(boundary.size, 0)
  assert.equal(listeners.size, 0)
})

test('composer remeasures the native draft per drag and collapses at equality before pointerup', () => {
  let nativeHeight = 100
  let captured, frame, closes = 0, reads = 0
  const props = new Map()
  const grip = {
    setPointerCapture(id) { captured = id }, hasPointerCapture(id) { return captured === id },
    releasePointerCapture() { captured = undefined },
  }
  const card = {
    ownerDocument: { addEventListener() {}, removeEventListener() {}, defaultView: {
      innerHeight: 800, requestAnimationFrame(fn) { assert.equal(frame, undefined); frame = fn; return 1 },
      cancelAnimationFrame() { frame = undefined },
    } },
    querySelector: s => s.includes('grip') ? grip : null,
    getBoundingClientRect() { reads++; return { height:props.has('data-tk-expanded') ? 560 : nativeHeight, bottom:760 } },
    style: { setProperty: (k,v) => props.set(k,v), removeProperty: k => props.delete(k) },
    setAttribute: k => props.set(k,true), removeAttribute: k => props.delete(k),
  }
  const cleanup = expandComposerCard(card, () => closes++)
  const start = { pointerId:4, button:0, isPrimary:true, clientY:200, preventDefault() {}, stopPropagation() {} }
  grip.onpointerdown(start)
  grip.onpointermove({ pointerId:5, clientY:700 })
  assert.equal(captured,4)
  grip.onpointermove({ ...start, clientY:90 })
  grip.onpointermove({ ...start, clientY:0 })
  frame(); frame = undefined
  assert.equal(props.get('--tk-editor-height'),'720px')
  grip.onpointerup({ ...start, clientY:640 })
  assert.equal(props.get('--tk-editor-height'),'120px')
  assert.equal(closes,0)
  assert.equal(reads,2)
  nativeHeight = 400
  grip.onpointerdown(start)
  grip.onpointermove({ ...start, clientY:359 })
  assert.equal(closes,0)
  grip.onpointermove({ ...start, clientY:360 })
  assert.equal(reads,4)
  assert.equal(closes,1)
  assert.equal(captured,undefined)
  assert.equal(frame,undefined)
  cleanup()
  assert.equal(props.size,0)
  assert.equal(grip.onpointermove,null)
})
