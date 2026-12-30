import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createPermissionPicker, fullAccessDisplay, hostHasNativeFullAccessConfirmation, hostManagesFullAccess, installFullAccessShortcut, skipFullAccess, setSkipFullAccess } from '../src/client/features/composer/full-access.js'

const full = 'danger-full-access'
const slot = 'conversation.input.permission'

function localPreferences(t) {
  const values = new Map()
  for (const [key, value] of Object.entries({
    localStorage: { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) },
    window: new EventTarget(),
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
}

test('permission slot follows local opt-in, late native registration, replacement and unload', t => {
  localPreferences(t)
  const entries = []
  const native = { options: {}, component() {}, locale: 'permission.access', inject() {} }
  let changed
  const slots = {
    inject(name, setup) { assert.equal(name, slot); return setup() },
    entries(name) { assert.equal(name, slot); return entries },
    subscribe(name, fn) { changed = fn; return () => { changed = null } },
    register(options, component) {
      const item = { options, component, locale: options.locale, inject: options.inject }
      entries.unshift(item)
      changed()
      return () => { entries.splice(entries.indexOf(item), 1); changed?.() }
    },
  }
  const dispose = installFullAccessShortcut(slots, { cloneElement() {} })
  assert.equal(skipFullAccess(), false)
  setSkipFullAccess(true)
  assert.equal(entries.length, 0)
  entries.push(native)
  changed()
  assert.equal(entries.length, 2)
  assert.equal(entries[0].options.priority, -1)
  assert.equal(entries[0].inject, native.inject)
  assert.equal(entries[0].locale, native.locale)
  setSkipFullAccess(false)
  assert.deepEqual(entries, [native])
  entries.unshift({ options: { priority: -1 } })
  setSkipFullAccess(true)
  assert.equal(entries.length, 2)
  entries.shift()
  changed()
  assert.equal(entries.length, 2)
  entries.pop()
  changed()
  assert.equal(entries.length, 0)
  entries.push(native)
  changed()
  dispose()
  assert.deepEqual(entries, [native])
  assert.equal(changed, null)
})

test('Custom only gets masked during a pending full access switch with a live option', () => {
  const custom = { currentValue: 'custom' }
  for (const phase of ['submitting', 'settling']) {
    assert.equal(fullAccessDisplay(custom, phase, true).currentValue, full)
    assert.equal(fullAccessDisplay(custom, phase, false), custom)
    assert.equal(fullAccessDisplay(undefined, phase, true), undefined)
  }
  assert.equal(fullAccessDisplay(custom, 'idle', true), custom)
  assert.equal(custom.currentValue, 'custom')
})

test('DSH native confirmation host is detected from injected props or service', () => {
  assert.equal(hostManagesFullAccess({ confirm: async () => true }), true)
  assert.equal(hostManagesFullAccess({ select: async () => true }), false)
  assert.equal(hostManagesFullAccess(undefined), false)
  assert.equal(hostHasNativeFullAccessConfirmation({ permissionModes: {} }), true)
  assert.equal(hostHasNativeFullAccessConfirmation({}), false)
})

test('new host picker keeps the native component and its confirmation flow', () => {
  const R = { createElement: (type, props) => ({ type, props }) }
  const Native = () => null
  const Picker = createPermissionPicker(R, Native)
  const props = {
    sessionId: 's', confirm: async () => true, useProjection: () => ({}),
    usePermissionCatalog: () => ({}), select: async () => true,
  }
  const view = Picker(props)
  assert.equal(view.type, Native)
  assert.equal(view.props, props)
  assert.equal(view.props.confirm instanceof Function, true)
})

test('native-managed host skips installing the legacy permission wrapper', t => {
  localPreferences(t)
  setSkipFullAccess(true)
  const native = { options: {}, component() {}, locale: 'permission.access', inject() {} }
  const entries = [native]
  let registered = false
  const slots = {
    inject() { assert.fail('legacy wrapper must not inject on a native-managed host') },
    entries() { return entries },
    subscribe() { return () => {} },
    register() { registered = true },
  }
  const dispose = installFullAccessShortcut(slots, { cloneElement() {} }, true)
  assert.equal(registered, false)
  assert.deepEqual(entries, [native])
  dispose()
})

// Optional React integration run; the distributed plugin has no bundled React.
const require = createRequire(import.meta.url)
let R, renderer
try { R = require('react'); renderer = require('react-test-renderer') } catch { /* zero-dependency test environment */ }
test('native menu keeps its siblings and delegates other options; delayed projections never flash Custom', { skip: !renderer }, async t => {
  localPreferences(t)
  setSkipFullAccess(true)
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  t.after(() => { delete globalThis.IS_REACT_ACT_ENVIRONMENT })
  const calls = []
  const items = [{ id: full }, { id: 'auto' }]
  const h = R.createElement
  let resolve
  const Menu = () => null
  const Native = props => {
    const selectedId = props.useProjection('permissions').currentValue
    return h(R.Fragment, null, h(Menu, { open: true, selectedId, items, anchor: h('button', { disabled: props.locked }),
      onClose: () => calls.push('close'), onSelect: id => calls.push('native:' + id) }), h('aside', null, 'native'))
  }
  const Picker = createPermissionPicker(R, Native)
  const props = { sessionId: 'a', locked: false, usePermissionCatalog: fn => fn({ value: { options: items.map(({ id }) => ({ value: id })) } }),
    select: id => { calls.push(id); return new Promise(done => { resolve = done }) } }
  const view = currentValue => h(Picker, { ...props, useProjection: () => ({ currentValue }) })
  let tree
  const { act } = renderer
  await act(() => { tree = renderer.create(view('workspace-write')) })
  const menu = () => tree.root.findByType(Menu).props
  assert.equal(tree.root.findByType('aside').props.children, 'native')
  await act(() => { menu().onSelect('auto'); menu().onSelect(full); menu().onSelect(full) })
  assert.deepEqual(calls, ['native:auto', 'close', full])
  assert.equal(menu().selectedId, full)
  assert.equal(menu().anchor.props.disabled, true)
  await act(async () => { resolve(true) })
  await act(() => { tree.update(view('custom')) })
  assert.equal(menu().selectedId, full)
  await act(() => { tree.update(view(full)) })
  assert.equal(menu().anchor.props.disabled, false)
  await act(() => { tree.update(view('custom')) })
  assert.equal(menu().selectedId, 'custom')
  let errors = 0
  window.alert = () => { errors++ }
  await act(() => { menu().onSelect(full) })
  await act(async () => { resolve(false) })
  assert.equal(menu().selectedId, 'custom')
  assert.equal(menu().anchor.props.disabled, false)
  await act(async () => { await new Promise(done => setTimeout(done, 5)) })
  assert.equal(errors, 1)
  await act(() => { tree.unmount() })
})
