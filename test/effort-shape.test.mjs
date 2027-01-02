import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EFFORT_SLIDER_SETTINGS,
  EFFORT_KNOB_SHAPES,
  buildStarfieldWidget,
  createEffortPainter,
  createEffortSliderStore,
  effortGripOffset,
  effortIndexFromRatio,
  effortPointerIndex,
  effortPointerRatio,
  effortSliderCss,
  installEffortSliderEngine,
  isPersistentEffort,
  parseEffortSliderSettings,
  resolvePersistentToggleTarget,
  splitPersistentEffort,
  syncPersistentTriggerElements,
} from '../src/client/features/composer/effort-slider.js'
import {
  effortShapeFrame, effortShapeKeyIndex,
} from '../src/client/ui/primitives/EffortShapeSlider.js'
import { createEffectsScene } from '../src/client/ui/demos/effects.js'
import { createFakeReact } from './helpers.mjs'

function createFakeDom() {
  class FakeEl {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase()
      this.ownerDocument = doc
      this.attrs = new Map()
      this.children = []
      this.parentElement = null
      this.hidden = false
      this.title = ''
      this.type = ''
      this._text = ''
      this._listeners = new Map()
      this.style = {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, String(v)) },
        removeProperty(k) { this._props.delete(k) },
        getPropertyValue(k) { return this._props.get(k) || '' },
      }
      this.classList = {
        contains: (c) => String(this.className || '').split(/\s+/).includes(c),
        add: (c) => {
          const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          set.add(c)
          this.className = [...set].join(' ')
        },
      }
    }
    get className() { return this.attrs.get('class') || '' }
    set className(v) { this.attrs.set('class', String(v)) }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === doc.body || cur === doc.head) return true
        cur = cur.parentElement
      }
      return false
    }
    get textContent() {
      if (this.children.length === 0) return this._text
      return this.children.map((c) => c.textContent).join('')
    }
    set textContent(v) { this._text = String(v); this.children = [] }
    get nextElementSibling() {
      if (!this.parentElement) return null
      const siblings = this.parentElement.children
      const idx = siblings.indexOf(this)
      return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)) }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null }
    hasAttribute(k) { return this.attrs.has(k) }
    removeAttribute(k) { this.attrs.delete(k) }
    appendChild(child) {
      if (child.parentElement) child.remove()
      child.parentElement = this
      this.children.push(child)
      return child
    }
    insertBefore(child, ref) {
      if (child.parentElement) child.remove()
      child.parentElement = this
      const idx = ref ? this.children.indexOf(ref) : -1
      if (idx >= 0) this.children.splice(idx, 0, child)
      else this.children.push(child)
      return child
    }
    insertAdjacentElement(pos, el) {
      if (pos === 'afterend' && this.parentElement) {
        if (el.parentElement) el.remove()
        el.parentElement = this.parentElement
        const idx = this.parentElement.children.indexOf(this)
        this.parentElement.children.splice(idx + 1, 0, el)
      }
      return el
    }
    remove() {
      if (!this.parentElement) return
      const idx = this.parentElement.children.indexOf(this)
      if (idx >= 0) this.parentElement.children.splice(idx, 1)
      this.parentElement = null
    }
    closest(sel) {
      let cur = this
      while (cur) {
        if (matchesSimple(cur, sel)) return cur
        cur = cur.parentElement
      }
      return null
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set())
      this._listeners.get(type).add(fn)
    }
    removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn) }
    dispatchEvent(ev) {
      let cur = this
      let stopped = false
      const origStop = ev.stopPropagation?.bind(ev)
      ev.stopPropagation = () => { stopped = true; origStop?.() }
      while (cur) {
        for (const fn of [...(cur._listeners.get(ev.type) || [])]) fn(ev)
        if (stopped || !ev.bubbles) break
        cur = cur.parentElement
      }
      return true
    }
    querySelectorAll(selector) { return queryTree(this, selector) }
    querySelector(selector) { return queryTree(this, selector)[0] || null }
  }

  function matchesSimple(el, part) {
    const p = part.trim()
    if (!p) return false
    const attrMatches = [...p.matchAll(/\[([^\]=*]+)(?:(\*?=)"([^"]*)")?\]/g)]
    const stripped = p.replace(/\[[^\]]+\]/g, '')
    const dotParts = stripped.split('.')
    const tag = dotParts[0]
    const classes = dotParts.slice(1).filter(Boolean)
    if (tag && el.tagName !== tag.toUpperCase()) return false
    for (const c of classes) {
      if (!el.classList.contains(c)) return false
    }
    for (const [, name, op, val] of attrMatches) {
      const actual = name === 'class' ? el.className : el.getAttribute(name)
      if (!op) { if (actual === null) return false }
      else if (op === '=') { if (actual !== val) return false }
      else if (op === '*=') { if (actual === null || !actual.includes(val)) return false }
    }
    return true
  }

  function matchesCompound(el, sel) {
    const chain = sel.trim().split(/\s+/)
    if (!matchesSimple(el, chain[chain.length - 1])) return false
    let cur = el.parentElement
    for (let i = chain.length - 2; i >= 0; i--) {
      while (cur && !matchesSimple(cur, chain[i])) cur = cur.parentElement
      if (!cur) return false
      cur = cur.parentElement
    }
    return true
  }

  function queryTree(root, selector) {
    const groups = selector.split(',').map((s) => s.trim()).filter(Boolean)
    const out = []
    const walk = (node) => {
      for (const child of node.children || []) {
        if (groups.some((g) => matchesCompound(child, g))) out.push(child)
        walk(child)
      }
    }
    walk(root)
    return out
  }

  const doc = {
    head: null,
    body: null,
    createElement: (tag) => new FakeEl(tag),
    createElementNS: (_ns, tag) => new FakeEl(tag),
    _listeners: new Map(),
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set())
      this._listeners.get(type).add(fn)
    },
    removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn) },
    querySelectorAll: (sel) => [...queryTree(doc.head, sel), ...queryTree(doc.body, sel)],
    querySelector: (sel) => doc.querySelectorAll(sel)[0] || null,
  }
  doc.head = new FakeEl('head')
  doc.body = new FakeEl('body')
  return doc
}

async function withFakeDom(fn) {
  const prevDoc = globalThis.document
  const prevReact = globalThis.React
  globalThis.document = createFakeDom()
  globalThis.React = createFakeReact()
  try {
    return await fn(globalThis.document)
  } finally {
    if (prevDoc === undefined) delete globalThis.document
    else globalThis.document = prevDoc
    if (prevReact === undefined) delete globalThis.React
    else globalThis.React = prevReact
  }
}

