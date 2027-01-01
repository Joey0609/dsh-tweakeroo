import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact } from './helpers.mjs'
import { createBasicPrimitives } from '../src/client/ui/primitives/controls.js'
import { createGeneralTab } from '../src/client/ui/tabs/GeneralTab.js'
import { createContextRulesTab } from '../src/client/ui/tabs/ContextRulesTab.js'
import { createSettingsPanel, SETTINGS_SEARCH_INDEX, filterSettingsSearch } from '../src/client/ui/SettingsApp.js'
import { createFeatureDemoButton, featureDemoPlacement } from '../src/client/ui/demos/tooltip.js'
import { FEATURE_SCENES, mountFeatureDemo } from '../src/client/ui/demos/player.js'
import { WORKSPACE_PIN_IDLE, WORKSPACE_PIN_HOVER, workspacePinSvg } from '../src/client/features/workspace/pin-ui.js'
import { workspaceEmojiAddPath, workspaceEmojiChoices } from '../src/client/features/workspace/appearance.js'
import { bindLocale, t } from '../src/client/core/i18n.js'

test('General roots and Context preferences have localized demos; child rows have none', () => {
  const expected = SETTINGS_SEARCH_INDEX.filter(item => item.tab === 'general' && !item.group).map(item => item.id).sort()
  const context = ['context-panel', 'time-context']
  assert.equal(expected.length, 31)
  assert.ok(!expected.includes('session-search'))
  for (const id of context) assert.deepEqual(SETTINGS_SEARCH_INDEX.filter(item => item.id === id).map(item => item.tab), ['context'])
  assert.deepEqual(Object.keys(FEATURE_SCENES).sort(), [...expected, 'taskbar-badge', ...context].sort())
  const R = { ...createFakeReact(), useId: () => 'demo-id', useLayoutEffect() {} }
  const ui = createBasicPrimitives(R)
  const GeneralTab = createGeneralTab(R, ui, {})
  const ContextTab = createContextRulesTab(R, ui, {})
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
      assert.notEqual(node.type, 'style', 'switching back to General must not reinsert document styles')
      if (node.props['data-tweakeroo-demo']) buttons.push(node)
      assert.ok(!node.props['data-tweakeroo-popover'])
      visit(node.children)
    }
    try {
      visit(GeneralTab({ state: { connectorMonitor: true }, hasConnectors: false, disclose: id => ({ id, open: false }) }))
      assert.ok(!texts.includes(t('general.connectorMonitor.title')))
      assert.deepEqual(buttons.map(node => node.props['data-tweakeroo-demo']).sort(), expected.filter(id => id !== 'connector-monitor'))
      assert.ok(filterSettingsSearch('ctrl+f', t).some(row => row.id === 'session-find'))
      buttons.length = texts.length = 0
      visit(ContextTab({ state: { contextPanel: false } }))
      assert.deepEqual(buttons.map(node => node.props['data-tweakeroo-demo']), context)
      assert.ok(!texts.includes(t('demo.context-panel')), 'keep the panel preference on one line')
      for (const button of buttons) {
        const id = button.props['data-tweakeroo-demo']
        const summary = t(`demo.${id}`)
        assert.notEqual(summary, `demo.${id}`)
        const hit = filterSettingsSearch(summary, t).find(row => row.id === id)
        assert.equal(hit?.tab, 'context')
        assert.equal(button.props['aria-label'], t('demo.label', { title: hit.title }))
        assert.equal(button.props['aria-expanded'], false)
      }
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

test('native full-access confirmation hides the complete legacy setting and search entry', tctx => {
  const R = { ...createFakeReact(), useId: () => 'demo-id', useLayoutEffect() {} }
  const ui = createBasicPrimitives(R)
  const oldHost = {}
  const newHost = { permissionModes: {} }
  const render = ctx => createGeneralTab(R, ui, {}, undefined, ctx)({
    state: {}, hasConnectors: true, disclose: id => ({ id, open: false }),
  }).children[0].children.filter(Boolean)
  const oldRows = render(oldHost)
  const newRows = render(newHost)
  const oldIndex = oldRows.findIndex(row => row.props.demoId === 'full-access')
  assert.ok(oldIndex > 0)
  assert.equal(oldRows[oldIndex].props.control.type, ui.ToggleSwitch)
  assert.equal(oldRows[oldIndex - 1].type, ui.Divider)
  assert.equal(oldRows[oldIndex + 1].type, ui.Divider)
  assert.deepEqual(newRows.map(row => [row.type, row.props.demoId]),
    oldRows.filter((_, i) => i !== oldIndex && i !== oldIndex - 1).map(row => [row.type, row.props.demoId]))

  const originalReact = globalThis.React
  tctx.after(() => {
    if (originalReact === undefined) delete globalThis.React
    else globalThis.React = originalReact
  })
  function searchPanel(ctx, query) {
    globalThis.React = { ...R, useState: init => R.useState(init === '' ? query : init) }
    const panel = createSettingsPanel({ getSnapshot: () => ({}) }, undefined, ctx)()
    const keys = []
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!node?.children) return
      if (node.type === 'button' && node.props.key) keys.push(node.props.key)
      visit(node.children)
    }
    visit(panel)
    return keys
  }
  for (const locale of ['zh', 'en']) {
    const cleanup = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale }) } })
    try {
      for (const term of ['general.fullAccess.title', 'general.fullAccess.desc', 'demo.full-access']) {
        const query = t(term)
        assert.ok(filterSettingsSearch(query, t, true, false).some(row => row.id === 'full-access'))
        assert.ok(!filterSettingsSearch(query, t, true, true).some(row => row.id === 'full-access'))
      }
      assert.ok(searchPanel(oldHost, t('general.fullAccess.title')).includes('full-access'))
      assert.ok(!searchPanel(newHost, t('general.fullAccess.title')).includes('full-access'))
      assert.ok(filterSettingsSearch(t('general.cacheHit.title'), t, true, true).some(row => row.id === 'cache-hit'))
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
  let writes = 0
  doc.defaultView = Object.assign(new EventTarget(), {
    requestAnimationFrame(fn) { assert.equal(tick, null); tick = fn; return 1 },
    cancelAnimationFrame() { tick = null },
    matchMedia() { return motion },
  })
  doc.createElement = doc.createElementNS = () => ({
    style: {}, ownerDocument: doc, children: [], setAttribute() {},
    get textContent() { return this.text ?? '' },
    set textContent(value) { this.text = value; writes++ },
    appendChild(el) { this.children.push(el); el.parent = this; return el },
    append(...nodes) { nodes.forEach(node => this.appendChild(node)) },
    replaceChildren(...nodes) { this.children = []; this.append(...nodes) },
    get firstElementChild() { return this.children[0] },
    remove() { this.parent.children = this.parent.children.filter(el => el !== this) },
  })
  const host = doc.createElement()
  host.clientWidth = 270
  const step = time => { const cb = tick; tick = null; cb(time) }
  return { doc, host, step, motion, pending: () => tick, textWrites: () => writes }
}

