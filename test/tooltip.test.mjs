import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact } from './helpers.mjs'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createGeneralTab } from '../src/client/ui/tabs/GeneralTab.js'
import { SETTINGS_SEARCH_INDEX, filterSettingsSearch } from '../src/client/ui/SettingsApp.js'
import { featureDemoPlacement } from '../src/client/ui/demos/tooltip.js'
import { FEATURE_SCENES, mountFeatureDemo } from '../src/client/ui/demos/player.js'
import { WORKSPACE_PIN_IDLE, WORKSPACE_PIN_HOVER, workspacePinSvg } from '../src/client/features/workspace/pin-ui.js'
import { bindLocale, t } from '../src/client/core/i18n.js'

test('every General root has one demo in both languages; child rows have none', () => {
  const expected = SETTINGS_SEARCH_INDEX.filter(item => item.tab === 'general' && !item.group).map(item => item.id).sort()
  assert.equal(expected.length, 27)
  assert.deepEqual(Object.keys(FEATURE_SCENES).sort(), [...expected, 'taskbar-badge'].sort())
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
      visit(GeneralTab({ state: { connectorMonitor: true }, hasConnectors: false, disclose: id => ({ id, open: false }) }))
      assert.ok(!texts.includes(t('general.connectorMonitor.title')))
      assert.deepEqual(buttons.map(node => node.props['data-tweakeroo-demo']).sort(), expected.filter(id => id !== 'connector-monitor'))
      buttons.length = texts.length = 0
      visit(GeneralTab({ state: {}, hasConnectors: true, disclose: id => ({ id, open: false }) }))
      assert.deepEqual(buttons.map(node => node.props['data-tweakeroo-demo']).sort(), expected)
      for (const button of buttons) {
        const id = button.props['data-tweakeroo-demo']
        const item = SETTINGS_SEARCH_INDEX.find(row => row.id === id)
        const summary = t(`demo.${id}`)
        assert.equal(button.type, 'button')
        assert.equal(button.props['aria-expanded'], false)
        assert.ok(button.props['aria-label'].includes(t(item.titleKey)))
        if (id === 'selection-followup' || id === 'followup-suggestions') {
          assert.ok(texts.includes(t(id === 'selection-followup' ? 'selection.cost' : 'followups.cost')))
        } else if (id !== 'instructions') {
          assert.ok(texts.includes(summary))
          assert.ok(summary.length < t(item.descKey).length)
          assert.ok(!texts.includes(t(item.descKey)))
        }
        assert.ok(filterSettingsSearch(summary, t).some(row => row.id === id && row.desc === summary))
        assert.ok(filterSettingsSearch(t(item.descKey), t).some(row => row.id === id))
        assert.notEqual(summary, `demo.${id}`)
      }
      texts.length = 0
      visit(GeneralTab({ state: { suggestionOptions: { mode: 'cache' }, selectionOptions: { mode: 'cache' } }, disclose: id => ({ id, open: false }) }))
      assert.equal(texts.filter(s => s === t('followups.warning')).length, 2)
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
    append(...nodes) { nodes.forEach(node => this.appendChild(node)) },
    replaceChildren(...nodes) { this.children = []; this.append(...nodes) },
    get firstElementChild() { return this.children[0] },
    remove() { this.parent.children = this.parent.children.filter(el => el !== this) },
  })
  const host = doc.createElement()
  host.clientWidth = 270
  const step = time => { const cb = tick; tick = null; cb(time) }
  return { doc, host, step, motion, pending: () => tick }
}

