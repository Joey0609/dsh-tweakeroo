import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact } from './helpers.mjs'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createGeneralTab } from '../src/client/ui/tabs/GeneralTab.js'
import { SETTINGS_SEARCH_INDEX, filterSettingsSearch } from '../src/client/ui/SettingsApp.js'
import { featureDemoPlacement } from '../src/client/ui/demos/tooltip.js'
import { FEATURE_SCENES, mountFeatureDemo } from '../src/client/ui/demos/player.js'
import { bindLocale, t } from '../src/client/core/i18n.js'

test('only the ten demonstrated main rows show play buttons and summaries in both languages', () => {
  const expected = [
    'sort-recency', 'folder-pin', 'attach-cards', 'temp-workspace', 'paste-dock',
    'prompt-presets', 'prompt-polish', 'effort-slider', 'smooth-stream', 'lan-access',
  ]
  assert.deepEqual(Object.keys(FEATURE_SCENES).sort(), [...expected].sort())
  const R = { ...createFakeReact(), useId: () => 'demo-id', useLayoutEffect() {} }
  const ui = createBasicPrimitives(R)
  const GeneralTab = createGeneralTab(R, ui, {})
  for (const locale of ['zh', 'en']) {
    const cleanup = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale }) } })
    const buttons = []
    const texts = []
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit)
      if (typeof node === 'string') return texts.push(node)
      if (!node?.children) return
      if (typeof node.type === 'function') {
        return visit(node.type({ ...node.props, children: node.children }))
      }
      if (node.props['data-tweakeroo-demo']) buttons.push(node)
      assert.ok(!node.props['data-tweakeroo-popover'])
      visit(node.children)
    }
    try {
      visit(GeneralTab({ state: {}, disclose: id => ({ id, open: false }) }))
      assert.deepEqual(buttons.map(node => node.props['data-tweakeroo-demo']), expected)
      for (const button of buttons) {
        const id = button.props['data-tweakeroo-demo']
        const item = SETTINGS_SEARCH_INDEX.find(row => row.id === id)
        const summary = t(`demo.${id}`)
        assert.equal(button.type, 'button')
        assert.equal(button.props['aria-expanded'], false)
        assert.ok(button.props['aria-label'].includes(t(item.titleKey)))
        assert.ok(texts.includes(summary))
        assert.ok(filterSettingsSearch(summary, t).some(row => row.id === id && row.desc === summary))
        assert.ok(filterSettingsSearch(t(item.descKey), t).some(row => row.id === id))
        assert.notEqual(summary, `demo.${id}`)
        assert.ok(summary.length < t(item.descKey).length)
        assert.ok(!texts.includes(t(item.descKey)))
      }
    } finally {
      cleanup()
    }
  }
})

test('demo placement flips, clamps horizontally, and limits height without covering the trigger', () => {
  for (const [vw, vh] of [[390, 844], [375, 667], [844, 390], [1440, 900]]) {
    const width = Math.min(382, vw - 20)
    for (const left of [16, vw / 2 - 12, vw - 40]) {
      for (const top of [10, vh / 2 - 12, vh - 34]) {
        const anchor = { left, top, width: 24, bottom: top + 24 }
        const box = featureDemoPlacement(anchor, width, 310, vw, vh)
        const bottom = box.top + Math.min(310, box.maxHeight)
        assert.ok(box.left >= 10 && box.left + width <= vw - 10)
        assert.ok(box.top >= 10 && bottom <= vh - 10)
        assert.ok(box.up ? bottom <= top - 10 : box.top >= anchor.bottom + 10)
        assert.equal(box.left + box.pointer, left + 12)
      }
    }
  }
})

function makeDemoHost() {
  const doc = new EventTarget()
  const motion = Object.assign(new EventTarget(), { matches: false })
  let tick = null
  doc.defaultView = Object.assign(new EventTarget(), {
    requestAnimationFrame(fn) { assert.equal(tick, null); tick = fn; return 1 },
    cancelAnimationFrame() { tick = null },
    matchMedia() { return motion },
  })
  doc.createElement = doc.createElementNS = () => ({
    style: {}, ownerDocument: doc, children: [], setAttribute() {},
    appendChild(el) { this.children.push(el); el.parent = this; return el },
    get firstElementChild() { return this.children[0] },
    remove() { this.parent.children = this.parent.children.filter(el => el !== this) },
  })
  const host = doc.createElement()
  host.clientWidth = 270
  const step = time => { const cb = tick; tick = null; cb(time) }
  return { doc, host, step, motion, pending: () => tick }
}

test('attachment previews turn inline references into separate cards before showing the compact layout', () => {
  for (const english of [false, true]) {
    const { host, step, pending } = makeDemoHost()
    const dispose = mountFeatureDemo(host, 'attach-cards', english)
    const [draft, rail] = host.firstElementChild.firstElementChild.children
    const [prompt, refs] = draft.children
    const names = english ? ['Report.ppt', 'Sales.csv'] : ['报告.ppt', '销售.csv']
    const originalPrompt = prompt.textContent
    step(0)
    assert.deepEqual(refs.children.map(el => el.textContent), names.map(name => `@${name}`))
    assert.equal(refs.style.opacity, '1')
    assert.equal(rail.style.opacity, '0')
    step(900)
    assert.equal(refs.style.opacity, '0')
    assert.equal(rail.style.opacity, '1')
    assert.deepEqual(rail.children.map(card => card.children[1].textContent), names)
    assert.equal(rail.firstElementChild.style.height, '112px')
    step(2000)
    assert.equal(rail.firstElementChild.style.height, '56px')
    assert.equal(rail.style.opacity, '1')
    assert.equal(refs.style.opacity, '0')
    assert.equal(prompt.textContent, originalPrompt)
    step(2500)
    assert.equal(refs.style.opacity, '1')
    assert.equal(rail.style.opacity, '0')
    dispose()
    assert.equal(pending(), null)
    assert.equal(host.children.length, 0)
  }
})

test('offline scene clock loops at 2.5s, suspends while hidden, stops for reduced motion and releases listeners', () => {
  const { host, doc, step, motion, pending } = makeDemoHost()
  const dispose = mountFeatureDemo(host, 'lan-access', false)
  const stage = host.firstElementChild
  assert.equal(stage.style.transform, 'scale(0.75)')
  const phone = stage.firstElementChild.children[1]
  step(0); step(2000)
  assert.equal(phone.style.opacity, '1')
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(pending(), null)
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'))
  step(10000); assert.equal(phone.style.opacity, '1')
  step(10500); assert.equal(phone.style.opacity, '0')
  dispose(); dispose()
  assert.equal(pending(), null); assert.equal(host.children.length, 0)
  motion.matches = true
  const finish = mountFeatureDemo(host, 'lan-access', true)
  step(1); step(2501)
  assert.equal(pending(), null)
  assert.equal(host.firstElementChild.firstElementChild.children[1].style.opacity, '1')
  finish()
  doc.dispatchEvent(new Event('visibilitychange')); motion.dispatchEvent(new Event('change'))
  assert.equal(host.children.length, 0); assert.equal(pending(), null)
})
