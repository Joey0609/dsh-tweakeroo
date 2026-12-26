import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EFFORT_SLIDER_SETTINGS,
  EFFORT_KNOB_SHAPES,
  buildStarfieldWidget,
  createEffortPainter,
  createEffortSliderStore,
  effortIndexFromRatio,
  effortSliderCss,
  installEffortSliderEngine,
  isPersistentEffort,
  parseEffortSliderSettings,
  resolvePersistentToggleTarget,
  splitPersistentEffort,
  syncPersistentTriggerElements,
} from '../src/client/features/composer/effort-slider.js'
import {
  effortShapeFrame, effortShapeKeyIndex, effortShapePointerRatio,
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

test('drag follows the pointer and snaps near all three centres at different zoom levels', () => {
  for (const scale of [1, 1.5, 2.25]) {
    const rect = { left: 43, width: 228 * scale, height: 28 * scale }
    const at = x => effortShapePointerRatio(rect.left + scale * x, rect)
    assert.equal(at(-30), 0)
    assert.equal(at(20), 0)
    assert.equal(at(54), .2)
    assert.equal(at(108), .5)
    assert.equal(at(120), .5)
    assert.equal(at(154), .7)
    assert.equal(at(208), 1)
    assert.equal(at(300), 1)
  }
})

test('morph passes through a circle and leaves no grey tail behind the diamond', () => {
  const start = effortShapeFrame(0), middle = effortShapeFrame(.5), end = effortShapeFrame(1)
  assert.equal(start.fillEdge, '0%')
  assert.equal(start.knobStyle.height, '26px')
  assert.equal(start.knobStyle.borderRadius, '10px')
  assert.equal(effortShapeFrame(.25).knobStyle.borderRadius, '12px')
  assert.equal(middle.fillEdge, null)
  assert.equal(middle.knobStyle.width, middle.knobStyle.height)
  assert.equal(middle.knobStyle.borderRadius, '14px')
  assert.equal(effortShapeFrame(.75).knobStyle.width, '24px')
  assert.equal(end.knobStyle.width, '20px')
  assert.equal(end.knobStyle.transform, 'rotate(45deg)')
  assert.equal(end.fillEdge, '100%')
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

    // Model with persistent (active): ∞ button glows, track dims, valueSpan gets ∞ prefix attr only when text matches.
    valueSpan.textContent = 'Persistent'
    paint(widget, valueSpan, ['low', 'medium', 'high', 'xhigh'], 2, undefined, null, {
      available: true,
      active: true,
      label: 'Persistent',
    })
    assert.equal(widget._parts.persistentBtn.hidden, false)
    assert.equal(widget._parts.persistentBtn.getAttribute('aria-pressed'), 'true')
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

test('installEffortSliderEngine clicks ∞ to toggle persistent and remembers prior effort', async () => {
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
      triggerEffort.textContent = currentEffort === 'persistent' ? 'Persistent' : 'Medium'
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
    await new Promise((r) => setTimeout(r, 60))

    const widget = menu.querySelector('.dsh-tweakeroo-effort-widget')
    assert.ok(widget, 'effort slider widget should mount below effort row')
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

    dispose()
    effortStore.dispose()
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

      // After clicking ∞ (p >= 0.69), ∞ lights up and star/sweep clocks keep advancing all the way to p = 1.0 (never frozen at 0.74!).
      scene.seek(0.74)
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
