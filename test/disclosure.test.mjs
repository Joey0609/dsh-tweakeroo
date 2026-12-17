import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact, createMemoryStorage } from './helpers.mjs'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createGeneralTab } from '../src/client/ui/tabs/GeneralTab.js'
import { filterSettingsSearch } from '../src/client/ui/SettingsApp.js'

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
    const feature = tab.children.find(child => child.props.disclosure?.id === 'attach-cards')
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

test('search can locate hidden detail labels and their owning groups', () => {
  for (const [label, group] of [['卡片样式', 'attach-cards'], ['润色所用模型', 'prompt-polish'], ['页面密码', 'lan-access']]) {
    const match = filterSettingsSearch(label).find(item => item.targetTitle === label)
    assert.equal(match.group || match.id, group)
  }
})