test('the shape preview has three stops independent of the model effort list', () => {
  assert.deepEqual(EFFORT_KNOB_SHAPES, ['pill', 'circle', 'diamond'])
  for (const [ratio, expected] of [[0, 'pill'], [.249, 'pill'], [.25, 'circle'], [.749, 'circle'], [.75, 'diamond'], [1, 'diamond']]) {
    const shape = EFFORT_KNOB_SHAPES[effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio)]
    assert.equal(shape, expected)
    assert.equal(parseEffortSliderSettings(JSON.stringify({ knobShape: shape })).knobShape, expected)
  }
  assert.equal(effortIndexFromRatio(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'], 1), 6)
})

test('the full track snaps at the midpoints between centres, including at non-default zoom', () => {
  for (const scale of [1, 1.5, 2.25]) {
    const rect = { left: 43, width: 234 * scale, height: 28 * scale }
    const at = (stops, x) => effortPointerIndex(stops, rect.left + scale * x, rect)
    const grip = effortGripOffset(rect.left + 129 * scale, rect, .5)
    assert.equal(grip, 12 * scale)
    assert.equal(effortPointerRatio(rect.left + 149 * scale, rect, grip), .6)
    assert.equal(effortGripOffset(rect.left + 135 * scale, rect, .5), 0)
    for (const stops of [EFFORT_KNOB_SHAPES, ['off', 'low', 'medium', 'high', 'max'], ['low']]) {
      assert.equal(at(stops, -30), 0)
      assert.equal(at(stops, 300), stops.length - 1)
      for (let i = 1; i < stops.length; i++) {
        const midpoint = 17 + (i - .5) * 200 / (stops.length - 1)
        assert.equal(at(stops, midpoint - .1), i - 1)
        assert.equal(at(stops, midpoint), i)
        assert.equal(at(stops, midpoint + .1), i)
      }
    }
  }
})

test('all shapes overhang the 28px track by 3px per side, including the rounded diamond', () => {
  const start = effortShapeFrame(0), middle = effortShapeFrame(.5), end = effortShapeFrame(1)
  assert.equal(start.fillEdge, '0%')
  assert.equal(start.knobStyle.height, '34px')
  assert.equal(start.knobStyle.width, start.knobStyle.height)
  assert.equal(start.knobStyle.borderRadius, '10px')
  assert.equal(effortShapeFrame(.25).knobStyle.borderRadius, '13.5px')
  assert.equal(middle.fillEdge, null)
  assert.equal(middle.knobStyle.height, '34px')
  assert.equal(middle.knobStyle.width, middle.knobStyle.height)
  assert.equal(middle.knobStyle.borderRadius, '17px')
  assert.equal(effortShapeFrame(.75).knobStyle.width, '31px')
  const side = parseFloat(end.knobStyle.width), radius = parseFloat(end.knobStyle.borderRadius)
  assert.equal(end.knobStyle.width, end.knobStyle.height)
  assert.ok(Math.abs((side - 2 * radius) * Math.SQRT2 + 2 * radius - 34) < .01)
  assert.equal(end.knobStyle.transform, 'rotate(45deg)')
  assert.equal(end.fillEdge, '100%')
})

test('unfilled ticks are round and translucent; hover changes only their size', () => {
  const css = effortSliderCss()
  const tick = css.match(/\.tces-tick\{([^}]*)\}/)[1]
  assert.match(tick, /width:4px;height:4px;/)
  assert.match(tick, /border-radius:50%;corner-shape:round;/)
  assert.match(tick, /background:light-dark\(#0f11153d,#ffffff45\);/)
  assert.match(tick, /transition:transform 140ms/)
  assert.doesNotMatch(tick, /opacity:0|z-index:/)
  assert.doesNotMatch(css, /\.tces-tick\[data-side/)
  assert.match(css, /\.tces-tick\[data-hovered\]\{transform:scale\(2\)\}/)
  assert.match(css, /\.tces-knob-motion\{[^}]*z-index:1;/)
  assert.match(css, /\.tces-visuals\{[^}]*clip-path:inset\(0 calc\(100% - var\(--tces-fill-edge/)
  assert.match(css, /\.tces-ink\{opacity:1;animation:tces-charge 1000ms linear forwards/)
})

test('knob hover preserves diamond rotation and both hover effects respect reduced motion', () => {
  const css = effortSliderCss()
  assert.match(css, /\.tces-knob\{[^}]*transition:scale 150ms/)
  assert.match(css, /\.tces-knob:hover\{scale:1\.08\}/)
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.tces-tick,\.tces-knob,\.tces-persistent-btn\{transition:none/)
})

test('the joined silhouette owns the only outline and leaves the ∞ ink and hit area intact', () => {
  const css = effortSliderCss()
  assert.match(css, /\.tces-fusion\{display:none;[^}]*overflow:visible;pointer-events:none;fill:#fff;stroke:#0f11151a;stroke-width:1;filter:drop-shadow/)
  assert.match(css, /\[data-joined\] \.tces-fusion\{display:block\}/)
  assert.match(css, /\[data-joined\] \.tces-persistent-btn\{background:transparent;box-shadow:none\}/)
  assert.match(css, /\[data-joined\][^{}]* \.tces-knob\{visibility:hidden\}/)
  assert.match(css, /\[data-infinity-phase="merged"\][^{}]* \.tces-persistent-btn\{[^}]*box-shadow:inset 0 0 0 1px/)
  assert.doesNotMatch(css, /\.tces-knob-motion::before/)
})

test('charging traces from the crossing through the left loop first and keeps the ink when the rail darkens', () => {
  const css = effortSliderCss()
  assert.match(css, /@keyframes tces-charge\{90%,to\{stroke-dashoffset:0\}/)
  assert.match(css, /\[data-tweakeroo-persistent-val="hold"\]\{[^}]*animation:tces-charge-label 1000ms linear forwards/)
  assert.match(css, /\[data-infinity-phase="merged"\],\[data-persistent-active="1"\]\) \.tces-ink\{opacity:1;stroke-dashoffset:0\}/)
  assert.match(css, /prefers-reduced-motion:no-preference\)\{\.tces-energy::after\{transition:opacity 200ms ease/)
  assert.match(css, /prefers-reduced-motion:reduce[^\n]*\.tces-ink\{animation:none;stroke-dashoffset:\.5\}/)
})

test('keyboard moves by one shape, stops at endpoints, and leaves unrelated keys alone', () => {
  assert.equal(effortShapeKeyIndex(0, 'ArrowLeft'), 0)
  assert.equal(effortShapeKeyIndex(0, 'ArrowRight'), 1)
  assert.equal(effortShapeKeyIndex(1, 'ArrowUp'), 2)
  assert.equal(effortShapeKeyIndex(2, 'ArrowDown'), 1)
  assert.equal(effortShapeKeyIndex(2, 'ArrowRight'), 2)
  assert.equal(effortShapeKeyIndex(2, 'Home'), 0)
  assert.equal(effortShapeKeyIndex(0, 'End'), 2)
  assert.equal(effortShapeKeyIndex(1, 'Tab'), null)
})

test('splitPersistentEffort and resolvePersistentToggleTarget implement Codex ∞ toggle semantics', () => {
  assert.equal(isPersistentEffort('persistent'), true)
  assert.equal(isPersistentEffort('Persistent'), true)
  assert.equal(isPersistentEffort('high'), false)

  const splitRegular = splitPersistentEffort(['off', 'low', 'medium', 'high', 'max'])
  assert.deepEqual(splitRegular, {
    sliderEfforts: ['off', 'low', 'medium', 'high', 'max'],
    persistentEffort: null,
    persistentLabel: '',
  })

  const splitAstra = splitPersistentEffort(
    ['low', 'medium', 'high', 'xhigh', 'persistent'],
    { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra High', persistent: 'Persistent' },
  )
  assert.deepEqual(splitAstra, {
    sliderEfforts: ['low', 'medium', 'high', 'xhigh'],
    persistentEffort: 'persistent',
    persistentLabel: 'Persistent',
  })

  // Inactive -> switches to persistent.
  assert.equal(
    resolvePersistentToggleTarget({
      currentEffort: 'medium',
      sliderEfforts: splitAstra.sliderEfforts,
      persistentEffort: splitAstra.persistentEffort,
      previousEffort: 'high',
      defaultEffort: 'medium',
    }),
    'persistent',
  )
  // Active -> restores remembered prior effort first.
  assert.equal(
    resolvePersistentToggleTarget({
      currentEffort: 'persistent',
      sliderEfforts: splitAstra.sliderEfforts,
      persistentEffort: splitAstra.persistentEffort,
      previousEffort: 'medium',
      defaultEffort: 'high',
    }),
    'medium',
  )
  // Active without prior effort -> falls back to defaultEffort, then last regular tier.
  assert.equal(
    resolvePersistentToggleTarget({
      currentEffort: 'persistent',
      sliderEfforts: splitAstra.sliderEfforts,
      persistentEffort: splitAstra.persistentEffort,
      previousEffort: null,
      defaultEffort: 'high',
    }),
    'high',
  )
  assert.equal(
    resolvePersistentToggleTarget({
      currentEffort: 'persistent',
      sliderEfforts: splitAstra.sliderEfforts,
      persistentEffort: splitAstra.persistentEffort,
      previousEffort: null,
      defaultEffort: 'persistent',
    }),
    'xhigh',
  )
  // Non-persistent model -> null.
  assert.equal(
    resolvePersistentToggleTarget({
      currentEffort: 'high',
      sliderEfforts: ['low', 'high'],
      persistentEffort: null,
    }),
    null,
  )
})

test('effort-slider renders Codex ∞ button beside track and syncs trigger badge without mutating text', async () => {
  await withFakeDom(async () => {
    const paint = createEffortPainter(() => ({ ...DEFAULT_EFFORT_SLIDER_SETTINGS, enabled: true }), true)
    const widget = buildStarfieldWidget(true)
    const valueSpan = document.createElement('span')
    valueSpan.textContent = 'High'

    // Model without persistent: ∞ button stays hidden.
    paint(widget, valueSpan, ['low', 'medium', 'high'], 2, undefined, null, null)
    assert.equal(widget._parts.persistentBtn.hidden, true)
    assert.equal(widget.getAttribute('data-persistent-active'), '0')
    assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), null)

    // Model with persistent (inactive): ∞ button visible, aria-pressed=false.
    paint(widget, valueSpan, ['low', 'medium', 'high', 'xhigh'], 2, undefined, null, {
      available: true,
      active: false,
      label: 'Persistent',
    })
    assert.equal(widget._parts.persistentBtn.hidden, false)
    assert.equal(widget._parts.persistentBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(widget.getAttribute('data-persistent-active'), '0')

    // The native Persistent endpoint extends the painted track to the button centre.
    valueSpan.textContent = 'Persistent'
    paint(widget, valueSpan, ['low', 'medium', 'high', 'xhigh'], 2, undefined, null, {
      available: true,
      active: true,
      label: 'Persistent',
    })
    assert.equal(widget._parts.persistentBtn.hidden, false)
    assert.equal(widget._parts.persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(widget._parts.track.style.getPropertyValue('--tces-extend'), '42px')
    assert.equal(widget._parts.track.getAttribute('aria-valuenow'), '4')
    assert.equal(widget.getAttribute('data-persistent-active'), '1')
    assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), '1')
    assert.equal(valueSpan.textContent, 'Persistent')

    // Trigger button sync: tags matching triggerEffort span without altering React text node.
    const triggerBtn = document.createElement('button')
    triggerBtn.setAttribute('aria-haspopup', 'menu')
    const triggerEffort = document.createElement('span')
    triggerEffort.className = '_9r0rkG_triggerEffort'
    triggerEffort.textContent = 'Persistent'
    triggerBtn.appendChild(triggerEffort)
    document.body.appendChild(triggerBtn)

    assert.equal(syncPersistentTriggerElements(document, { active: true, persistentLabel: 'Persistent', color: '#a855f7' }), 1)
    assert.equal(triggerEffort.getAttribute('data-tweakeroo-persistent-trigger'), '1')
    assert.equal(triggerEffort.textContent, 'Persistent')
    assert.ok(effortSliderCss().includes('data-tweakeroo-persistent-trigger'))

    assert.equal(syncPersistentTriggerElements(document, { active: false, persistentLabel: 'Persistent', color: '#a855f7' }), 0)
    assert.equal(triggerEffort.getAttribute('data-tweakeroo-persistent-trigger'), null)
  })
})

async function withEffortMenu(fn, timers) {
  await withFakeDom(async () => {
    const selections = []
    let currentEffort = 'medium'
    const listeners = new Set()
    const directory = {
      getSnapshot: () => ({
        current: { provider: 'openai-codex', model: 'gpt-6.3-astra', reasoningEffort: currentEffort },
        groups: [{
          id: 'openai-codex',
          models: [{
            id: 'gpt-6.3-astra',
            reasoning: {
              defaultEffort: 'high',
              efforts: [
                { id: 'low', name: 'Low' },
                { id: 'medium', name: 'Medium' },
                { id: 'high', name: 'High' },
                { id: 'xhigh', name: 'Extra High' },
                { id: 'persistent', name: 'Persistent' },
              ],
            },
          }],
        }],
      }),
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    }
    const select = (next) => {
      selections.push(next)
      currentEffort = next.reasoningEffort
      triggerEffort.textContent = directory.getSnapshot().groups[0].models[0].reasoning.efforts.find(e => e.id === currentEffort).name
      valueSpan.textContent = triggerEffort.textContent
      listeners.forEach((fn) => fn())
    }

    // Build mock composer trigger button + open effort menu row.
    const triggerBtn = document.createElement('button')
    triggerBtn.setAttribute('aria-haspopup', 'menu')
    const triggerEffort = document.createElement('span')
    triggerEffort.className = '_9r0rkG_triggerEffort'
    triggerEffort.textContent = 'Medium'
    triggerBtn.appendChild(triggerEffort)
    document.body.appendChild(triggerBtn)

    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    const row = document.createElement('button')
    row.setAttribute('role', 'menuitem')
    const labelSpan = document.createElement('span')
    labelSpan.textContent = '推理等级'
    const valueSpan = document.createElement('span')
    valueSpan.textContent = 'Medium'
    row.appendChild(labelSpan)
    row.appendChild(valueSpan)
    menu.appendChild(row)
    document.body.appendChild(menu)

    const effortStore = createEffortSliderStore(undefined, {})
    effortStore.update({ enabled: true })
    const entry = { component: () => null }
    const slots = {
      inject(_name, cb) { return cb() },
      entries() { return [entry] },
    }
    const ctx = {
      slots,
      sessions: { list: { getSnapshot: () => ({ byId: { s1: { id: 's1', retainedBy: { mainView: 1 } } } }) } },
      modelDirectories: { directoryFor: () => ({ store: directory, select }) },
    }
    const dispose = installEffortSliderEngine(ctx, effortStore)
    if (timers) timers.tick(60)
    else await new Promise((r) => setTimeout(r, 60))

    const widget = menu.querySelector('.dsh-tweakeroo-effort-widget')
    assert.ok(widget, 'effort slider widget should mount below effort row')
    try {
      const setLocked = locked => entry.component({ locked })
      const notify = () => listeners.forEach(listener => listener())
      await fn({ widget, selections, valueSpan, triggerEffort, effortStore, menu, directory, notify, setLocked })
    } finally {
      dispose()
      effortStore.dispose()
    }
  })
}

// Regular centres: 17, 77, 137 and 197. The separate ∞ centre is at 239.
function effortPointer(widget, scale = 1) {
  const { track } = widget._parts
  const width = 214 * scale, height = 28 * scale
  track.getBoundingClientRect = () => ({ left: 0, right: width, width, top: 0, bottom: height, height })
  return (type, x, extra) => track.dispatchEvent({
    type, pointerId: 1, pointerType: 'mouse', clientX: x * scale, clientY: 14 * scale, preventDefault() {}, ...extra,
  })
}

test('hover previews a stop; dragging is continuous and release snaps using the final event', async () => {
  await withEffortMenu(({ widget, selections, valueSpan }) => {
    const { track, ticks, knobMotion, visuals } = widget._parts
    const send = effortPointer(widget)
    const hovered = () => ticks.flatMap((el, i) => el.hasAttribute('data-hovered') ? [i] : [])
    const position = () => knobMotion.style.transform
    const layers = [...track.children]
    assert.equal(ticks.length, 4)
    for (const tick of ticks) {
      assert.ok(layers.indexOf(tick) < layers.indexOf(visuals) && layers.indexOf(visuals) < layers.indexOf(knobMotion))
    }
    send('pointerenter', 39)
    assert.deepEqual(hovered(), [0])
    assert.equal(position(), 'translateX(33.333%)')
    send('pointermove', 47)
    assert.deepEqual(hovered(), [1])
    send('pointerleave', 47)
    assert.deepEqual(hovered(), [])
    send('pointerenter', 112, { pointerType: 'touch' })
    assert.deepEqual(hovered(), [])
    send('pointermove', 112)
    assert.deepEqual(hovered(), [2])
    assert.equal(position(), 'translateX(33.333%)')
    assert.equal(valueSpan.textContent, 'Medium')
    send('pointerdown', 112)
    assert.equal(position(), 'translateX(33.333%)')
    assert.equal(valueSpan.textContent, 'Medium')
    send('pointermove', 166)
    assert.equal(position(), 'translateX(82.778%)')
    assert.equal(valueSpan.textContent, 'High')
    send('pointermove', 167)
    assert.equal(position(), 'translateX(83.333%)')
    assert.equal(valueSpan.textContent, 'Extra High')
    assert.deepEqual(selections, [])
    send('pointerup', 112) // final release can cross a boundary without a preceding move
    assert.equal(position(), 'translateX(66.667%)')
    assert.deepEqual(hovered(), [2])
    assert.deepEqual(selections.map(s => s.reasoningEffort), ['high'])
    send('pointerdown', 39)
    assert.equal(position(), 'translateX(66.667%)')
    send('pointercancel', 39)
    assert.equal(position(), 'translateX(66.667%)')
    assert.equal(valueSpan.textContent, 'High')
    assert.equal(selections.length, 1)
    send('pointerdown', 39, { pointerType: 'touch' })
    send('lostpointercapture', 39, { pointerType: 'touch' })
    assert.equal(position(), 'translateX(66.667%)')
    assert.equal(selections.length, 1)
    send('pointerdown', 39)
    send('pointerup', 39)
    assert.equal(position(), 'translateX(0.000%)')
    assert.deepEqual(selections.map(s => s.reasoningEffort), ['high', 'low'])
  })
})

function controlEffortFrames(widget, reduced = false) {
  const frames = new Map()
  let id = 0
  widget.ownerDocument.defaultView = {
    requestAnimationFrame(callback) { frames.set(++id, callback); return id },
    cancelAnimationFrame(key) { frames.delete(key) },
    matchMedia() { return { matches: reduced } },
  }
  return {
    advance(ms) {
      const pending = [...frames.values()]
      frames.clear()
      for (const callback of pending) callback(ms)
    },
    pending: () => frames.size,
  }
}

test('a non-central grip stays fixed through dragging; only release starts the snap animation', async () => {
  await withEffortMenu(({ widget, selections }) => {
    const clock = controlEffortFrames(widget)
    const send = effortPointer(widget, 1.5)
    send('pointerdown', 89) // 12px right of the current knob centre
    assert.equal(widget._parts.position, 1 / 3)
    send('pointermove', 117)
    assert.equal(widget._parts.position, 88 / 180)
    assert.equal(clock.pending(), 0)
    send('pointermove', 181, { pointerId: 2 })
    send('pointerup', 181, { pointerId: 2 })
    assert.deepEqual(selections, [])
    send('pointerup', 117)
    assert.deepEqual(selections, []) // centre at 105, still closest to Medium
    clock.advance(0)
    clock.advance(70)
    assert.ok(widget._parts.position > 1 / 3 && widget._parts.position < 88 / 180)
    clock.advance(140)
    assert.equal(widget._parts.position, 1 / 3)
  })
})

function withTimedEffortMenu(t, fn, scale = 1) {
  const timers = t.mock.timers
  timers.enable({ apis: ['setTimeout'] })
  return withEffortMenu(menu => fn({
    ...menu, send: effortPointer(menu.widget, scale), tick: ms => timers.tick(ms),
    phase: () => menu.widget.getAttribute('data-infinity-phase'),
    selected: () => menu.selections.map(s => s.reasoningEffort),
  }), timers)
}

test('rail clicks glide straight to the nearest stop, surviving jitter and directory repaints', t =>
  withTimedEffortMenu(t, ({ widget, send, tick, selected }) => {
    const clock = controlEffortFrames(widget)
    const { visuals, knobMotion } = widget._parts
    const edge = () => visuals.style.getPropertyValue('--tces-fill-edge')
    const start = edge()
    send('pointerdown', 112)
    send('pointermove', 114)
    assert.equal(widget.hasAttribute('data-dragging'), false)
    assert.deepEqual(selected(), [])
    send('pointerup', 114)
    assert.deepEqual(selected(), ['high'])
    assert.equal(knobMotion.style.transform, 'translateX(33.333%)')
    assert.equal(edge(), start)
    clock.advance(0)
    clock.advance(90)
    const midway = widget._parts.position
    assert.ok(midway > 1 / 3 && midway < 2 / 3)
    assert.notEqual(edge(), start)
    tick(160)
    assert.equal(widget._parts.position, midway)
    clock.advance(220)
    assert.equal(widget._parts.position, 2 / 3)
    clock.advance(237)
    send('pointerdown', 137)
    send('pointerup', 137)
    assert.equal(clock.pending(), 0)
    assert.deepEqual(selected(), ['high'])
  }, 1.5))

test('a second click redirects a moving thumb without jumping or bursting at an abandoned stop', t =>
  withTimedEffortMenu(t, ({ widget, send, selected }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    let bursts = 0
    for (const spark of parts.burst.children) spark.animate = () => { bursts++ }
    const click = x => { send('pointerdown', x); send('pointerup', x) }
    click(197)
    clock.advance(0)
    clock.advance(60)
    const midway = parts.position
    assert.ok(midway > 1 / 3 && midway < 1)
    click(17)
    assert.equal(parts.position, midway)
    assert.equal(clock.pending(), 1)
    clock.advance(65)
    clock.advance(160)
    assert.ok(parts.position > 0 && parts.position < midway)
    clock.advance(285)
    clock.advance(302)
    assert.equal(parts.position, 0)
    assert.equal(bursts, 0)
    click(197)
    clock.advance(320)
    clock.advance(540)
    clock.advance(557)
    assert.equal(bursts, parts.burst.children.length)
    assert.deepEqual(selected(), ['xhigh', 'low', 'xhigh'])
  }))

test('∞ is beyond the last regular stop: pull for 300ms, trace for 1s, then release to select only Persistent', t =>
  withTimedEffortMenu(t, ({ widget, valueSpan, triggerEffort, send, tick, phase, selected, notify }) => {
    const clock = controlEffortFrames(widget, true) // reduced motion keeps the hold silhouette without tweening
    const { persistentBtn, track, burst } = widget._parts
    let bursts = 0
    for (const spark of burst.children) spark.animate = () => { bursts++ }
    send('pointerdown', 77)
    send('pointermove', 197)
    tick(1500)
    assert.equal(phase(), null)
    assert.equal(widget._parts.reach, 0)
    assert.equal(track.getAttribute('aria-valuenow'), '3')
    assert.equal(valueSpan.textContent, 'Extra High')
    send('pointermove', 217)
    assert.equal(phase(), null)
    send('pointermove', 218)
    assert.equal(phase(), 'pull')
    assert.equal(track.style.getPropertyValue('--tces-extend'), '18px')
    assert.equal(widget.hasAttribute('data-joined'), true)
    tick(299)
    send('pointermove', 215) // small jitter inside the exit tolerance
    assert.equal(phase(), 'pull')
    assert.equal(valueSpan.textContent, 'Extra High')
    tick(1)
    assert.equal(phase(), 'hold')
    assert.equal(valueSpan.textContent, 'Persistent')
    assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), 'hold')
    assert.equal(track.getAttribute('aria-valuetext'), 'Persistent')
    assert.equal(track.getAttribute('aria-valuenow'), '4')
    notify()
    send('pointermove', 239)
    tick(999)
    assert.equal(phase(), 'hold')
    tick(1)
    assert.equal(phase(), 'merged')
    assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), null)
    assert.equal(widget._parts.reach, 1)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.equal(clock.pending(), 0)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(triggerEffort.textContent, 'Medium')
    assert.deepEqual(selected(), [])
    send('pointerup', 239)
    send('lostpointercapture', 239)
    assert.equal(phase(), null)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.deepEqual(selected(), ['persistent'])
    assert.equal(bursts, 0)
    assert.equal(widget._parts.lastIdx, 1)
    persistentBtn.dispatchEvent(new Event('click'))
    assert.deepEqual(selected(), ['persistent', 'medium'])
  }, 1.5))

test('a fast drag joins only at contact, with a single tangent outline through hold and merge', t =>
  withTimedEffortMenu(t, ({ widget, send, tick, phase, selected }) => {
    const clock = controlEffortFrames(widget)
    const { fusionPath, row, persistentBtn } = widget._parts
    const ink = persistentBtn.querySelector('.tces-ink')
    assert.equal(fusionPath.parentElement.parentElement, row)
    assert.equal(fusionPath.parentElement.getAttribute('aria-hidden'), 'true')
    assert.equal(fusionPath.parentElement.children.length, 1)
    assert.equal(ink.getAttribute('pathLength'), '1')
    assert.equal(ink.getAttribute('d'), persistentBtn.querySelector('.tces-loop').getAttribute('d'))
    assert.match(ink.getAttribute('d'), /^M12 12C[^C]*6\.5 8C[^C]*6\.5 16C[^C]*17\.5 8C[^C]*17\.5 16C[^C]*12 12Z$/)
    const joined = () => widget.hasAttribute('data-joined')
    function checkOutline(distance) {
      assert.equal(joined(), true)
      assert.equal(widget.hasAttribute('data-infinity-glide'), false)
      const path = fusionPath.getAttribute('d')
      assert.equal(path.replace(/[^A-Z]/g, ''), 'MAAAAZ')
      const [start, top, right, bottom, left] = path.slice(1, -2).split(' A').map(s => s.split(' ').map(Number))
      const [lx, ly] = start, [rx, ry] = top.slice(-2)
      assert.ok(-distance < lx && lx < rx && rx < 0 && ly < 0 && ry < 0)
      assert.deepEqual(left.slice(-2), start)
      assert.deepEqual(right.slice(-2), [rx, -ry])
      assert.deepEqual(bottom.slice(-2), [lx, -ly])
      assert.deepEqual([top, right, bottom, left].map(arc => arc.slice(3, 5)), [[0, 0], [1, 1], [0, 0], [1, 1]])
      // Extrapolating each radius through its join must find the same neck centre.
      const kLeft = 1 + top[0] / left[0], kRight = 1 + top[0] / right[0]
      assert.ok(Math.abs((lx + distance) * kLeft - distance - rx * kRight) < 1e-6)
      assert.ok(Math.abs(ly * kLeft - ry * kRight) < 1e-6)
      return { leftRadius: left[0], rightRadius: right[0], halfWaist: -ry * kRight - top[0] }
    }
    send('pointerdown', 77)
    send('pointermove', 239)
    clock.advance(0)
    clock.advance(90)
    assert.equal(joined(), false)
    clock.advance(150)
    const { position, reach } = widget._parts
    const approaching = checkOutline(239 - (17 + position * 180 + reach * 42))
    // The first screenshot is a passing pose, 35px apart on the way from 162px to 24px.
    clock.advance(300 * (1 - Math.cbrt((35 - 24) / (162 - 24))))
    const contact = checkOutline(35)
    const referenceScale = 42 / 35
    assert.ok(Math.abs(contact.leftRadius * referenceScale - 23.5) < 0.5)
    assert.ok(Math.abs(contact.rightRadius * referenceScale - 20) < 0.5)
    assert.ok(Math.abs(contact.halfWaist * referenceScale - 13.5) < 0.5)
    clock.advance(300)
    const beforeCharge = fusionPath.getAttribute('d')
    tick(300)
    assert.equal(phase(), 'hold')
    clock.advance(317)
    assert.equal(fusionPath.getAttribute('d'), beforeCharge)
    const held = checkOutline(24)
    assert.ok(approaching.halfWaist < contact.halfWaist && contact.halfWaist < held.halfWaist)
    // In the video the button centres are about 30px apart with a 36px-tall track.
    assert.ok(Math.abs(held.halfWaist * 36 / 28 - 20) < 1)
    assert.equal(persistentBtn.querySelector('.tces-ink'), ink)
    tick(1000)
    clock.advance(1300)
    assert.equal(fusionPath.getAttribute('d'), beforeCharge)
    clock.advance(1340)
    assert.ok(checkOutline(24 * 0.8 ** 3).halfWaist > held.halfWaist)
    send('pointerup', 239)
    assert.deepEqual(selected(), ['persistent'])
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(phase(), null)
    clock.advance(1400)
    const expanded = checkOutline(24 * 0.5 ** 3)
    assert.ok(expanded.rightRadius > 20 && expanded.rightRadius < 22)
    clock.advance(1470)
    assert.ok(checkOutline(24 * 0.15 ** 3).rightRadius < expanded.rightRadius)
    clock.advance(1500)
    assert.equal(joined(), false)
    clock.advance(1517)
    assert.equal(clock.pending(), 0)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.deepEqual(selected(), ['persistent'])
  }, 1.5))

test('early release keeps the common outline until the two circles separate', t =>
  withTimedEffortMenu(t, ({ widget, send, tick, phase, selected }) => {
    const clock = controlEffortFrames(widget)
    send('pointerdown', 77)
    send('pointermove', 197)
    send('pointermove', 239)
    clock.advance(0)
    clock.advance(300)
    tick(300)
    const held = widget._parts.fusionPath.getAttribute('d')
    send('pointerup', 239)
    assert.equal(phase(), null)
    clock.advance(300)
    clock.advance(340)
    assert.equal(widget.hasAttribute('data-joined'), true)
    assert.notEqual(widget._parts.fusionPath.getAttribute('d'), held)
    clock.advance(440)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.deepEqual(selected(), ['xhigh'])
  }))

test('backing out unwinds the contact until the pointer moves down the rail or re-enters ∞', t =>
  withTimedEffortMenu(t, ({ widget, send, tick, phase, selected, valueSpan }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    send('pointerdown', 77)
    send('pointermove', 239)
    clock.advance(0)
    clock.advance(300)
    tick(300)
    const held = parts.fusionPath.getAttribute('d')
    send('pointermove', 206)
    assert.equal(phase(), null)
    assert.equal(valueSpan.textContent, 'Extra High')
    assert.equal(parts.fusionPath.getAttribute('d'), held)
    clock.advance(310)
    clock.advance(420)
    assert.equal(widget.hasAttribute('data-joined'), true)
    assert.notEqual(parts.fusionPath.getAttribute('d'), held)
    const halfway = parts.reach
    send('pointermove', 239)
    clock.advance(425)
    assert.ok(Math.abs(parts.reach - halfway) < 1e-6)
    clock.advance(725)
    tick(300)
    assert.equal(phase(), 'hold')
    tick(1000)
    clock.advance(1725)
    clock.advance(1925)
    assert.equal(parts.reach, 1)
    send('pointermove', 206)
    clock.advance(1940)
    clock.advance(2050)
    assert.equal(widget.hasAttribute('data-joined'), true)
    assert.equal(widget.hasAttribute('data-infinity-glide'), false)
    send('pointermove', 137)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.equal(parts.position, 2 / 3)
    assert.equal(parts.reach, 0)
    assert.equal(clock.pending(), 0)
    send('pointerup', 137)
    tick(1400)
    assert.equal(phase(), null)
    assert.deepEqual(selected(), ['high'])
  }, 1.5))

test('early release on ∞ selects the regular endpoint, even during the stroke; leaving restarts the charge', t =>
  withTimedEffortMenu(t, ({ widget, valueSpan, send, tick, phase, selected }) => {
    send('pointerdown', 77)
    send('pointermove', 239)
    tick(299)
    send('pointerup', 239)
    assert.deepEqual(selected(), ['xhigh'])
    assert.equal(widget._parts.reach, 0)
    send('pointerdown', 197)
    send('pointermove', 239)
    tick(300)
    tick(999)
    assert.equal(valueSpan.textContent, 'Persistent')
    send('pointerup', 239)
    tick(2000)
    assert.equal(valueSpan.textContent, 'Extra High')
    assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), null)
    assert.equal(phase(), null)
    assert.deepEqual(selected(), ['xhigh'])
    send('pointerdown', 197)
    send('pointermove', 239)
    tick(300)
    send('pointermove', 239, { clientY: 48 })
    assert.equal(phase(), null)
    assert.equal(widget.hasAttribute('data-joined'), false)
    send('pointermove', 239)
    tick(299)
    assert.equal(phase(), 'pull')
    tick(1)
    tick(1000)
    assert.equal(phase(), 'merged')
    send('pointerup', 130) // even after a merge, releasing back on the rail must win
    assert.deepEqual(selected(), ['xhigh', 'high'])
    assert.equal(widget._parts.reach, 0)
    assert.equal(valueSpan.textContent, 'High')
  }))

test('hold aborts on cancel, lost capture, Escape, blur, lock, or disable with no remaining callbacks', t =>
  withTimedEffortMenu(t, ({ widget, valueSpan, send, tick, phase, selected, effortStore, setLocked }) => {
    const doc = widget.ownerDocument
    doc.defaultView = new EventTarget()
    for (const abort of [
      () => send('pointercancel', 239), () => send('lostpointercapture', 239),
      () => doc._listeners.get('keydown').forEach(fn => fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} })),
      () => doc.defaultView.dispatchEvent(new Event('blur')),
      () => setLocked(true), () => effortStore.update({ enabled: false }),
    ]) {
      setLocked(false)
      send('pointerdown', 77)
      send('pointermove', 239)
      tick(300)
      assert.equal(phase(), 'hold')
      abort()
      assert.equal(phase(), null)
      assert.equal(valueSpan.getAttribute('data-tweakeroo-persistent-val'), null)
      assert.equal(widget.hasAttribute('data-joined'), false)
      assert.equal(widget.hasAttribute('data-dragging'), false)
      assert.equal(doc._listeners.get('keydown').size, 0)
      tick(1400)
      send('pointerup', 239)
      assert.equal(valueSpan.textContent, 'Medium')
      assert.equal(widget._parts.position, 1 / 3)
      assert.equal(widget._parts.reach, 0)
      assert.deepEqual(selected(), [])
    }
  }))

