import test from 'node:test'
import assert from 'node:assert/strict'
import { expandComposerCard, installComposerTools, mountComposerControl } from '../src/client/features/composer/composer-tools.js'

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

function nativeCardFixture(expanded = true) {
  const attrs = new Map([['data-composer-session', 'one']])
  if (expanded) attrs.set('data-composer-expanded', '')
  let frame, observer, captured
  const style = new Map()
  const children = []
  const win = {
    innerHeight: 800, visualViewport: { height: 800, offsetTop: 0 },
    requestAnimationFrame(fn) { frame = fn; return 1 },
    cancelAnimationFrame() { frame = null },
    MutationObserver: class {
      constructor(cb) { this.cb = cb }
      observe(target, options) {
        if (target === draft) { assert.deepEqual(options, { childList: true }); draft.observer = this }
        else { assert.equal(target, card); assert.equal(options.attributeOldValue, true); observer = this }
        this.active = true
      }
      disconnect() { this.active = false }
    },
  }
  const doc = {
    defaultView: win,
    createElement(tag) {
      assert.equal(tag, 'div', 'native path must not create a second expand button')
      return { setAttribute() {}, setPointerCapture(id) { captured = id },
        hasPointerCapture(id) { return captured === id }, releasePointerCapture() { captured = undefined },
        remove() { children.splice(children.indexOf(this), 1) } }
    },
  }
  const card = {
    ownerDocument: doc, querySelector: () => scroll,
    getAttribute: key => attrs.get(key) ?? null, hasAttribute: key => attrs.has(key),
    setAttribute: (k,v) => attrs.set(k,v), removeAttribute: key => attrs.delete(key),
    appendChild: child => children.push(child),
    getBoundingClientRect: () => ({ height: 480, bottom: 760 }),
  }
  const draft = {
    parentElement: card, getBoundingClientRect: () => ({ height: 420 }),
    style: { getPropertyValue: k => style.get(k)?.value ?? '',
      getPropertyPriority: k => style.get(k)?.priority ?? '',
      setProperty: (k, value, priority = '') => style.set(k, { value, priority }),
      removeProperty: key => style.delete(key),
    },
  }
  const scroll = { parentElement: draft, offsetTop: 70, getBoundingClientRect: () => ({ height: 350 }) }
  return { card, draft, scroll, attrs, style, children, win,
    flush() { const fn = frame; frame = null; fn?.() },
    notify(records) { if (observer?.active) observer.cb(records) },
    captured: () => captured, observed: () => observer?.active }
}

const prop = '--composer-expanded-height'
const down = { button: 0, isPrimary: true, pointerId: 7, clientY: 200, preventDefault() {}, stopPropagation() {} }

test('native expansion gets only a grip; drag changes shared wrapper height without a second state', () => {
  const f = nativeCardFixture()
  const control = mountComposerControl(f.card, true, () => assert.fail('legacy toggle'))
  assert.equal(f.children.length, 1)
  const grip = f.children[0]
  assert.equal(grip.className, 'tk-composer-grip')
  assert.ok(f.attrs.has('data-tk-native-resize'))
  assert.ok(!f.attrs.has('data-tk-expanded'))
  grip.onpointerdown(down)
  grip.onpointerup(down)
  assert.ok(!f.style.has(prop), 'a click alone does not resize')
  grip.onpointerdown(down)
  assert.equal(f.captured(), 7)
  grip.onpointermove({ ...down, clientY: 100 })
  f.flush()
  assert.match(f.style.get(prop).value, /^min\(520px,/)
  assert.ok(f.attrs.has('data-composer-expanded'))
  assert.ok(f.attrs.has('data-tk-native-resizing'))
  grip.onpointerup({ ...down, clientY: 140 })
  assert.match(f.style.get(prop).value, /^min\(480px,/)
  assert.equal(f.captured(), undefined)
  assert.ok(!f.attrs.has('data-tk-native-resizing'))
  grip.onpointerdown(down)
  grip.onpointermove({ ...down, clientY: 700 })
  f.flush()
  assert.match(f.style.get(prop).value, /^min\(106px,/)
  // Native collapse or submit/session switch removes only our override and cancels.
  f.attrs.delete('data-composer-expanded')
  f.notify([{ attributeName: 'data-composer-expanded', oldValue: '' }])
  assert.ok(!f.style.has(prop))
  assert.equal(f.captured(), undefined)
  assert.equal(f.observed(), true)
  grip.onpointerdown(down)
  assert.equal(f.captured(), undefined)
  control.remove()
  assert.equal(f.children.length, 0)
  assert.equal(f.observed(), false)
  assert.ok(!f.attrs.has('data-tk-native-resize'))
})

test('native height follows attachment insertion, resize and removal after a minimum drag', () => {
  const f = nativeCardFixture()
  let resize
  f.win.ResizeObserver = class {
    constructor(cb) { this.cb = cb; resize = this }
    observe(target) { this.target = target }
    disconnect() { this.target = null }
  }
  f.scroll.offsetTop = 0
  f.scroll.getBoundingClientRect = () => ({ height: 420 })
  const control = mountComposerControl(f.card, true, () => assert.fail())
  const grip = f.children[0]
  grip.onpointerdown(down)
  grip.onpointerup({ ...down, clientY: 700 })
  const initial = f.style.get(prop).value
  assert.match(initial, /^min\(36px,/)
  const rail = {}
  f.scroll.previousElementSibling = rail
  f.scroll.offsetTop = 72
  f.draft.observer.cb([])
  assert.equal(resize.target, rail)
  assert.match(f.style.get(prop).value, /^min\(108px, max\(108px,/)
  f.scroll.offsetTop = 84
  resize.cb([])
  assert.match(f.style.get(prop).value, /^min\(120px, max\(120px,/)
  f.scroll.previousElementSibling = null
  f.scroll.offsetTop = 0
  f.draft.observer.cb([])
  assert.equal(f.style.get(prop).value, initial)
  assert.equal(resize.target, null)
  control.remove()
  assert.equal(f.draft.observer.active, false)
  assert.ok(!f.style.has(prop))
})

test('session switch restores prior inline height; native markup fallback and unknown layout are safe', () => {
  const f = nativeCardFixture()
  f.draft.style.setProperty(prop, '450px', 'important')
  const control = mountComposerControl(f.card, false, () => assert.fail('legacy toggle'))
  const grip = f.children[0]
  grip.onpointerdown(down)
  grip.onpointermove({ ...down, clientY: 120 })
  f.flush()
  assert.match(f.style.get(prop).value, /^min\(500px,/)
  f.attrs.set('data-composer-session', 'two')
  f.notify([{ attributeName: 'data-composer-session', oldValue: 'one' }])
  assert.deepEqual(f.style.get(prop), { value: '450px', priority: 'important' })
  assert.equal(f.captured(), undefined)
  control.remove()
  assert.equal(f.attrs.get('data-composer-session'), 'two')
  const locked = nativeCardFixture(false)
  const lockedControl = mountComposerControl(locked.card, true, () => assert.fail('legacy toggle'))
  locked.children[0].onpointerdown(down)
  assert.equal(locked.captured(), undefined)
  lockedControl.remove()
  const unknown = nativeCardFixture()
  unknown.scroll.parentElement = unknown.card
  mountComposerControl(unknown.card, true, () => assert.fail('legacy toggle')).remove()
  assert.equal(unknown.children.length, 0)
})