test('demo opens with a complete stage and no synchronous geometry reads; first layout positions and scales it', () => {
  const { doc, host, step, pending } = makeDemoHost()
  const win = doc.defaultView
  const observers = new Map()
  win.ResizeObserver = win.IntersectionObserver = class {
    constructor(fn) { this.fn = fn }
    observe(node) { observers.set(node, this.fn) }
    disconnect() { for (const [node, fn] of observers) if (fn === this.fn) observers.delete(node) }
  }
  doc.documentElement = { clientWidth: 312 }
  win.innerHeight = 700
  let effect, animations = 0, measures = 0
  const R = { ...createFakeReact(), useId: () => 'preview', useState: () => [true, () => {}], useLayoutEffect(fn) { effect = fn } }
  const [trigger, tip] = createFeatureDemoButton(R)({ id: 'message-timestamp', title: 'Time', description: 'Time' }).children
  const button = trigger.props.ref.current = doc.createElement()
  button.getBoundingClientRect = () => { measures++; return { left: 92, top: 310, bottom: 334, width: 24 } }
  const panel = tip.props.ref.current = doc.createElement()
  const content = host.parentElement = doc.createElement()
  const description = content.lastElementChild = doc.createElement()
  tip.children[1].children[0].props.ref.current = host
  panel.append(doc.createElement(), content)
  panel.offsetWidth = 292
  content.scrollHeight = 210
  panel.style = { ...tip.props.style }
  Object.defineProperty(host, 'clientWidth', { get() { assert.fail('use the observed viewport width') } })
  const create = doc.createElement
  doc.createElement = () => Object.assign(create(), { attachShadow() { return this.shadowRoot = create() } })
  let shown = false
  panel.showPopover = () => {
    assert.equal(host.children.length, 1)
    assert.equal(host.firstElementChild.shadowRoot.children[1].children[1].textContent, '22:06')
    shown = true
  }
  panel.animate = () => { animations++ }
  const stop = effect()
  assert.ok(shown)
  assert.equal(measures, 0)
  assert.equal(animations, 0)
  win.dispatchEvent(new Event('resize'))
  observers.get(host)([{ target: host, contentRect: { width: 0 } }])
  assert.equal(measures, 0)
  assert.equal(pending(), null, 'opening layout must not advance the clock')
  assert.equal(observers.get(description), observers.get(host))
  observers.get(host)([{ target: description, contentRect: { width: 262 } }, { target: host, contentRect: { width: 270 } }])
  const pointer = host.firstElementChild.shadowRoot.firstElementChild
  const initial = pointer.style
  pointer.style = new Proxy(initial, { set() { assert.fail('do not redraw frame zero') } })
  step(100)
  pointer.style = initial
  assert.equal(measures, 1)
  assert.equal(panel.style.top, '88px')
  assert.equal(panel.style.opacity, '1')
  assert.equal(host.firstElementChild.style.transform, 'scale(0.75)')
  observers.get(description)([{ target: description, contentRect: { width: 262 } }])
  assert.equal(host.firstElementChild.style.transform, 'scale(0.75)')
  observers.get(host)([{ target: host, contentRect: { width: 360 } }])
  assert.equal(host.firstElementChild.style.transform, '')
  assert.equal(animations, 1)
  stop()
  assert.equal(observers.size, 0)
  assert.equal(pending(), null)
  assert.equal(host.children.length, 0)

  const closeEarly = effect()
  const onLayout = observers.get(host)
  closeEarly()
  onLayout([{ target: host, contentRect: { width: 270 } }])
  assert.equal(pending(), null, 'closing before layout cannot restart the clock')
  assert.equal(animations, 1)
  panel.showPopover = () => { throw new Error('closed while opening') }
  assert.throws(effect, /closed while opening/)
  assert.equal(observers.size, 0)
  assert.equal(host.children.length, 0)
})

