import test from 'node:test'
import assert from 'node:assert/strict'
import {
  installMessageTime, messageTimeLookup, messageTimeStamp, messageTimeReplace,
} from '../src/client/features/message-time.js'

test('clock transitions both ways and cancels on retoggle, reduced motion and disposal', () => {
  let reduced = false, cancels = 0, animation
  const clips = []
  const label = {style:{},dataset:{},setAttribute(){},remove(){},
    ownerDocument:{defaultView:{matchMedia:()=>({matches:reduced})}},
    getBoundingClientRect(){assert.fail('toggle must not force layout')},
    animate(frames){ assert.ok(frames.every(f=>!('width' in f))); clips.push(frames.map(f=>f.clipPath)); return animation = {cancel(){cancels++}} },
  }
  const dispose = messageTimeReplace({style:{}, textContent:'22:06', before(){}, ownerDocument:{createElement:()=>label}}, '2026-12-25 22:06:18', '', 'time')
  const click = () => label.onclick({stopPropagation(){}})
  click(); click()
  assert.equal(label.textContent, '2026-12-25 22:06:18')
  assert.equal(label.style.flex, 'none')
  assert.equal(label.style.textOverflow, 'clip')
  animation.onfinish()
  assert.equal(label.textContent, '22:06')
  reduced = true; click()
  assert.equal(clips.length, 2)
  assert.notEqual(clips[0][0], clips[0][1])
  assert.deepEqual(clips[0], clips[1].reverse())
  assert.equal(cancels, 2)
  assert.equal(label.textContent, '2026-12-25 22:06:18')
  reduced = false; click(); dispose()
  assert.equal(cancels, 3)
})

test('message times use Chat order and read current keyed nodes', () => {
  const ms = new Date(2026, 11, 25, 22, 6, 3, 453).getTime()
  const entries = new Map([
    ['u', { key: 'u', kind: 'user', data: { messageId: 'a', time: ms } }],
    ['a', { key: 'a', kind: 'assistant-step', data: { finalNode: { messageId: 'b' }, time: ms + 5000 } }],
    ['t', { key: 't', kind: 'turn-tail', data: { closing: { time: ms + 5000, finalNode: { messageId: 'b' } } } }],
  ])
  const snapshot = { order: ['u', 'a', 't'], nodes: { get: key => entries.get(key) } }
  assert.equal(messageTimeStamp(messageTimeLookup(snapshot, 'a')), '2026-12-25 22:06:03')
  assert.equal(messageTimeStamp(messageTimeLookup(snapshot, 'b')), '2026-12-25 22:06:08')
  assert.equal(messageTimeStamp(messageTimeLookup(snapshot, 'c')), '')
  assert.equal(messageTimeLookup({ order: [], nodes: { get: () => undefined } }, 'b'), undefined)
  for (const bad of [-1, NaN, Infinity, 9e15, '1', null]) assert.equal(messageTimeStamp(bad), '')
})

function setup() {
  const components = new Map()
  const listeners = new Set()
  let settings = {}
  const slots = {
    inject: (_, fn) => fn(),
    register({ name }, Component) {
      components.set(name, Component)
      return () => components.delete(name)
    },
  }
  const dispose = installMessageTime({ slots, locale: { getSnapshot: () => ({ active: 'en' }) } }, {
    getSnapshot: () => settings,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  })
  return { components, dispose, listeners, set(next) { settings = next; for (const fn of listeners) fn() } }
}

test('settings toggle the two clock slots only and clean up', () => {
  const { components, dispose, listeners, set } = setup()
  assert.equal(components.size, 0)
  set({ messageTimestamp: true })
  assert.deepEqual([...components.keys()], ['conversation.chat.user-actions', 'conversation.chat.assistant-actions'])
  dispose()
  assert.equal(components.size, 0)
  assert.equal(listeners.size, 0)
})