test('a directory change invalidates the drag; non-Persistent models end at the last regular stop', t =>
  withTimedEffortMenu(t, ({ widget, directory, send, tick, phase, selected, notify }) => {
    send('pointerdown', 77)
    send('pointermove', 239)
    tick(300)
    const snapshot = directory.getSnapshot
    directory.getSnapshot = () => {
      const data = snapshot()
      data.groups[0].models[0].reasoning.efforts.pop()
      return data
    }
    notify()
    send('pointerup', 239)
    assert.deepEqual(selected(), [])
    assert.equal(phase(), null)
    assert.equal(widget._parts.persistentBtn.hidden, true)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.equal(widget._parts.track.getAttribute('aria-valuemax'), '3')
    send('pointerdown', 77)
    send('pointermove', 239)
    tick(1500)
    assert.equal(phase(), null)
    send('pointerup', 239)
    assert.deepEqual(selected(), ['xhigh'])
  }))

test('keyboard steps include the native ∞ endpoint, with no duplicate writes at the bounds', t =>
  withTimedEffortMenu(t, ({ widget, selected, send, setLocked, tick }) => {
    const { track, persistentBtn } = widget._parts
    const key = key => track.dispatchEvent({ type: 'keydown', key, preventDefault() {} })
    setLocked(true)
    tick(30)
    assert.equal(track.getAttribute('aria-disabled'), 'true')
    assert.equal(persistentBtn.disabled, true)
    key('End')
    send('pointerdown', 197)
    send('pointerup', 197)
    persistentBtn.dispatchEvent(new Event('click'))
    assert.deepEqual(selected(), [])
    setLocked(false)
    tick(30)
    assert.equal(track.tabIndex, 0)
    assert.equal(track.getAttribute('aria-valuemax'), '4')
    key('End')
    key('ArrowRight')
    key('ArrowDown')
    key('ArrowUp')
    key('Home')
    key('ArrowLeft')
    assert.deepEqual(selected(), ['persistent', 'xhigh', 'persistent', 'low'])
    assert.equal(track.getAttribute('aria-valuenow'), '0')
  }))

