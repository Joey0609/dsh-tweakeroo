import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact, createMemoryStorage } from './helpers.mjs'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createGeneralTab } from '../src/client/ui/tabs/GeneralTab.js'
import { createSettingsPanel, filterSettingsSearch } from '../src/client/ui/SettingsApp.js'
import { InstructionsTab } from '../src/client/ui/tabs/InstructionsTab.js'

test('five top-level tabs share a single draggable indicator even in narrow layouts', t => {
  globalThis.React = { ...createFakeReact(), useId: () => 'test' }
  t.after(() => { delete globalThis.React })
  const panel = createSettingsPanel({ getSnapshot: () => ({}) })()
  const tabs = panel.children[1].children.at(-1)
  assert.deepEqual(tabs.props.tabs.map(t => t.id), ['general', 'notify', 'context', 'storage', 'about'])
  assert.equal(panel.children[0].type, 'style')
  assert.match(panel.children[0].children[0], /button\[data-tweakeroo-arrow\]/)
  assert.match(panel.children[0].children[0], /\.dsh-tk-shapes/)
  assert.doesNotMatch(panel.children[0].children[0], /grid-template-columns: repeat\(3/)
  const selected = []
  const track = tabs.type({ ...tabs.props, onChange: id => selected.push(id) })
  assert.equal(track.props.style.gridTemplateColumns, 'repeat(5, minmax(0, 1fr))')
  track.props.ref.current = { getBoundingClientRect: () => ({ width: 308, left: 0 }) }
  const pill = { style: {} }
  track.children[0].props.ref.current = pill
  track.props.onPointerDown({ clientX: 34, pointerId: 1 })
  track.props.onPointerMove({ clientX: 274 })
  track.props.onPointerUp()
  assert.deepEqual(selected, ['about'])
  assert.match(pill.style.transform, /400%/)
})

test('AGENTS editor opens lazily in General without a toggle; only the header rule remains', () => {
  const R = { ...createFakeReact(), useId: () => 'test' }
  const ui = createBasicPrimitives(R)
  const General = createGeneralTab(R, ui, {})
  const editor = open => General({ state: {}, disclose: id => ({ id, open }) }).children.find(c => c?.props?.disclosure?.id === 'instructions')
  assert.equal(filterSettingsSearch('AGENTS.md')[0].tab, 'general')
  assert.equal(editor(false).children.some(n => n?.type === InstructionsTab), false)
  const card = editor(true)
  assert.equal(card.children[1].type, InstructionsTab)
  const view = ui.ExpandableCard({ ...card.props, children: card.children })
  assert.equal(view.children[0].props.control.children.some(n => n?.type === ui.ToggleSwitch), false)
  const rule = R.createElement(ui.Divider)
  const row = R.createElement(ui.SettingRow)
  const details = ui.ExpandableCard({ disclosure: { id: 'prompt-presets', open: true }, children: [rule, row, rule, row, rule, row] })
  assert.deepEqual(details.children[1].children.flat(), [rule, row, row, row])
})

test('an off feature accepts and persists edits; only its main switch toggles activation', () => {
  const { storage, map } = createMemoryStorage()
  const store = createSettingsStore(storage)
  const R = { ...createFakeReact(), useId: () => 'test' }
  const ui = createBasicPrimitives(R)
  const General = createGeneralTab(R, ui, store)
  const expanded = new Set()
  const disclose = id => ({ id, open: expanded.has(id), setOpen: v => v ? expanded.add(id) : expanded.delete(id) })
  function render() {
    const tab = General({ state: store.getSnapshot(), disclose })
    const feature = tab.children.find(child => child?.props?.disclosure?.id === 'attach-cards')
    const card = ui.ExpandableCard({ ...feature.props, children: feature.children })
    const [row, details] = card.children
    const [toggle, arrow] = row.props.control.children.slice(-2)
    assert.equal(arrow.props['aria-expanded'], details.props.open)
    assert.equal(arrow.props['aria-controls'], details.props.detailsId)
    return {
      arrow: arrow.props.onClick, toggle: ui.ToggleSwitch(toggle.props).props.onClick,
      open: details.props.open, select: feature.children.find(node => node.props.control).props.control.props.onChange,
    }
  }
  assert.equal(render().open, false)
  render().arrow()
  assert.equal(render().open, true)
  assert.equal(map.size, 0)
  render().select('compact')
  const saved = createSettingsStore(storage)
  assert.equal(saved.getSnapshot().attachmentCardStyle, 'compact')
  assert.equal(saved.getSnapshot().claudeAttachmentCards, false)
  saved.dispose()
  render().arrow()
  render().toggle()
  assert.equal(render().open, true)
  render().arrow()
  assert.equal(render().open, false)
  assert.equal(store.getSnapshot().claudeAttachmentCards, true)
  render().arrow()
  render().toggle()
  assert.equal(render().open, false)
  assert.equal(store.getSnapshot().claudeAttachmentCards, false)
  store.dispose()
})

test('the header shares the arrow action without intercepting buttons or demo content', () => {
  const ui = createBasicPrimitives({ ...createFakeReact(), useId: () => 'row' })
  const changes = []
  for (const open of [false, true]) {
    const card = ui.ExpandableCard({
      disclosure: { id: 'attach-cards', open, setOpen: next => changes.push(next) },
      checked: true, onChange: () => assert.fail('row must not change activation'),
    })
    const row = ui.SettingRow(card.children[0].props)
    row.props.onClick({ target: { closest: () => null } })
    for (const selector of ['button', '[data-tweakeroo-popover]']) {
      row.props.onClick({ target: { closest: query => query.includes(selector) } })
    }
  }
  assert.deepEqual(changes, [true, false])
  assert.equal(ui.SettingRow({ title: 'plain' }).props.onClick, undefined)
})

test('search can locate hidden detail labels and their owning groups', () => {
  for (const [label, group] of [['卡片样式', 'attach-cards'], ['润色所用模型', 'prompt-polish'], ['页面密码', 'lan-access']]) {
    const match = filterSettingsSearch(label).find(item => item.targetTitle === label)
    assert.equal(match.group || match.id, group)
  }
})
