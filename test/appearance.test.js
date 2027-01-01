import test from 'node:test'
import assert from 'node:assert/strict'
import { installActiveSessionHighlight, normalizeActiveSessionColor, installWorkspaceAppearance, normalizeWorkspaceAppearanceMap, normalizeWorkspaceEmojiSlots, workspaceEmojiChoices } from '../src/client/features/workspace/appearance.js'
import { installWorkspacePinButtons } from '../src/client/features/workspace/pin-ui.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { fakeMutationObserver } from './helpers.mjs'

test('workspace appearance: normalize valid fields and discard unsafe keys, colors and icons', () => {
  for (const raw of [undefined, null, 'red', [{ color: '#000000' }]]) assert.deepEqual(normalizeWorkspaceAppearanceMap(raw), {})
  const raw = JSON.parse('{"__proto__":{"icon":"chip"},"constructor":{"icon":"book"},"prototype":{"color":"#001122"}}')
  Object.assign(raw, {
    ' ': { icon: 'chip' }, 'a\nb': { icon: 'book' }, ['x'.repeat(513)]: { icon: 'code' },
    '项目:1': { color: '#AA77dD', icon: 'code', extra: true },
    primary: { color: 'red;display:none', icon: 'star' },
    test: { color: '#223344', icon: 'constructor' },
    bad: { icon: '<svg>', color: '#FFF' }, empty: null,
  })
  const map = normalizeWorkspaceAppearanceMap(raw)
  assert.deepEqual(map, { '项目:1': { color: '#aa77dd', icon: 'code' }, primary: { icon: 'star' }, test: { color: '#223344' } })
  assert.deepEqual(normalizeWorkspaceAppearanceMap(map), map)
  assert.equal(raw['项目:1'].color, '#AA77dD')
})

test('one emoji per workspace, with flags, keycaps, ZWJ and skin tones', () => {
  assert.equal(workspaceEmojiChoices.length, 8)
  assert.equal(new Set(workspaceEmojiChoices).size, 8)
  for (const icon of [...workspaceEmojiChoices, '💻', '🚀', '🌐', '🤖', '🛠️', '🧪', '📦', '❤️', '🦀', '🎵', '🧑🏽‍💻', '🇨🇳', '1️⃣', '👨‍👩‍👧‍👦']) {
    const workspaceAppearanceMap = { x: { icon } }
    assert.deepEqual(normalizeWorkspaceAppearanceMap(workspaceAppearanceMap), workspaceAppearanceMap)
  }
  for (const icon of ['🚀🚀', '🚀";display:none', 'xyz', '1', '\u200D']) {
    assert.deepEqual(normalizeWorkspaceAppearanceMap({ x: { icon } }), {})
  }
})

test('custom emoji slots keep their columns and reject duplicates, unsafe or out-of-range entries', () => {
  const raw = ['🚀', null, '💼', '🚀', '<svg>', '🎵🎵', '🧑🏽‍💻', '🇨🇳', '🥝']
  const expected = ['🚀', '', '', '', '', '', '🧑🏽‍💻', '🇨🇳']
  assert.deepEqual(normalizeWorkspaceEmojiSlots(raw), expected)
  assert.deepEqual(normalizeWorkspaceEmojiSlots(expected), expected)
  assert.deepEqual(normalizeWorkspaceEmojiSlots({ 0: '🚀' }), [])
  assert.deepEqual(normalizeWorkspaceEmojiSlots([null, '📦', '', '']), ['', '📦'])
})

class Element {
  children = []
  style = {}
  dataset = {}
  attrs = {}
  constructor(tag) { this.tag = this.localName = tag }
  appendChild(el) { el.parent = el.parentElement = this; this.children.push(el) }
  remove() { this.parent.children = this.parent.children.filter(x => x !== this) }
  setAttribute(key, val) { this.attrs[key] = val }
  getAttribute(key) { return this.attrs[key] ?? null }
  removeAttribute(key) { delete this.attrs[key] }
  focus() { document.activeElement = this }
  select() { this.selectedValue = this.value }
  showModal() { this.open = true }
  querySelectorAll(selector) {
    return this.children.flatMap(el => [el, ...el.querySelectorAll('*')]).filter(el =>
      selector === '*' || (selector === '[data-field]' && el.dataset.field) ||
      (selector === '[data-custom-emoji]' && 'customEmoji' in el.dataset) ||
      (selector === '[data-current-emoji]' && 'currentEmoji' in el.dataset) || el.tag === selector)
  }
  querySelector(selector) { return selector === 'input[type=color]' ? this.querySelectorAll('input').find(el => el.type === 'color') : this.querySelectorAll(selector)[0] }
}