test('clicking back onto the rail opens the joined shape into two circles without replaying the charge', t =>
  withTimedEffortMenu(t, ({ widget, send, selected, phase, tick }) => {
    const clock = controlEffortFrames(widget)
    const { persistentBtn, fusionPath, burst } = widget._parts
    let bursts = 0
    for (const spark of burst.children) spark.animate = () => { bursts++ }
    persistentBtn.dispatchEvent(new Event('click'))
    clock.advance(0)
    clock.advance(220)
    clock.advance(237)
    assert.equal(fusionPath.getAttribute('d'), null)
    send('pointerdown', 197)
    send('pointerup', 197)
    clock.advance(250)
    clock.advance(360)
    assert.equal(widget._parts.reach, 0.5)
    assert.equal(widget.hasAttribute('data-joined'), true)
    const opening = fusionPath.getAttribute('d')
    clock.advance(415)
    assert.notEqual(fusionPath.getAttribute('d'), opening)
    assert.equal(phase(), null)
    assert.equal(widget.hasAttribute('data-infinity-glide'), false)
    clock.advance(470)
    clock.advance(487)
    tick(1400)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.equal(widget._parts.reach, 0)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'false')
    assert.equal(bursts, 0)
    assert.deepEqual(selected(), ['persistent', 'xhigh'])
  }, 1.5))