test('only the context preview gets a taller stage and its pointer tracks the dock after resize', () => {
  const { host, step, pending, motion } = makeDemoHost()
  host.style.minHeight = '80px'
  const stop = mountFeatureDemo(host, 'context-panel', true)
  const stage = host.firstElementChild
  const pointer = stage.firstElementChild
  assert.equal(stage.style.width, '100%')
  assert.ok(!stage.style.transform, 'do not shrink the small legend text')
  assert.equal(stage.style.height, '288px')
  assert.equal(host.style.minHeight, stage.style.height)
  step(0)
  step(4400 * .17)
  assert.equal(pointer.style.transform, 'translate3d(217px,265px,0)')
  step(4400 * .2)
  const [composer, , panel] = stage.children[1].children
  const grid = panel.children.at(-1)
  assert.equal(grid.children.length, 8 * 4)
  assert.match(grid.style.cssText, /gap:4px 6px;grid-auto-rows:18px/)
  assert.equal(composer.style.opacity, '0', 'the two sets of text must not overlap at mid-entry')
  step(4400 * .3)
  const held = panel.style
  panel.style = new Proxy(held, { set() { assert.fail('do not repaint the held report') } })
  step(4400 * .7)
  panel.style = held
  host.clientWidth = 360
  host.ownerDocument.defaultView.dispatchEvent(new Event('resize'))
  step(4400 * .88)
  assert.equal(pointer.style.transform, 'translate3d(307px,265px,0)')
  motion.matches = true
  motion.dispatchEvent(new Event('change'))
  assert.equal(pointer.style.opacity, '0')
  assert.equal(pending(), null)
  stop()
  assert.equal(host.style.minHeight, '80px')
  const stopTime = mountFeatureDemo(host, 'time-context', true)
  assert.match(host.firstElementChild.style.cssText, /height:180px/)
  assert.equal(host.style.minHeight, '80px')
  stopTime()
})