test('the ID index is shared by order while timestamps can arrive later', () => {
  const order = ['user']
  let scans = 0
  let current = { key: 'user', kind: 'user', data: { messageId: 'a' } }
  const snapshot = { order, nodes: { get(key) { scans++; return key === 'user' ? current : undefined } } }
  assert.equal(messageTimeLookup(snapshot, 'a'), undefined)
  const initial = scans
  current = { ...current, data: { messageId: 'a', time: 1770000000000 } }
  assert.equal(messageTimeLookup(snapshot, 'a'), 1770000000000)
  assert.equal(scans, initial + 1)
  assert.equal(messageTimeLookup({ order: ['other'], nodes: { get: () => undefined } }, 'a'), undefined)
})

test('clock indexes stay session-local and pick up a settled ID under the same key', () => {
  const order = ['first', 'second']
  const nodes = new Map([
    ['first', { kind: 'user', data: { messageId: 'shared', time: 50 } }],
    ['second', { kind: 'assistant-step', data: { status: 'running' } }],
  ])
  assert.equal(messageTimeLookup({ order, nodes }, 'shared'), 50)
  nodes.set('second', { kind: 'assistant-step', data: { status: 'settled', time: 65, finalNode: { messageId: 'reply' } } })
  assert.equal(messageTimeLookup({ order, nodes }, 'reply'), 65)
  const other = new Map([['second', { kind: 'user', data: { messageId: 'shared', time: 100 } }]])
  assert.equal(messageTimeLookup({ order, nodes: other }, 'shared'), 100)
  assert.equal(messageTimeLookup({ order, nodes: other }, 'reply'), undefined)
})

test('enhances native clocks in place; preserves original controls on cleanup', t => {
  const { components, dispose, set } = setup()
  t.after(dispose)
  set({ messageTimestamp: true })
  let anchor, cleanup
  const previous = { React: globalThis.React }
  t.after(() => { Object.assign(globalThis, previous) })
  globalThis.React = {
    useRef: () => ({ current: anchor }), useCallback: fn => fn, useMemo: fn => fn(),
    useSyncExternalStore: (_, get) => get(), useLayoutEffect: fn => { cleanup = fn() },
    createElement: (_, props, text) => ({ props, text }),
  }
  let extra
  const native = {
    tagName: 'SPAN', textContent: '22:06', className: 'clock', style: { display: '' },
    ownerDocument: { createElement: tag => ({ tag, style: {}, dataset: {}, setAttribute(k, v) { this[k] = v }, remove() { extra = undefined } }) },
    before(element) { extra = element },
  }
  const ms = new Date(2026, 11, 25, 22, 6, 3).getTime()
  for (const [kind, clock] of [['user', 'start'], ['assistant', 'end']]) {
    anchor = { closest: () => ({ dataset: { clock }, firstElementChild: native, lastElementChild: { lastElementChild: native } }) }
    components.get(`conversation.chat.${kind}-actions`)({ messageId: 'a',
      useChat: select => select({ order: ['message'], nodes: { get: () => kind === 'user'
        ? { kind, data: { messageId: 'a', time: ms } }
        : { kind: 'turn-tail', data: { closing: { time: ms, finalNode: { messageId: 'a' } } } } } }) })
    assert.equal(native.style.display, 'none')
    assert.equal(extra.tag, 'button')
    assert.equal(extra.type, 'button')
    assert.equal(extra.textContent, '22:06')
    assert.equal(extra['aria-expanded'], 'false')
    let stops = 0
    const click = () => extra.onclick({ stopPropagation() { stops++ } })
    click()
    assert.equal(extra.textContent, '2026-12-25 22:06:03')
    assert.equal(extra['aria-expanded'], 'true')
    click()
    assert.equal(extra.textContent, '22:06')
    assert.equal(stops, 2)
    cleanup()
    assert.equal(native.style.display, '')
    assert.equal(extra, undefined)
  }
})