test('a mouse click from the last stop slides the visible thumb the full 42px under the ∞ icon, without charging', t =>
  withTimedEffortMenu(t, ({ widget, send, selected, tick, phase }) => {
    const clock = controlEffortFrames(widget)
    const { persistentBtn, knobMotion, track, visuals, fusionPath } = widget._parts
    const css = effortSliderCss()
    assert.match(css, /\.tces-knob-motion\{position:absolute;z-index:1;inset:50% 17px\}/)
    assert.match(css, /\[data-infinity-glide\] \.tces-persistent-btn\{z-index:auto;transform:none;transition:none\}/)
    assert.match(css, /\.tces-persistent-btn svg\{position:relative;z-index:2;/)
    assert.match(css, /\[data-infinity-glide\] \.tces-knob-motion\{pointer-events:none\}/)
    send('pointerdown', 197)
    send('pointerup', 197)
    clock.advance(0)
    clock.advance(220)
    clock.advance(237)
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      persistentBtn.dispatchEvent({ type, pointerType: 'mouse', button: 0, bubbles: true, preventDefault() {} })
    }
    clock.advance(250)
    assert.equal(knobMotion.style.transform, 'translateX(100.000%)')
    for (const [elapsed, extra] of [[55, 6.5625], [110, 21], [165, 35.4375], [220, 42]]) {
      clock.advance(250 + elapsed)
      tick(55)
      assert.equal(knobMotion.style.transform, `translateX(calc(100.000% + ${extra}px))`)
      assert.equal(track.style.getPropertyValue('--tces-extend'), `${extra}px`)
      assert.equal(visuals.style.getPropertyValue('--tces-fill-edge'), `calc(${17 + extra}px + 1 * (100% - ${34 + extra}px))`)
      assert.equal(widget.hasAttribute('data-infinity-glide'), elapsed < 220)
      assert.equal(widget.hasAttribute('data-dragging'), false)
      assert.equal(widget.hasAttribute('data-joined'), false)
      assert.equal(phase(), null)
      assert.equal(fusionPath.getAttribute('d'), null)
      assert.equal(persistentBtn.getAttribute('aria-pressed'), 'false')
    }
    clock.advance(487)
    tick(1400)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(phase(), null)
    assert.equal(clock.pending(), 0)
    assert.deepEqual(selected(), ['xhigh', 'persistent'])
  }, 1.5))