function workspaceTargets(id) {
  const group = new Element('div'), row = new Element('div'), folder = new Element('span')
  row.nodeType = 1
  row.matches = selector => selector === '[data-row-key^="workspace:"]' && row.getAttribute('data-row-key')?.startsWith('workspace:')
  row.firstElementChild = folder
  row.setAttribute('data-row-key', `workspace:${id}`)
  row.closest = selector => selector.includes('--dsh-workspace-indent') ? group : null
  group.style.setProperty = (key, value) => { group.style[key] = value }
  group.style.removeProperty = key => { delete group.style[key] }
  return { row, group, folder }
}

const tint = 'data-twk-ws-tint', icon = 'data-twk-ws-icon'

test('scoped appearance follows sidebar mount, row reuse, nested boundaries, replacement and disposal', t => {
  const old = globalThis.document, oldObserver = globalThis.MutationObserver
  const store = createSettingsStore({ __isHostSynced: true })
  const observers = [], head = new Element('head'), body = new Element('body')
  const id = 'id\\"]{}', a = workspaceTargets(id), b = workspaceTargets('b')
  let root, stop
  t.after(() => {
    stop?.(); store.dispose()
    if (old === undefined) delete globalThis.document; else globalThis.document = old
    if (oldObserver === undefined) delete globalThis.MutationObserver; else globalThis.MutationObserver = oldObserver
  })
  globalThis.document = { body, head, createElement: tag => new Element(tag), querySelector: () => root }
  globalThis.MutationObserver = fakeMutationObserver(observers)
  store.setSetting('workspaceColors', true)
  stop = installWorkspaceAppearance({}, store)
  assert.equal(observers.length, 0, 'nothing to observe with an empty map')
  store.setWorkspaceAppearance({ [id]: { color: '#FF3300', icon: 'database' }, b: { icon: '🦀', color: '#222222' } })
  const [observer] = observers
  assert.equal(observer.target, body)
  const mounted = new Set([a.row])
  let scans = 0
  root = {
    isConnected: true, nodeType: 1, matches: s => s.includes('data-sidebar-list-area'),
    contains: el => el === root || mounted.has(el), querySelectorAll() { scans++; return [...mounted] },
  }
  observer.trigger([{ addedNodes: [root] }])
  assert.equal(observer.target, root)
  assert.equal(a.group.attrs[tint], '#ff33001f')
  assert.equal(a.group.style['--twk-ws-tint'], '#ff33001f', 'color variable fallback stays on the group')
  assert.equal(a.folder.attrs[icon], undefined)
  assert.doesNotMatch(head.children[0].textContent, /workspace:id|#ff33001f|:has\(/)
  store.setSetting('workspaceIcons', true)
  assert.equal(a.folder.attrs[icon], 'database')
  mounted.add(b.row)
  observer.trigger([{ type: 'childList', target: root, addedNodes: [b.row], removedNodes: [] }])
  assert.equal(b.folder.attrs[icon], '🦀')
  assert.equal(b.group.attrs[tint], '#2222221f')
  mounted.delete(b.row)
  observer.trigger([{ type: 'childList', target: root, addedNodes: [], removedNodes: [b.row] }])
  assert.equal(b.folder.attrs[icon], undefined)
  assert.equal(b.group.attrs[tint], undefined)
  a.row.setAttribute('data-row-key', 'workspace:b')
  observer.trigger([{ type: 'attributes', target: a.row }])
  assert.equal(a.group.attrs[tint], '#2222221f')
  assert.equal(a.folder.attrs[icon], '🦀')
  const replacement = new Element('span')
  a.row.firstElementChild = replacement
  observer.trigger([{ type: 'childList', target: a.row, addedNodes: [replacement], removedNodes: [a.folder] }])
  assert.equal(a.folder.attrs[icon], undefined)
  assert.equal(replacement.attrs[icon], '🦀')
  a.folder = replacement
  const boundary = new Element('div')
  boundary.setAttribute('role', 'group')
  a.row.closest = () => boundary
  observer.trigger([{ type: 'attributes', target: a.row }])
  assert.equal(boundary.attrs[tint], undefined)
  assert.equal(a.group.attrs[tint], undefined)
  assert.equal(a.group.style['--twk-ws-tint'], undefined)
  a.row.setAttribute('data-row-key', 'session:other')
  observer.trigger([{ type: 'attributes', target: a.row }])
  assert.equal(a.folder.attrs[icon], undefined)
  a.row.setAttribute('data-row-key', 'workspace:b')
  observer.trigger([{ type: 'attributes', target: a.row }])
  assert.equal(a.folder.attrs[icon], '🦀')
  assert.equal(scans, 1, 'adding, removing and recycling rows must not rescan the sidebar')
  root.isConnected = false
  root = { isConnected: true, contains: el => el === b.row, querySelectorAll: () => [b.row] }
  observer.trigger([{ type: 'childList', target: body }])
  assert.equal(a.folder.attrs[icon], undefined)
  assert.equal(b.folder.attrs[icon], '🦀')
  assert.equal(b.group.attrs[tint], '#2222221f')
  store.setSetting('workspaceColors', false)
  assert.equal(b.group.attrs[tint], undefined)
  assert.equal(b.folder.attrs[icon], '🦀')
  stop()
  assert.equal(b.folder.attrs[icon], undefined)
  assert.equal(observer.targets.size, 0)
  assert.equal(head.children.length, 0)
})

test('switching colors or icons keeps the document stylesheet and unrelated rows untouched', t => {
  const old = globalThis.document
  const oldObserver = globalThis.MutationObserver, oldCSS = globalThis.CSS
  let stop
  const store = createSettingsStore({ __isHostSynced: true })
  t.after(() => {
    stop?.()
    store.dispose()
    if (old === undefined) delete globalThis.document; else globalThis.document = old
    if (oldObserver === undefined) delete globalThis.MutationObserver; else globalThis.MutationObserver = oldObserver
    if (oldCSS === undefined) delete globalThis.CSS; else globalThis.CSS = oldCSS
  })
  const head = new Element('head'), body = new Element('body')
  const writes = { head: 0, pressed: 0, icons: 0, rules: 0, color: 0, glyph: 0, scans: 0, other: 0 }
  const a = workspaceTargets('a'), b = workspaceTargets('b'), c = workspaceTargets('c')
  for (const [el, counter] of [[a.group, 'color'], [a.folder, 'glyph'], [b.group, 'other'], [b.folder, 'other']]) {
    el.setAttribute = function (key, val) { writes[counter]++; this.attrs[key] = val }
  }
  const root = { isConnected: true, contains: () => true, querySelectorAll() { writes.scans++; return [a.row, b.row, c.row] } }
  globalThis.CSS = { supports: () => true }
  globalThis.MutationObserver = fakeMutationObserver([])
  globalThis.document = {
    head, body,
    querySelector() { writes.scans++; return root },
    createElement(tag) {
      const el = new Element(tag)
      if (tag === 'style') {
        let text = ''
        Object.defineProperty(el, 'textContent', {
          get() { return text },
          set(value) { if (el.parent === head) writes.head++; text = value },
        })
        el.sheet = {
          cssRules: [],
          insertRule(cssText, index) {
            writes.rules++
            const style = { set backgroundColor(value) { writes.rules++ } }
            this.cssRules.splice(index, 0, { cssText, style })
            return index
          },
          deleteRule(index) { writes.rules++; this.cssRules.splice(index, 1) },
        }
      }
      if (tag === 'button') el.setAttribute = function (key, value) {
        if (key === 'aria-pressed') writes.pressed++
        if (this.dataset.field === 'icon' || 'customEmoji' in this.dataset) writes.icons++
        this.attrs[key] = value
      }
      return el
    },
  }
  store.setSetting('workspaceColors', true)
  store.setSetting('workspaceIcons', true)
  store.setWorkspaceAppearance({ a: { icon: 'chip' }, b: { color: '#112233', icon: '🚀' } }, ['🚀'])
  let menu
  stop = installWorkspaceAppearance({ contextMenus: { register(entry) { menu = entry } } }, store)
  menu.resolve({ workspaceId: 'a' })[0].run()
  const dialog = body.querySelector('dialog')
  const presets = dialog.querySelectorAll('[data-field]').filter(el => el.dataset.field === 'color')
  const wheel = dialog.querySelector('input[type=color]')
  const nodes = [...head.children]
  const css = nodes[0].textContent
  assert.match(css, /background-color:attr\(data-twk-ws-tint type\(<color>\)\);border-radius:/)
  assert.match(css, /content:attr\(data-twk-ws-icon\)/)
  assert.equal(css.match(/\[data-twk-ws-icon="[^"]+"\]::before/g).length, 24)
  assert.match(css, /\[data-twk-ws-icon="chip"\]::before\{content:"";background:currentColor;mask:url\("data:image\/svg\+xml,/)
  assert.equal(a.folder.attrs[icon], 'chip')
  assert.equal(b.group.attrs[tint], '#1122331f')
  assert.equal(b.folder.attrs[icon], '🚀')
  const resetWrites = () => { for (const key of Object.keys(writes)) writes[key] = 0 }
  resetWrites()
  presets[0].onclick()
  assert.deepEqual(writes, { head: 0, pressed: 1, icons: 0, rules: 0, color: 1, glyph: 0, scans: 0, other: 0 })
  const slot = dialog.querySelectorAll('[data-custom-emoji]')[1]
  slot.onclick()
  const draft = document.activeElement
  draft.value = '🌳'
  resetWrites()
  for (const button of presets.slice(1)) button.onclick()
  const n = presets.length - 1
  assert.deepEqual(writes, { head: 0, pressed: n * 2, icons: 0, rules: 0, color: n, glyph: 0, scans: 0, other: 0 })
  assert.equal(document.activeElement, draft)
  assert.equal(draft.value, '🌳')
  assert.equal(slot.attrs['aria-expanded'], 'true')
  assert.equal(a.group.attrs[tint], `${presets.at(-1).dataset.value}1f`)
  assert.equal(a.group.style['--twk-ws-tint'], undefined)
  assert.equal(wheel.value, presets.at(-1).dataset.value)
  assert.equal(wheel.parentElement.style.color, wheel.value)
  assert.deepEqual(presets.filter(el => el.attrs['aria-pressed'] === 'true'), [presets.at(-1)])
  resetWrites()
  presets.at(-1).onclick()
  assert.ok(Object.values(writes).every(count => count === 0))
  wheel.value = '#010203'
  wheel.onchange()
  assert.equal(a.group.attrs[tint], '#0102031f')
  assert.equal(wheel.parentElement.dataset.selected, 'true')
  assert.equal(writes.pressed, 1)
  assert.equal(writes.icons, 0)
  assert.equal(writes.other, 0)
  const reset = dialog.querySelectorAll('button').filter(el => el.textContent === '恢复默认')
  reset[1].onclick()
  assert.equal(a.group.attrs[tint], undefined)
  assert.equal(wheel.parentElement.dataset.selected, 'false')
  assert.equal(wheel.parentElement.style.color, presets[0].dataset.value)
  assert.equal(a.folder.attrs[icon], 'chip')
  presets[3].onclick()
  assert.equal(a.group.attrs[tint], '#eb64601f')
  assert.equal(b.group.attrs[tint], '#1122331f')
  assert.equal(writes.rules + writes.head, 0)
  resetWrites()
  const icons = dialog.querySelectorAll('[data-field]').filter(el => el.dataset.field === 'icon')
  for (const button of icons) {
    button.onclick()
    assert.equal(a.folder.attrs[icon], button.dataset.value)
  }
  assert.equal(writes.glyph, icons.length)
  assert.equal(writes.color + writes.head + writes.rules + writes.other + writes.scans, 0)
  assert.equal(a.group.attrs[tint], '#eb64601f')
  slot.onclick()
  assert.equal(slot.attrs['aria-expanded'], 'true')
  store.setWorkspaceAppearance({ a: { color: '#5082ef', icon: '🚀' }, c: { color: '#ddeeff' } })
  assert.equal(a.group.attrs[tint], '#5082ef1f')
  assert.equal(a.folder.attrs[icon], '🚀')
  assert.equal(slot.attrs['aria-expanded'], 'false')
  assert.equal(presets[0].attrs['aria-pressed'], 'true')
  assert.equal(presets[3].attrs['aria-pressed'], 'false')
  assert.equal(dialog.querySelector('[data-custom-emoji]').attrs['aria-pressed'], 'true')
  assert.equal(b.group.attrs[tint], undefined)
  assert.equal(b.folder.attrs[icon], undefined)
  assert.equal(c.group.attrs[tint], '#ddeeff1f')
  assert.deepEqual(head.children, nodes)
  assert.equal(writes.head, 0)
  // A backdrop click cancels unapplied emoji edits; color picks are already saved.
  slot.onclick()
  document.activeElement.value = '🌳'
  dialog.getBoundingClientRect = () => ({ left: 1, top: 1, right: 10, bottom: 10 })
  dialog.onclick({ target: dialog, clientX: 0, clientY: 0 })
  assert.equal(body.children.length, 0)
  assert.deepEqual(store.getSnapshot().workspaceAppearanceMap.a, { icon: '🚀', color: '#5082ef' })
  assert.deepEqual(store.getSnapshot().workspaceEmojiSlots, ['🚀'])
  store.setSetting('workspaceIcons', false)
  assert.equal(a.folder.attrs[icon], undefined)
  assert.equal(a.group.attrs[tint], '#5082ef1f')
  assert.equal(c.group.attrs[tint], '#ddeeff1f')
  assert.equal(writes.head + writes.rules, 0)
  store.setSetting('workspaceColors', false)
  assert.equal(a.group.attrs[tint], undefined)
  assert.equal(c.group.attrs[tint], undefined)
  assert.equal(head.children.length, 0)
  assert.equal(body.children.length, 0)
})

test('changing appearance never schedules another pin scan or repeats disabled cleanup', async t => {
  const old = globalThis.document
  const store = createSettingsStore({ __isHostSynced: true })
  let scans = 0, pinsChanged, stop
  t.after(() => {
    stop?.()
    store.dispose()
    if (old === undefined) delete globalThis.document; else globalThis.document = old
  })
  globalThis.document = {
    body: new Element('body'), head: new Element('head'), createElement: tag => new Element(tag),
    querySelectorAll() { scans++; return [] },
  }
  stop = installWorkspacePinButtons(store, { subscribe(fn) { pinsChanged = fn; return () => {} } })
  const initial = scans
  store.setWorkspaceAppearance({ a: { color: '#eb6460' } })
  assert.equal(scans, initial)
  const flush = () => new Promise(resolve => setTimeout(resolve, 40))
  store.setSetting('workspacePinButton', true)
  await flush()
  assert.equal(scans, initial + 1)
  store.setWorkspaceAppearance({ a: { color: '#5082ef' } })
  await flush()
  assert.equal(scans, initial + 1)
  pinsChanged()
  await flush()
  assert.equal(scans, initial + 2)
  store.setSetting('workspacePinButton', false)
  assert.equal(scans, initial + 3)
})

test('workspace appearance: enable, choose, reset each field, localize, dispose and re-enable', t => {
  const old = globalThis.document
  t.after(() => { if (old === undefined) delete globalThis.document; else globalThis.document = old })
  const body = new Element('body'), head = new Element('head')
  let click
  globalThis.document = {
    head, body, createElement: tag => new Element(tag),
    addEventListener(type, listener) { if (type === 'click') click = listener },
    removeEventListener(type, listener) { if (type === 'click' && click === listener) click = null },
  }
  const settings = createSettingsStore({ __isHostSynced: true })
  t.after(() => settings.dispose())
  let state = settings.getSnapshot(), listener, menu, lang = 'en'
  const store = {
    ...settings,
    subscribe(fn) {
      listener = settings.subscribe(() => { state = settings.getSnapshot(); fn() })
      return () => { listener(); listener = null }
    },
  }
  let mount, icon
  const ctx = {
    slots: {
      inject(name, start) { assert.equal(name, 'contextMenu.icon'); return start() },
      register(spec, component) { icon = { ...spec, component }; return () => { icon = null } },
    },
    locale: { getSnapshot: () => ({ locale: lang }) },
    inject(keys, start) {
      assert.deepEqual(keys, ['contextMenus'])
      let off
      mount = () => { off = start({ contextMenus: { register(entry) { menu = entry; return () => { menu = null } } } }) }
      return () => { off?.(); mount = null }
    },
  }
  const dispose = installWorkspaceAppearance(ctx, store)
  assert.equal(head.children.length, 0)
  assert.equal(menu, undefined)
  store.setSetting('workspaceIcons', true)
  store.setSetting('workspaceColors', true)
  assert.equal(head.children.length, 1)
  assert.equal(menu, undefined)
  mount()
  assert.equal(menu.target, 'workspace')
  assert.equal(menu.order, 150)
  assert.deepEqual(menu.resolve({}), [])
  const action = menu.resolve({ workspaceId: 'a' })[0]
  assert.equal(action.label, 'Workspace appearance')
  assert.equal(action.icon.key, icon.key)
  assert.equal(icon.name, 'contextMenu.icon')
  assert.equal(typeof icon.component, 'function')
  action.run()
  const dialog = body.querySelector('dialog')
  assert.equal(dialog.open, true)
  const chip = dialog.querySelectorAll('[data-field]').find(el => el.dataset.value === 'chip')
  chip.onclick()
  assert.equal(chip.attrs['aria-pressed'], 'true')
  const fields = dialog.querySelectorAll('[data-field]').filter(el => el.dataset.field === 'icon')
  assert.equal(fields.length, 24 + 8)
  const briefcase = fields.find(el => el.dataset.value === '💼')
  briefcase.onclick()
  assert.equal(state.workspaceAppearanceMap.a.icon, '💼')
  const slots = dialog.querySelectorAll('[data-custom-emoji]')
  const edit = slots[0]
  assert.equal(briefcase.parent.children.length, 16)
  assert.equal(slots.length, 8)
  slots.forEach((slot, i) => {
    assert.equal(briefcase.parent.children[8 + i], slot)
    assert.equal(slot.attrs['aria-label'], `Custom emoji ${i + 1}`)
    assert.equal(slot.textContent, '')
  })
  assert.equal(edit.attrs['aria-expanded'], 'false')
  assert.equal(edit.attrs['aria-pressed'], 'false')
  const emoji = dialog.querySelectorAll('input').find(el => el.type === 'text')
  const apply = dialog.querySelectorAll('button').find(el => el.textContent === 'Apply')
  assert.equal(emoji.parent.hidden, true)
  assert.equal(emoji.parent.id, edit.attrs['aria-controls'])
  edit.onclick()
  assert.equal(emoji.parent.hidden, false)
  assert.equal(edit.attrs['aria-expanded'], 'true')
  assert.equal(document.activeElement, emoji)
  assert.equal(emoji.value, '')
  emoji.value = 'bad'
  apply.onclick()
  assert.equal(emoji.attrs['aria-invalid'], 'true')
  assert.equal(dialog.querySelector('small').textContent, 'Enter one emoji')
  assert.equal(state.workspaceAppearanceMap.a.icon, '💼')
  emoji.value = '🧑🏽‍💻'
  emoji.oninput()
  assert.equal(emoji.attrs['aria-invalid'], 'false')
  emoji.onkeydown({ key: 'Enter', isComposing: true })
  emoji.onkeydown({ key: 'Enter', keyCode: 229 })
  assert.equal(state.workspaceAppearanceMap.a.icon, '💼')
  emoji.onkeydown({key:'Enter', preventDefault(){}})
  assert.equal(state.workspaceAppearanceMap.a.icon, '🧑🏽‍💻')
  assert.equal(edit.textContent, '🧑🏽‍💻')
  assert.equal(edit.attrs['aria-pressed'], 'true')
  assert.equal(briefcase.attrs['aria-pressed'], 'false')
  assert.equal(emoji.parent.hidden, true)
  assert.equal(document.activeElement, edit)
  edit.onclick()
  assert.equal(emoji.selectedValue, '🧑🏽‍💻')
  emoji.value = '🚀🚀'
  apply.onclick()
  assert.equal(emoji.parent.hidden, false)
  let cancelled = false
  dialog.oncancel({ preventDefault() { cancelled = true } })
  assert.ok(cancelled)
  assert.equal(body.querySelector('dialog'), dialog)
  assert.equal(document.activeElement, edit)
  assert.equal(emoji.parent.hidden, true)
  assert.equal(dialog.querySelector('small').textContent, '')
  assert.equal(state.workspaceAppearanceMap.a.icon, '🧑🏽‍💻')
  edit.onclick()
  emoji.value = ' 🎵 '
  apply.onclick()
  assert.equal(state.workspaceAppearanceMap.a.icon, '🎵')
  assert.equal(edit.textContent, '🎵')
  edit.onclick()
  slots[7].onclick()
  assert.equal(edit.attrs['aria-expanded'], 'false')
  assert.equal(slots[7].attrs['aria-expanded'], 'true')
  assert.equal(emoji.value, '')
  emoji.value = '🧪'
  apply.onclick()
  assert.equal(document.activeElement, slots[7])
  assert.deepEqual(state.workspaceEmojiSlots, ['🎵', '', '', '', '', '', '', '🧪'])
  slots[3].onclick()
  emoji.value = '🎵'
  apply.onclick()
  assert.equal(document.activeElement, edit)
  assert.equal(slots[3].textContent, '')
  edit.onclick()
  chip.onclick()
  assert.equal(edit.textContent, '🎵')
  assert.equal(emoji.parent.hidden, true)
  assert.equal(edit.attrs['aria-pressed'], 'false')
  const custom = dialog.querySelectorAll('input').find(el => el.type === 'color')
  custom.value = '#ab3311'
  custom.onchange()
  assert.equal(custom.parentElement.className, 'tw-ws-palette')
  assert.equal(custom.parentElement.dataset.selected, 'true')
  assert.deepEqual(state.workspaceAppearanceMap, { a: { icon: 'chip', color: '#ab3311' } })
  assert.doesNotMatch(head.children[0].textContent, /workspace:a|#ab3311/)
  const resets = dialog.querySelectorAll('button').filter(el => el.textContent === 'Reset')
  resets[0].onclick()
  assert.deepEqual(state.workspaceAppearanceMap, { a: { color: '#ab3311' } })
  resets[1].onclick()
  assert.deepEqual(state.workspaceAppearanceMap, {})
  assert.equal(slots[7].textContent, '🧪', 'reset must not wipe the palette')
  assert.doesNotMatch(head.children[0].textContent, /workspace:a/)
  dialog.oncancel({})
  assert.equal(body.children.length, 0)
  store.setSetting('workspaceAppearanceMap', { a: { icon: '🦀' } })
  action.run()
  assert.equal(body.querySelector('[data-current-emoji]').textContent.trim(), '🦀')
  const previous = body.querySelectorAll('[data-custom-emoji]')[3]
  assert.equal(previous.textContent, '', 'an unlisted icon does not occupy a custom slot')
  previous.onclick()
  assert.equal(document.activeElement.selectedValue, '🦀')
  previous.onclick()
  assert.equal(previous.attrs['aria-expanded'], 'false')
  assert.equal(state.workspaceAppearanceMap.a.icon, '🦀')
  const done = body.querySelectorAll('button').find(el => el.textContent === 'Done')
  previous.onclick()
  document.activeElement.value = '💼'
  document.activeElement.onkeydown({ key: 'Enter', preventDefault() {} })
  assert.equal(document.activeElement.dataset.value, '💼')
  assert.equal(previous.attrs['aria-pressed'], 'false')
  previous.onclick()
  document.activeElement.value = '💼📚'
  done.onclick()
  assert.ok(body.querySelector('dialog'))
  assert.equal(state.workspaceAppearanceMap.a.icon, '💼')
  document.activeElement.value = '🧩'
  done.onclick()
  assert.equal(state.workspaceAppearanceMap.a.icon, '🧩')
  assert.equal(body.children.length, 0)
  menu.resolve({ workspaceId: 'b' })[0].run()
  const shared = body.querySelectorAll('[data-custom-emoji]')
  assert.equal(shared[3].textContent, '🧩')
  shared[3].onclick()
  assert.equal(state.workspaceAppearanceMap.b.icon, '🧩')
  shared[3].onclick()
  document.activeElement.value = '🚀'
  document.activeElement.onkeydown({ key: 'Enter', preventDefault() {} })
  assert.equal(state.workspaceAppearanceMap.a.icon, '🧩', 'changing a slot must leave other workspaces intact')
  assert.equal(state.workspaceAppearanceMap.b.icon, '🚀')
  shared[3].onclick()
  body.querySelectorAll('button').find(el => el.textContent === 'Clear').onclick()
  assert.equal(state.workspaceAppearanceMap.b, undefined)
  assert.equal(document.activeElement, shared[3])
  assert.deepEqual(state.workspaceEmojiSlots, ['🎵', '', '', '', '', '', '', '🧪'])
  shared[2].onclick()
  store.setSetting('workspaceEmojiSlots', ['', '', '🦉'])
  assert.equal(shared[2].textContent, '🦉')
  assert.equal(shared[2].attrs['aria-expanded'], 'false')
  assert.equal(document.activeElement, shared[2])
  store.setSetting('workspaceEmojiSlots', [])
  const icons = ['🧑🏻‍💻', '🐳', '⚡', '🇨🇳', '🧪', '🚀', '🦉', '💻']
  for (const i of [7, 3, 5, 2, 1, 0, 6, 4]) {
    shared[i].onclick()
    document.activeElement.value = icons[i]
    document.activeElement.onkeydown({ key: 'Enter', preventDefault() {} })
    assert.equal(document.activeElement, shared[i])
  }
  assert.deepEqual(state.workspaceEmojiSlots, icons)
  assert.equal(state.workspaceAppearanceMap.a.icon, '🧩')
  action.run()
  store.setSetting('workspaceColors', false)
  assert.equal(body.children.length, 0)
  store.setSetting('workspaceIcons', false)
  assert.equal(menu, null)
  assert.equal(head.children.length, 0)
  assert.equal(click, null)
  lang = 'zh-CN'
  store.setSetting('workspaceColors', true)
  mount()
  const action2 = menu.resolve({ workspaceId: 'b' })[0]
  assert.equal(action2.label, '工作区外观')
  const event = {
    target: { closest: selector => selector.startsWith('[') ? { getAttribute: () => 'workspace:b' } : null },
    button: 0, preventDefault() {}, stopPropagation() {},
  }
  click(event)
  assert.equal(body.children.length, 0)
  click({ ...event, altKey: true })
  assert.equal(body.querySelector('[data-custom-emoji]'), undefined)
  const presets = body.querySelectorAll('[data-field]')
  assert.equal(new Set(presets.map(el => el.dataset.value)).size, 15)
  presets.at(-1).onclick()
  assert.equal(state.workspaceAppearanceMap.b.color, '#768499')
  assert.doesNotMatch(head.children[0].textContent, /#7684991f/)
  dispose(); dispose(); action2.run()
  assert.equal(state.workspaceAppearanceMap.b.color, '#768499')
  assert.equal(icon, null)
  assert.equal(menu, null)
  assert.equal(listener, null)
  assert.equal(click, null)
  assert.equal(body.children.length + head.children.length, 0)
})

test('active session color is opt-in, preserves unrelated workspace preferences, and rejects CSS injection', () => {
  const raw = '#AbCdEf'
  assert.equal(normalizeActiveSessionColor(raw), '#abcdef')
  for (const invalid of [null, '', '#abc', 'red', '#fafafa;display:none', {}, '#12345678']) {
    assert.equal(normalizeActiveSessionColor(invalid), '')
  }
  const values = new Map()
  const storage = { __isHostSynced: true, getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) }
  const store = createSettingsStore(storage)
  assert.equal(store.getSnapshot().activeSessionHighlight, false)
  store.setSetting('workspaceColors', true)
  store.setWorkspaceAppearance({ a: { color: '#123456' } }, [])
  store.setSetting('activeSessionHighlight', true)
  store.setSetting('activeSessionColor', raw)
  store.setSetting('activeSessionHighlight', false)
  store.dispose()
  const restored = createSettingsStore(storage)
  assert.equal(restored.getSnapshot().activeSessionHighlight, false)
  assert.equal(restored.getSnapshot().activeSessionColor, '#abcdef')
  assert.deepEqual(restored.getSnapshot().workspaceAppearanceMap, { a: { color: '#123456' } })
  restored.setSetting('activeSessionColor', 'red;display:none')
  assert.equal(restored.getSnapshot().activeSessionColor, '')
  assert.equal(restored.getSnapshot().workspaceColors, true)
  restored.dispose()
})

test('active session highlight creates one scoped stylesheet, updates only on color changes, and cleans up', t => {
  const old = globalThis.document
  const head = new Element('head')
  globalThis.document = { head, createElement: tag => new Element(tag) }
  const store = createSettingsStore({ __isHostSynced: true })
  const stop = installActiveSessionHighlight(store.features)
  t.after(() => { stop(); store.dispose(); if (old === undefined) delete globalThis.document; else globalThis.document = old })
  assert.equal(head.children.length, 0)
  store.setSetting('activeSessionHighlight', true)
  const [style] = head.children
  assert.ok(style.textContent.includes('[data-sidebar-list-area] [data-row-key^="session:"][aria-selected="true"]'))
  assert.ok(style.textContent.includes('[data-sidebar-scrollport] [data-row-key^="session:"][aria-selected="true"]'))
  assert.ok(style.textContent.includes('var(--dsw-alias-state-business-primary'))
  assert.doesNotMatch(style.textContent, /background(?:-color)?:|::before|::after|!important/)
  assert.ok(style.textContent.includes(':not(:focus-visible)'))
  const baseline = style.textContent
  store.setSetting('workspaceColors', true)
  assert.equal(style.textContent, baseline)
  store.setSetting('activeSessionColor', '#1234AB')
  assert.equal(head.children.length, 1)
  assert.equal(head.children[0], style)
  assert.ok(style.textContent.includes('#1234ab'))
  store.setSetting('activeSessionColor', '')
  assert.equal(style.textContent, baseline)
  store.setSetting('activeSessionHighlight', false)
  assert.equal(head.children.length, 0)
  store.setSetting('activeSessionHighlight', true)
  assert.equal(head.children.length, 1)
  stop()
  assert.equal(head.children.length, 0)
})
