import test from 'node:test'
import assert from 'node:assert/strict'
import { smartListPrefix, smartListLine, handleSmartListKey as handleKey, installSmartList } from '../src/client/features/composer/smart-list.js'
import { createMemoryStorage, loadClientModule } from './helpers.mjs'

test('smart list preserves punctuation, spacing, case and indentation', () => {
  for (const [line, next] of [
    ['(1) text', '(2) '], ['（1）正文', '（2）'], ['1. item', '2. '], ['1、测试', '2、'],
    ['a. item', 'b. '], ['a)text', 'b)'], ['1.测试', '2.'], ['A） 条目', 'B） '],
    ['  009)  test', '  010)  '], ['\t（Z）题', '\t（AA）'], ['(az) test', '(ba) '],
    ['9．项目', '10．'], ['- [x] done', '- [ ] '], ['+ item', '+ '], ['* abc', '* '], ['• abc', '• '],
  ]) assert.equal(smartListPrefix(line), next, line)
  for (const line of ['', '1. ', 'a)', '（1）  ', '- [ ] ', 'a.txt', '1.25', 'a.com', 'https://a.com',
    'foo. test', 'x = 1. test', '(1）test', '-3', 'normal text']) assert.equal(smartListPrefix(line), null, line)
})

test('line extraction stops at soft breaks, handles element offsets and split text', () => {
  const root = { nodeName: 'P' }
  const marker = { nodeType: 3, data: '1. ', previousSibling: { nodeName: 'BR' } }
  const span = { nodeName: 'SPAN', previousSibling: marker, parentNode: root }
  const text = { nodeType: 3, data: 'abc', parentNode: span }
  span.childNodes = [text]
  root.childNodes = [marker, span]
  assert.equal(smartListLine(root, text, 2), '1. ab')
  assert.equal(smartListLine(root, root, 2), '1. abc')
  text.data = 'abc\n2. next'
  assert.equal(smartListLine(root, text, 11), '2. next')
})

test('only a successful plain Shift+Enter insertion consumes the event', () => {
  const handleSmartListKey = (...args) => handleKey(...args, { smartList: true })
  const root = { contains: () => true }
  const selection = { isCollapsed: true, anchorNode: { nodeType: 3, data: '（1）正文', parentNode: root }, anchorOffset: 5 }
  root.ownerDocument = { getSelection: () => selection }
  const calls = []
  const event = { key: 'Enter', shiftKey: true, target: { closest: () => root },
    preventDefault: () => calls.push('prevent'), stopPropagation: () => calls.push('stop') }
  const span = { start: 5, end: 5 }
  const actions = { captureInsertion: () => span, insertText: (text, at) => { calls.push([text, at]); return true } }
  for (const extra of [{ shiftKey: false }, { isComposing: true }, { keyCode: 229 }, { ctrlKey: true },
    { altKey: true }, { metaKey: true }, { defaultPrevented: true }]) handleSmartListKey({ ...event, ...extra }, root, actions, 'plain')
  handleSmartListKey(event, root, actions, 'command')
  selection.isCollapsed = false
  handleSmartListKey(event, root, actions, 'plain')
  selection.isCollapsed = true
  handleSmartListKey(event, root, { ...actions, insertText: () => false }, 'plain')
  assert.deepEqual(calls, [])
  handleSmartListKey(event, root, actions, 'plain')
  assert.deepEqual(calls, [['\n（2）', span], 'prevent', 'stop'])
  calls.length = 0
  const both = { smartList: true, enterForNewline: true }
  const send = { ...event }
  handleKey(send, root, actions, 'plain', both)
  assert.equal(send.shiftKey, false)
  assert.deepEqual(calls, [])
  handleKey({ ...event, shiftKey: false }, root, actions, 'plain', both)
  assert.deepEqual(calls, [['\n（2）', span], 'prevent', 'stop'])
})

test('native expanded lists continue on both newline keys without taking submit or IME', () => {
  let expanded = true
  const root = { contains: () => true, hasAttribute: key => expanded && key === 'data-composer-expanded' }
  const anchorNode = { nodeType: 3, data: '（1）正文', parentNode: root }
  root.ownerDocument = { getSelection: () => ({ isCollapsed: true, anchorNode, anchorOffset: 5 }) }
  const calls = []
  const actions = { captureInsertion: () => ({ start: 5, end: 5 }), insertText: text => !!calls.push(text) }
  const press = extra => handleKey({ key: 'Enter', target: { closest: () => root },
    preventDefault: () => calls.push('prevent'), stopPropagation: () => calls.push('stop'), ...extra },
    root, actions, 'plain', { smartList: true, enterForNewline: true }, true)
  press({})
  press({ shiftKey: true })
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { isComposing: true }, { keyCode: 229 }]) press(extra)
  expanded = false
  press({})
  assert.deepEqual(calls, ['\n（2）', 'prevent', 'stop', '\n（2）', 'prevent', 'stop'])
})