test('a pending ∞ click keeps moving through both host rescans before the saved selection catches up', t =>
  withTimedEffortMenu(t, ({ widget, directory, selections, notify, tick, phase, selected }) => {
    const clock = controlEffortFrames(widget)
    const { persistentBtn, knobMotion, fusionPath } = widget._parts
    // DSH publishes the submitted effort in pending while current still holds the saved one.
    const saved = directory.getSnapshot
    const { current } = saved()
    directory.getSnapshot = () => ({ ...saved(), current, status: 'selecting', pending: selections.at(-1) ?? null })
    persistentBtn.dispatchEvent(new Event('click'))
    assert.deepEqual(selected(), ['persistent'])
    clock.advance(0)
    clock.advance(25)
    const first = widget._parts.reach
    assert.ok(first > 0 && first < 0.1)
    tick(30)
    assert.equal(widget._parts.reach, first, 'the first pending scan must not rewind the thumb')
    clock.advance(110)
    assert.equal(knobMotion.style.transform, 'translateX(calc(66.667% + 21px))')
    tick(130)
    assert.equal(widget._parts.reach, 0.5, 'the late scan must not finish or restart the glide')
    clock.advance(165)
    const beforeSave = widget._parts.reach
    assert.ok(beforeSave > 0.5 && beforeSave < 1)
    directory.getSnapshot = saved
    notify()
    tick(30)
    assert.equal(widget._parts.reach, beforeSave, 'the saved selection must not teleport to the endpoint')
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'false')
    clock.advance(220)
    clock.advance(237)
    tick(160)
    assert.equal(widget._parts.reach, 1)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(phase(), null)
    assert.equal(fusionPath.getAttribute('d'), null)
    assert.equal(clock.pending(), 0)
    assert.deepEqual(selected(), ['persistent'])
  }))

test('a save completing before the new projection arrives does not reverse a direct click', t =>
  withTimedEffortMenu(t, ({ widget, directory, notify, tick, selected }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    const saved = directory.getSnapshot
    const { current } = saved()
    parts.persistentBtn.dispatchEvent(new Event('click'))
    clock.advance(0)
    clock.advance(55)
    const moving = parts.glide
    // The RPC has settled, but the saved modelSelection projection is still one update behind.
    directory.getSnapshot = () => ({ ...saved(), current, pending: null, status: 'ready' })
    notify()
    tick(30)
    clock.advance(110)
    assert.equal(parts.reach, 0.5)
    assert.equal(parts.glide, moving)
    directory.getSnapshot = saved
    notify()
    tick(30)
    clock.advance(165)
    assert.equal(parts.reach, 0.84375)
    clock.advance(220)
    clock.advance(237)
    tick(160)
    assert.equal(parts.reach, 1)
    assert.equal(clock.pending(), 0)
    assert.deepEqual(selected(), ['persistent'])
  }))

test('a stale ready value after arrival cannot pull ∞ back or duplicate the next click', t =>
  withTimedEffortMenu(t, ({ widget, directory, notify, tick, selected, selections }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    const click = () => parts.persistentBtn.dispatchEvent(new Event('click'))
    const saved = directory.getSnapshot()
    directory.getSnapshot = () => ({ ...saved, status: 'selecting', pending: selections.at(-1) ?? null })
    click()
    clock.advance(0)
    tick(30)
    directory.getSnapshot = () => ({ ...saved, status: 'ready', pending: null })
    notify()
    tick(160)
    clock.advance(220)
    clock.advance(237)
    tick(500)
    notify()
    tick(160)
    assert.equal(clock.pending(), 0, 'a late scan must not start a return trip')
    assert.equal(parts.persistentBtn.getAttribute('aria-pressed'), 'true')
    click()
    assert.deepEqual(selected(), ['persistent', 'medium'])
    clock.advance(850)
    clock.advance(960)
    assert.equal(parts.reach, 0.5)
    clock.advance(1070)
    clock.advance(1087)
    assert.equal(parts.position, 1 / 3)
    assert.equal(parts.reach, 0)
    assert.equal(clock.pending(), 0)
  }))

