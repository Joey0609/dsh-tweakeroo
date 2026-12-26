import test from 'node:test'
import assert from 'node:assert/strict'
import { installWorkspaceAppearance, normalizeWorkspaceAppearanceMap, normalizeWorkspaceEmojiSlots, workspaceAppearanceCss, workspaceEmojiChoices } from '../src/client/features/workspace/appearance.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'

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
    const css = workspaceAppearanceCss({ workspaceIcons: true, workspaceAppearanceMap })
    assert.ok(css.includes(`content:"${icon}"`))
    assert.ok(!css.includes('mask:'))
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

test('workspace appearance: separate flags and selector isolation for recycled rows', () => {
  const settings = { workspaceAppearanceMap: { 'id\\"]{}': { icon: 'database', color: '#FF3300' } } }
  assert.equal(workspaceAppearanceCss(settings), '')
  const colors = workspaceAppearanceCss({ ...settings, workspaceColors: true })
  assert.ok(colors.includes('[data-row-key="workspace:id\\\\\\"]{}"],'))
  assert.ok(colors.startsWith('[style*="--dsh-workspace-indent"]:has(> '))
  assert.ok(colors.includes('){background-color:#ff33001f;border-radius:'))
  assert.doesNotMatch(colors, /session:|overflow:|background-image/)
  const icons = workspaceAppearanceCss({ ...settings, workspaceIcons: true })
  assert.match(icons, /mask:url\("data:image\/svg\+xml,/)
  assert.doesNotMatch(icons, /#ff3300/)
})

class Element {
  children = []
  style = {}
  dataset = {}
  attrs = {}
  constructor(tag) { this.tag = tag }
  appendChild(el) { el.parent = el.parentElement = this; this.children.push(el) }
  remove() { this.parent.children = this.parent.children.filter(x => x !== this) }
  setAttribute(key, val) { this.attrs[key] = val }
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
  assert.match(head.children[0].textContent, /workspace:a/)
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
  assert.match(head.children[0].textContent, /#7684991f/)
  dispose(); dispose(); action2.run()
  assert.equal(state.workspaceAppearanceMap.b.color, '#768499')
  assert.equal(icon, null)
  assert.equal(menu, null)
  assert.equal(listener, null)
  assert.equal(click, null)
  assert.equal(body.children.length + head.children.length, 0)
})