test('a full 60 Hz loop keeps clock and meter text stable; other labels only change at transitions', () => {
  for (const [id, expected, frames = 150] of [['context-panel', 0, 264], ['message-timestamp', 0], ['cache-hit', 2], ['full-access', 2], ['model-groups', 4], ['session-find', 6], ['taskbar-badge', 2]]) {
    const { host, step, textWrites } = makeDemoHost()
    const stop = mountFeatureDemo(host, id, false)
    const initial = textWrites()
    for (let frame = 0; frame <= frames; frame++) step(frame * 1000 / 60)
    assert.equal(textWrites() - initial, expected, id)
    stop()
  }
})

test('new General scenes animate offline, rewind cleanly and leave a legible reduced-motion result', t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('offline preview must not access the network'))
  const cases = [
    ['workspace-colors', '展开其余 31 个会话', 'Show 31 more sessions', .9],
    ['active-session-highlight', '检查侧边栏改动', 'Review sidebar changes'],
    ['workspace-icons', '💼', '💼', .9],
    ['prompt-stash', '已暂存 1 条提示词', '1 stashed prompt', .6],
    ['composer-fullscreen', '3. 汇总失败原因', '3. Summarize failures', .6],
    ['message-timestamp', '22:06', '22:06'],
    ['quick-attach', '销售数据.csv', 'Sales.csv'],
    ['smart-list', '运行测试', 'Run tests'],
    ['cache-hit', '96.35%', '96.35%'],
    ['archive-delete', '永久删除', 'Delete permanently'],
    ['connector-monitor', '已连接 · 12 个工具', 'Connected · 12 tools'],
    ['session-find', '2/2', '2/2'],
    ['enter-newline', '再运行测试', 'Then run tests'],
    ['context-panel', '技能注入', 'Skill Injections', .6],
    ['time-context', '未注入时间信息', 'No date included'],
    ['selection-followup', '存活时间', 'how long a cache entry lasts'],
    ['followup-suggestions', '给我一个示例', 'Show an example'],
    ['instructions', '已保存', 'Saved'],
    ['archive-cleaner', '已清理 1 个归档', '1 archive removed'],
    ['taskbar-badge', '等待权限批准', 'Approval needed'],
    ['model-groups', '★', '★'],
  ]
  function visible(node) {
    if (node.style.opacity === '0') return ''
    return [node.style.opacity, node.style.transform, node.style.background, node.style.height, node.textContent, ...node.children.map(visible)].join(' ')
  }
  for (const [id, zh, en, still] of cases) for (const english of [false, true]) {
    const duration = still ? 4400 : 2500
    const { host, step, motion, pending } = makeDemoHost()
    const plusPaths = []
    if (id === 'workspace-icons') {
      const create = host.ownerDocument.createElementNS
      host.ownerDocument.createElementNS = (ns, tag) => {
        const el = create(ns, tag)
        if (tag === 'path') el.setAttribute = (key, value) => {
          if (key === 'd' && value === workspaceEmojiAddPath) plusPaths.push(el)
        }
        return el
      }
    }
    const stop = mountFeatureDemo(host, id, english)
    step(0)
    const before = visible(host)
    if (id === 'archive-delete') {
      assert.ok(before.includes(english ? 'Unarchive' : '取消归档'))
      assert.ok(!before.includes(english ? en : zh))
    }
    step(duration / 2)
    if (id === 'workspace-colors') assert.ok(visible(host).includes(english ? 'Background color' : '背景颜色'))
    if (id === 'workspace-icons') {
      const grid = plusPaths[0].parent.parent.parent
      assert.equal(plusPaths.length, 8)
      assert.deepEqual(grid.children.slice(-16, -8).map(el => el.textContent), workspaceEmojiChoices)
      plusPaths.forEach((path, i) => assert.equal(grid.children.at(i - 8), path.parent.parent))
      assert.doesNotMatch(visible(host), /Custom emoji|自定义 Emoji/)
    }
    if (id === 'message-timestamp') assert.ok(visible(host).includes('22:06:18'))
    assert.notEqual(visible(host), before, id)
    step(duration * (still ?? .9))
    const result = visible(host)
    if (id === 'message-timestamp') assert.ok(!result.includes('22:06:18'))
    if (id === 'context-panel') {
      assert.match(before, /61%/)
      assert.doesNotMatch(before, /tok/)
      assert.ok(result.includes(english ? 'Context: 61.3% used' : '上下文已用 61.3%'))
      assert.match(result, /≈78,464 \/ 128,000 tok/)
      assert.deepEqual(result.match(/≈[\d,]+ tok/g), ['≈6,200 tok', '≈12,400 tok', '≈4,700 tok', '≈9,400 tok',
        '≈2,400 tok', '≈15,700 tok', '≈27,664 tok', '≈49,536 tok'])
      assert.match(result, /38\.7%\s+≈49,536 tok/)
    }
    assert.ok(result.includes(english ? en : zh), `${id}: ${result}`)
    assert.notEqual(result, before, id)
    if (id === 'prompt-stash') {
      assert.ok(result.includes(english ? 'Restore' : '恢复'))
      step(duration * .95)
      assert.ok(visible(host).includes(english ? 'Review changes and run tests' : '检查改动并运行测试'))
    }
    step(duration)
    assert.equal(visible(host), before, id)
    stop()
    motion.matches = true
    const finish = mountFeatureDemo(host, id, english)
    if (still != null) assert.equal(pending(), null, 'static previews do not need an animation frame')
    else { step(0); step(duration) }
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

test('native generation hides archive-delete and Enter swap rows, dividers, search and demos but keeps resize', tctx => {
  const R = { ...createFakeReact(), useId: () => 'demo-id', useLayoutEffect() {} }
  const ui = createBasicPrimitives(R)
  const oldHost = {}
  const newHost = { workspaces: { deleteSession() {}, list: { getSnapshot: () => ({ capabilities: { sessionDelete: false } }) } } }
  const render = ctx => createGeneralTab(R, ui, {}, undefined, ctx)({
    state: { archiveDelete: true, enterForNewline: true, composerFullscreen: true },
    hasConnectors: true, disclose: id => ({ id, open: false }),
  }).children[0].children.filter(Boolean)
  const oldRows = render(oldHost)
  const indices = ['archive-delete', 'enter-newline'].map(id => oldRows.findIndex(row => row.props.demoId === id))
  for (const i of indices) assert.equal(oldRows[i - 1].type, ui.Divider)
  const newRows = render(newHost)
  assert.deepEqual(newRows.map(row => [row.type, row.props.demoId]),
    oldRows.filter((_, i) => !indices.includes(i) && !indices.includes(i+1)).map(row => [row.type, row.props.demoId]))
  assert.ok(newRows.some(row => row.props.demoId === 'composer-fullscreen'))
  const previous = globalThis.React
  tctx.after(() => { if (previous === undefined) delete globalThis.React; else globalThis.React = previous })
  function searchPanel(ctx, query) {
    globalThis.React = { ...R, useState: init => R.useState(init === '' ? query : init) }
    const panel = createSettingsPanel({ getSnapshot: () => ({}) }, undefined, ctx)()
    const keys = []
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!node?.children) return
      if (node.type === 'button' && node.props.key) keys.push(node.props.key)
      visit(node.children)
    }
    visit(panel)
    return keys
  }
  for (const locale of ['zh', 'en']) {
    const cleanup = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale }) } })
    try {
      for (const [id, key] of [['archive-delete','archiveDelete'], ['enter-newline','enterForNewline']]) {
        for (const term of [`general.${key}.title`, `general.${key}.desc`, `demo.${id}`]) {
          const query = t(term)
          assert.ok(filterSettingsSearch(query, t, true, false, false).some(row => row.id === id))
          assert.ok(!filterSettingsSearch(query, t, true, false, true).some(row => row.id === id))
          assert.ok(searchPanel(oldHost, query).includes(id))
          assert.ok(!searchPanel(newHost, query).includes(id))
        }
      }
      assert.ok(searchPanel(newHost, t('general.composerFullscreen.title')).includes('composer-fullscreen'))
    } finally { cleanup() }
  }
})