test('a completed ∞ click yields to a rejection or a confirmed value followed by an external change', t =>
  withTimedEffortMenu(t, ({ widget, directory, notify, tick, selected }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    const saved = directory.getSnapshot()
    const publish = (status, current = saved.current) => {
      directory.getSnapshot = () => ({ ...saved, current, status, pending: null })
      notify()
      tick(160)
    }
    for (const start of [0, 1000]) {
      parts.persistentBtn.dispatchEvent(new Event('click'))
      clock.advance(start)
      clock.advance(start + 220)
      clock.advance(start + 237)
      if (!start) publish('error')
      else publish('ready', { ...saved.current, reasoningEffort: 'persistent' })
      publish('ready')
      clock.advance(start + 400)
      clock.advance(start + 510)
      assert.equal(parts.reach, 0.5)
      clock.advance(start + 620)
      clock.advance(start + 637)
      assert.equal(parts.reach, 0)
      assert.equal(clock.pending(), 0)
    }
    assert.deepEqual(selected(), ['persistent', 'persistent'])
  }))

test('clicking ∞ again during a slow save reverses from the visible position without selecting a third stop', t =>
  withTimedEffortMenu(t, ({ widget, directory, selections, tick, selected }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    const saved = directory.getSnapshot
    const { current } = saved()
    directory.getSnapshot = () => ({ ...saved(), current, status: 'selecting', pending: selections.at(-1) ?? null })
    const click = () => parts.persistentBtn.dispatchEvent(new Event('click'))
    click()
    clock.advance(0)
    clock.advance(110)
    tick(110)
    const midpoint = parts.knobMotion.style.transform
    click()
    assert.deepEqual(selected(), ['persistent', 'medium'])
    clock.advance(120)
    assert.equal(parts.knobMotion.style.transform, midpoint)
    tick(160)
    clock.advance(230)
    assert.equal(parts.reach, 0.25)
    assert.equal(widget.hasAttribute('data-joined'), false)
    clock.advance(340)
    clock.advance(357)
    assert.equal(parts.reach, 0)
    assert.equal(parts.position, 1 / 3)
    assert.equal(clock.pending(), 0)
  }))

test('delayed ∞ updates and rejection glide on the same model only, ignoring unrelated pending selections', t =>
  withTimedEffortMenu(t, ({ widget, directory, notify, tick, selected }) => {
    const clock = controlEffortFrames(widget)
    const parts = widget._parts
    const saved = directory.getSnapshot()
    const target = { ...saved.current, reasoningEffort: 'persistent' }
    const publish = patch => {
      directory.getSnapshot = () => ({ ...saved, ...patch })
      notify()
      tick(30)
    }
    for (const pending of [{ ...target, model: 'another' }, { ...target, provider: 'other' }, { ...target, reasoningEffort: 'unknown' }]) {
      publish({ pending })
      assert.equal(parts.position, 1 / 3)
      assert.equal(clock.pending(), 0)
    }
    publish({ pending: target, status: 'selecting' })
    clock.advance(0)
    clock.advance(110)
    assert.equal(parts.reach, 0.5)
    publish({ pending: null, status: 'error' })
    assert.equal(parts.reach, 0.5)
    clock.advance(120)
    clock.advance(230)
    assert.equal(parts.reach, 0.25)
    clock.advance(340)
    clock.advance(357)
    assert.equal(parts.reach, 0)
    publish({ current: target, status: 'ready', pending: null })
    assert.equal(parts.reach, 0)
    clock.advance(360)
    clock.advance(470)
    assert.equal(parts.reach, 0.5)
    // A model switch must not inherit a half-finished glide, even if both targets are ∞.
    publish({ current: { ...target, model: 'other' }, groups: [{ ...saved.groups[0], models: [{ ...saved.groups[0].models[0], id: 'other' }] }] })
    assert.equal(parts.reach, 1)
    assert.equal(clock.pending(), 0)
    publish({ current: saved.current })
    assert.equal(parts.reach, 0)
    assert.equal(clock.pending(), 0)
    assert.deepEqual(selected(), [])
  }))

test('∞ glides to the right before lighting up, survives rescans and never selects or bursts Max', async () => {
  await withEffortMenu(async ({ widget, selections, valueSpan }) => {
    const clock = controlEffortFrames(widget)
    const { persistentBtn, knobMotion, visuals, ticks, burst } = widget._parts
    let bursts = 0
    for (const spark of burst.children) spark.animate = () => { bursts++ }
    const click = () => persistentBtn.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }))
    const lit = () => widget.getAttribute('data-persistent-active') === '1'
    const selected = () => selections.map(s => s.reasoningEffort)
    click()
    assert.deepEqual(selected(), ['persistent'])
    assert.equal(widget.hasAttribute('data-infinity-phase'), false)
    assert.equal(lit(), false)
    assert.equal(knobMotion.style.transform, 'translateX(33.333%)')
    const before = visuals.style.getPropertyValue('--tces-fill-edge')
    clock.advance(0)
    clock.advance(110)
    // At half time the thumb has covered half the entire trip: x=77 → 158 → 239.
    assert.equal(knobMotion.style.transform, 'translateX(calc(66.667% + 21px))')
    assert.equal(widget._parts.reach, 0.5)
    assert.equal(widget.hasAttribute('data-infinity-glide'), true)
    assert.equal(widget.hasAttribute('data-joined'), false)
    assert.notEqual(visuals.style.getPropertyValue('--tces-fill-edge'), before)
    const midway = knobMotion.style.transform
    await new Promise(r => setTimeout(r, 60)) // allow the directory subscription to repaint
    assert.equal(knobMotion.style.transform, midway)
    assert.equal(lit(), false)
    clock.advance(220)
    assert.equal(knobMotion.style.transform, 'translateX(calc(100.000% + 42px))')
    assert.equal(widget.hasAttribute('data-infinity-glide'), false)
    assert.equal(widget._parts.reach, 1)
    assert.equal(lit(), false)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'false')
    clock.advance(237)
    assert.equal(lit(), true)
    assert.equal(persistentBtn.getAttribute('aria-pressed'), 'true')
    assert.equal(clock.pending(), 0)
    assert.equal(valueSpan.textContent, 'Persistent')
    assert.equal(widget._parts.ticks, ticks)
    assert.ok(ticks.every(tick => tick.isConnected && !tick.hasAttribute('data-side')))
    assert.equal(widget._parts.lastIdx, 1)
    assert.equal(bursts, 0)
    assert.deepEqual(selected(), ['persistent'])
    click()
    assert.equal(lit(), false)
    clock.advance(250)
    clock.advance(360)
    assert.equal(widget._parts.reach, 0.5)
    assert.equal(widget.hasAttribute('data-infinity-glide'), true)
    assert.equal(widget.hasAttribute('data-joined'), false)
    clock.advance(470)
    clock.advance(487)
    assert.equal(knobMotion.style.transform, 'translateX(33.333%)')
    assert.equal(widget._parts.reach, 0)
    assert.deepEqual(selected(), ['persistent', 'medium'])
  })
})

test('clicking a regular stop interrupts the ∞ glide; starting at the right end only submits ∞', async () => {
  await withEffortMenu(({ widget, selections }) => {
    const { track, persistentBtn, knobMotion } = widget._parts
    const clock = controlEffortFrames(widget)
    const clickInfinity = () => persistentBtn.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }))
    track.getBoundingClientRect = () => ({ left: 0, width: 214, height: 28 })
    function choose(clientX) {
      for (const type of ['pointerdown', 'pointerup']) {
        track.dispatchEvent({ type, pointerId: 1, clientX, pointerType: 'touch', preventDefault() {} })
      }
    }
    clickInfinity()
    clock.advance(0)
    clock.advance(110)
    const midway = widget._parts.position
    const beforeRedirect = knobMotion.style.transform
    choose(17)
    assert.equal(widget._parts.position, midway)
    clock.advance(120)
    assert.equal(knobMotion.style.transform, beforeRedirect)
    clock.advance(340)
    clock.advance(357)
    assert.equal(clock.pending(), 0)
    assert.equal(knobMotion.style.transform, 'translateX(0.000%)')
    assert.equal(widget.hasAttribute('data-infinity-glide'), false)
    assert.equal(widget.getAttribute('data-persistent-active'), '0')
    assert.deepEqual(selections.map(s => s.reasoningEffort), ['persistent', 'low'])
    choose(197)
    assert.equal(widget._parts.position, 0)
    clock.advance(370)
    clock.advance(590)
    clock.advance(607)
    assert.equal(knobMotion.style.transform, 'translateX(100.000%)')
    assert.equal(selections.at(-1).reasoningEffort, 'xhigh')
    const count = selections.length
    clickInfinity()
    assert.deepEqual(selections.slice(count).map(s => s.reasoningEffort), ['persistent'])
    assert.equal(widget._parts.reach, 0)
    clock.advance(620)
    clock.advance(730)
    assert.equal(widget._parts.position, 1)
    assert.ok(widget._parts.reach > 0 && widget._parts.reach < 1)
    assert.equal(widget.getAttribute('data-persistent-active'), '0')
    clock.advance(840)
    clock.advance(857)
    assert.equal(widget._parts.reach, 1)
    assert.equal(widget.getAttribute('data-persistent-active'), '1')
    assert.equal(clock.pending(), 0)
  })
})