test('new General scenes animate offline, rewind cleanly and leave a legible reduced-motion result', t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('offline preview must not access the network'))
  const cases = [
    ['quick-attach', '销售数据.csv', 'Sales.csv'],
    ['smart-list', '运行测试', 'Run tests'],
    ['cache-hit', '96.35%', '96.35%'],
    ['archive-delete', '永久删除', 'Delete permanently'],
    ['connector-monitor', '已连接 · 12 个工具', 'Connected · 12 tools'],
    ['session-find', '2/2', '2/2'],
    ['enter-newline', '再运行测试', 'Then run tests'],
    ['time-context', '未注入时间信息', 'No date included'],
    ['session-search', '界面草图', 'UI mockups'],
    ['selection-followup', '存活时间', 'how long a cache entry lasts'],
    ['followup-suggestions', '给我一个示例', 'Show an example'],
    ['instructions', '已保存', 'Saved'],
    ['archive-cleaner', '已清理 1 个归档', '1 archive removed'],
    ['taskbar-badge', '等待权限批准', 'Approval needed'],
    ['model-groups', '★', '★'],
  ]
  function visible(node) {
    if (node.style.opacity === '0') return ''
    return [node.style.opacity, node.style.transform, node.textContent, ...node.children.map(visible)].join(' ')
  }
  for (const [id, zh, en] of cases) for (const english of [false, true]) {
    const { host, step, motion, pending } = makeDemoHost()
    const stop = mountFeatureDemo(host, id, english)
    step(0)
    const before = visible(host)
    if (id === 'archive-delete') {
      assert.ok(before.includes(english ? 'Unarchive' : '取消归档'))
      assert.ok(!before.includes(english ? en : zh))
    }
    step(1250)
    assert.notEqual(visible(host), before, id)
    step(2250)
    const result = visible(host)
    assert.ok(result.includes(english ? en : zh), `${id}: ${result}`)
    assert.notEqual(result, before, id)
    step(2500)
    assert.equal(visible(host), before, id)
    stop()
    motion.matches = true
    const finish = mountFeatureDemo(host, id, english)
    step(0); step(2500)
    assert.equal(visible(host), result, id)
    assert.equal(pending(), null)
    finish()
    assert.equal(host.children.length, 0)
  }
})

test('only the hovered or pinned workspace shows a pin, including reorder and replay', () => {
  const { doc, host, step } = makeDemoHost()
  doc.getElementById = id => ['dsw-icon-pin-outline-regular', 'dsw-icon-pin-fill-regular'].includes(id)
  const stop = mountFeatureDemo(host, 'folder-pin', false)
  const groups = host.firstElementChild.firstElementChild.children
  const pins = groups.map(group => group.firstElementChild.children.at(-1))
  assert.equal(pins.length, 5)
  const idle = () => {
    for (const pin of pins) {
      assert.equal(pin.style.opacity, '0')
      assert.equal(pin.style.color, WORKSPACE_PIN_IDLE)
      assert.match(pin.innerHTML, /href="#dsw-icon-pin-outline-regular"/)
    }
  }
  step(0); idle()
  const actions = groups[3].firstElementChild.children.at(-2)
  assert.equal(actions.style.display, 'none')
  step(500) // Pointer inside the row but still outside the pin.
  assert.equal(actions.style.display, 'grid')
  assert.equal(pins[3].style.opacity, '1')
  assert.equal(pins[3].style.color, WORKSPACE_PIN_IDLE)
  step(850)
  assert.deepEqual(pins.map(pin => pin.style.opacity), ['0', '0', '0', '1', '0'])
  assert.equal(pins[3].style.color, WORKSPACE_PIN_HOVER)
  assert.equal(pins[2].style.color, WORKSPACE_PIN_IDLE)
  step(1000)
  assert.match(pins[3].innerHTML, /href="#dsw-icon-pin-fill-regular"/)
  step(1600)
  assert.equal(actions.style.display, 'none')
  assert.deepEqual(pins.map(pin => pin.style.opacity), ['0', '0', '0', '1', '0'])
  assert.equal(groups[3].style.transform, 'translateY(-96px)')
  assert.equal(pins[3].style.color, WORKSPACE_PIN_IDLE)
  assert.match(pins[3].innerHTML, /href="#dsw-icon-pin-fill-regular"/)
  step(2500); idle()
  stop()
  assert.match(workspacePinSvg(false), /<path /)
  assert.notEqual(workspacePinSvg(true), workspacePinSvg(false))
})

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