test('Enter swap passes the original event to the editor and excludes IME, menus and other shortcuts', () => {
  const root = { contains: () => true }
  const settings = { enterForNewline: true, smartList: false }
  function key(shiftKey, extra = {}, phase = 'plain') {
    const event = Object.create({ shiftKey })
    Object.assign(event, { key: 'Enter', target: { closest: () => root }, ...extra })
    handleKey(event, root, null, phase, settings)
    return event.shiftKey
  }
  assert.equal(key(false), true)
  assert.equal(key(true), false)
  for (const extra of [{ isComposing: true }, { keyCode: 229 }, { altKey: true }, { ctrlKey: true }, { metaKey: true }, { defaultPrevented: true }, { key: 'Tab' }]) {
    assert.equal(key(false, extra), false)
    assert.equal(key(true, extra), true)
  }
  assert.equal(key(false, {}, 'command'), false)
  const blocked = []
  const frozen = Object.freeze({ key: 'Enter', shiftKey: false, target: { closest: () => root },
    preventDefault: () => blocked.push('prevent'), stopPropagation: () => blocked.push('stop') })
  handleKey(frozen, root, null, 'plain', settings)
  assert.deepEqual(blocked, ['prevent', 'stop'])
  root.getAttribute = () => 'selected-item'
  assert.equal(key(false), false)
})

test('smart list is opt-in and releases registration on disable and unload', () => {
  const { createSettingsStore } = loadClientModule()
  const { storage } = createMemoryStorage()
  const store = createSettingsStore(storage)
  let active = 0
  const slots = {
    inject(name, mount) { assert.equal(name, 'conversation.input.overlay'); return mount() },
    register(meta) {
      assert.equal(meta.name, 'conversation.input.overlay')
      active++
      return () => active--
    },
  }
  const dispose = installSmartList({ slots }, store)
  assert.equal(active, 0)
  store.setSetting('enterForNewline', true)
  assert.equal(active, 1)
  assert.equal(createSettingsStore(storage).getSnapshot().enterForNewline, true)
  store.setSetting('smartList', true)
  store.setSetting('enterForNewline', false)
  store.setSetting('quickAttachButton', true)
  assert.equal(active, 1)
  assert.equal(createSettingsStore(storage).getSnapshot().smartList, true)
  store.setSetting('smartList', false)
  assert.equal(active, 0)
  store.setSetting('smartList', true)
  dispose()
  assert.equal(active, 0)
})

test('alpha.2 keeps native Enter semantics even with a previously synced swap preference', () => {
  const root = { contains: () => true }
  const settings = { enterForNewline: true, smartList: false }
  for (const expanded of [true, false]) {
    const card = { contains: () => true, hasAttribute: key => expanded && key === 'data-composer-expanded' }
    for (const shiftKey of [true, false]) {
      const event = Object.create({ shiftKey })
      Object.assign(event, { key: 'Enter', target: { closest: () => root } })
      handleKey(event, card, null, 'plain', settings, true)
      assert.equal(event.shiftKey, shiftKey)
      assert.equal(Object.hasOwn(event, 'shiftKey'), false)
    }
  }
  // A native DOM marker alone also prevents the swap for a custom/partial host.
  const event = { key: 'Enter', shiftKey: true, target: { closest: () => root } }
  handleKey(event, { contains: () => true, hasAttribute: k => k === 'data-composer-expanded' }, null, 'plain', settings)
  assert.equal(event.shiftKey, true)
})

test('on native host the persisted Enter swap alone installs nothing and independent smart list still works', () => {
  const { createSettingsStore } = loadClientModule()
  const store = createSettingsStore(createMemoryStorage().storage)
  store.setSetting('enterForNewline', true)
  let active = 0
  let change
  let snap = {}
  const list = { getSnapshot: () => snap, subscribe(fn) { change = fn; return () => { change = null } } }
  const ctx = { workspaces: { list }, slots: {
    inject: (_, mount) => mount(), register() { active++; return () => active-- },
  } }
  const stop = installSmartList(ctx, store)
  assert.equal(active, 1, 'legacy')
  snap = { capabilities: { sessionDelete: false } }
  change()
  assert.equal(active, 0, 'native contract, regardless of deletion capability')
  store.setSetting('smartList', true)
  assert.equal(active, 1)
  store.setSetting('smartList', false)
  assert.equal(active, 0)
  assert.equal(store.getSnapshot().enterForNewline, true)
  stop()
  assert.equal(change, null)
})