test('interrupting ∞ cancels the glide; reduced motion goes straight to the endpoint', async () => {
  await withEffortMenu(({ widget, selections, effortStore }) => {
    const { persistentBtn, knobMotion } = widget._parts
    const click = () => persistentBtn.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }))
    const clock = controlEffortFrames(widget)
    click()
    clock.advance(0)
    clock.advance(100)
    click()
    clock.advance(120)
    clock.advance(340)
    clock.advance(357)
    assert.equal(clock.pending(), 0)
    assert.equal(widget.getAttribute('data-persistent-active'), '0')
    assert.equal(knobMotion.style.transform, 'translateX(33.333%)')
    const reduced = controlEffortFrames(widget, true)
    click()
    assert.equal(reduced.pending(), 0)
    assert.equal(knobMotion.style.transform, 'translateX(calc(100.000% + 42px))')
    assert.equal(widget.hasAttribute('data-infinity-glide'), false)
    assert.equal(widget.getAttribute('data-persistent-active'), '1')
    click()
    const last = controlEffortFrames(widget)
    click()
    assert.equal(last.pending(), 1)
    effortStore.update({ enabled: false })
    assert.equal(last.pending(), 0)
    assert.deepEqual(selections.map(s => s.reasoningEffort), ['persistent', 'medium', 'persistent', 'medium', 'persistent'])
  })
})

test('installEffortSliderEngine clicks ∞ to toggle persistent and remembers prior effort', async () => {
  await withEffortMenu(async ({ widget, selections, triggerEffort, effortStore, menu }) => {
    const btn = widget._parts.persistentBtn
    assert.equal(btn.hidden, false)
    assert.equal(btn.getAttribute('aria-pressed'), 'false')
    assert.equal(triggerEffort.getAttribute('data-tweakeroo-persistent-trigger'), null)

    // Click ∞ -> enables persistent and syncs trigger badge.
    btn.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }))
    await new Promise((r) => setTimeout(r, 60))
    assert.deepEqual(selections[0], { provider: 'openai-codex', model: 'gpt-6.3-astra', reasoningEffort: 'persistent' })
    assert.equal(btn.getAttribute('aria-pressed'), 'true')
    assert.equal(triggerEffort.getAttribute('data-tweakeroo-persistent-trigger'), '1')

    // Click ∞ again -> restores remembered prior effort ('medium') and clears trigger badge.
    btn.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }))
    await new Promise((r) => setTimeout(r, 60))
    assert.deepEqual(selections[1], { provider: 'openai-codex', model: 'gpt-6.3-astra', reasoningEffort: 'medium' })
    assert.equal(btn.getAttribute('aria-pressed'), 'false')
    assert.equal(triggerEffort.getAttribute('data-tweakeroo-persistent-trigger'), null)

    // Disabling effortSlider removes styles & widget cleanly.
    effortStore.update({ enabled: false })
    assert.equal(menu.querySelector('.dsh-tweakeroo-effort-widget'), null)
  })
})

test('effort-slider offline demo shows Codex ∞ toggle and never freezes starfield at end of loop', async () => {
  await withFakeDom(async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    // Attach lightweight shadowRoot & Web Animations support to FakeEl for effects scene.
    const proto = Object.getPrototypeOf(root)
    const origGetAnims = proto.getAnimations
    const origAnimate = proto.animate
    const origAttachShadow = proto.attachShadow
    const origAppend = proto.append
    const origReplaceChildren = proto.replaceChildren
    const origShadow = new WeakMap()
    const animRegistry = new WeakMap()
    proto.append = function (...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') this._text += n
        else this.appendChild(n)
      }
    }
    proto.replaceChildren = function (...nodes) {
      this.children = []
      this._text = ''
      this.append(...nodes)
    }
    proto.attachShadow = function () {
      const sr = document.createElement('shadow-root')
      origShadow.set(this, sr)
      return sr
    }
    proto.animate = function () {
      const a = { currentTime: 0, pause() {} }
      return a
    }
    proto.getAnimations = function () {
      let list = animRegistry.get(this)
      if (!list) {
        list = []
        const walk = (node) => {
          for (const c of node.children || []) {
            if (c.classList.contains('tces-star') || c.classList.contains('tces-far-star') || c.classList.contains('tces-persistent-sweep')) {
              list.push({ animationName: 'tces', currentTime: 0, effect: { target: c } })
            }
            walk(c)
          }
        }
        walk(this)
        animRegistry.set(this, list)
      }
      return list
    }

    try {
      const scene = createEffectsScene(root, 'effort-slider', false)
      const menu = root.children[0]
      const shadow = origShadow.get(menu)
      const row = shadow.children[1]
      const value = row.children[0]
      const widget = shadow.children[2]
      const btn = widget._parts.persistentBtn
      assert.equal(btn.hidden, false, 'demo must show the ∞ persistent button')
      assert.equal(animRegistry.has(widget), false, 'initial setup must not force CSS animation resolution')

      scene.seek(0.45)
      assert.equal(animRegistry.has(widget), true, 'resolve CSS clocks once playback advances')
      assert.equal(btn.getAttribute('aria-pressed'), 'false')
      assert.equal(widget.getAttribute('data-persistent-active'), '0')

      const starAnims = widget.getAnimations({ subtree: true }).filter((a) => a.effect.target.classList.contains('tces-star'))
      const sweepAnims = widget.getAnimations({ subtree: true }).filter((a) => a.effect.target.classList.contains('tces-persistent-sweep'))
      assert.ok(starAnims.length > 0, 'star animations must be tracked')
      assert.ok(sweepAnims.length === 1, 'persistent sweep animation must be tracked')

      scene.seek(0.2)
      assert.ok(widget._parts.position > .25 && widget._parts.position < .5)
      assert.equal(widget._parts.reach, 0)
      // The demo also keeps the regular tier at Medium while the knob travels.
      scene.seek(0.71)
      assert.equal(value.textContent, '中')
      assert.equal(widget.hasAttribute('data-infinity-glide'), true)
      assert.equal(btn.getAttribute('aria-pressed'), 'false')
      assert.ok(widget._parts.position > .5 && widget._parts.position < 1)
      assert.ok(widget._parts.reach > 0 && widget._parts.reach < 1)
      scene.seek(0.74)
      assert.equal(widget._parts.position, 1)
      assert.equal(widget.hasAttribute('data-infinity-glide'), false)
      assert.equal(widget._parts.reach, 1)
      assert.equal(btn.getAttribute('aria-pressed'), 'true')
      assert.equal(widget.getAttribute('data-persistent-active'), '1')
      assert.equal(value.textContent, 'Persistent')
      assert.equal(value.getAttribute('data-tweakeroo-persistent-val'), '1')
      const starAt74 = starAnims[0].currentTime
      const sweepAt74 = sweepAnims[0].currentTime

      scene.seek(0.90)
      assert.ok(starAnims[0].currentTime > starAt74, 'starfield must keep advancing past p=0.74')
      assert.ok(sweepAnims[0].currentTime > sweepAt74, 'persistent sweep must keep advancing past p=0.74')
      const starAt90 = starAnims[0].currentTime

      scene.seek(1.0)
      assert.ok(starAnims[0].currentTime > starAt90, 'starfield must keep advancing through p=1.0')
      assert.equal(btn.getAttribute('aria-pressed'), 'true')

      // Rewinding to p=0 resets cleanly out of persistent mode.
      scene.seek(0)
      assert.equal(btn.getAttribute('aria-pressed'), 'false')
      assert.equal(widget.getAttribute('data-persistent-active'), '0')
      assert.equal(value.textContent, '低')
      assert.equal(value.getAttribute('data-tweakeroo-persistent-val'), null)

      scene.destroy()
    } finally {
      proto.getAnimations = origGetAnims
      proto.animate = origAnimate
      proto.attachShadow = origAttachShadow
      proto.append = origAppend
      proto.replaceChildren = origReplaceChildren
    }
  })
})
