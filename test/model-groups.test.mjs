import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createMemoryStorage, loadClientModule } from './helpers.mjs'
import {
  FAVORITES_GROUP_ID,
  TWEAKEROO_MODEL_GROUPS_KEY,
  createModelGroupsStore,
  installModelGroupsEngine,
  makeModelFavoriteKey,
  parseModelGroupsSettings,
  resolveGroupExpanded,
} from '../src/client/features/composer/model-groups.js'
import { createHostSyncedStorage, SYNCED_PREF_KEYS } from '../src/client/core/host-pref-sync.js'
import { bindLocale } from '../src/client/core/i18n.js'

// Minimal DOM tree with selector matching, EventTarget bubbling, and child-node manipulation
// so we can run full DOM integration tests of model-groups without browser/jsdom deps.
class MiniNode extends EventTarget {
  constructor(tag, doc, nodeType = 1, text = '') {
    super()
    this.ownerDocument = doc
    this.nodeType = nodeType
    this.tagName = nodeType === 1 ? String(tag).toUpperCase() : undefined
    this.parentElement = null
    this.parentNode = null
    this.childNodes = []
    this.attrs = new Map()
    this.style = {}
    this.className = ''
    this.hidden = false
    this.disabled = false
    this.value = ''
    this._nodeValue = text
    this._scrolled = 0
  }

  get isConnected() {
    let cur = this
    while (cur) {
      if (cur === this.ownerDocument?.body || cur === this.ownerDocument?.head) return true
      cur = cur.parentNode
    }
    return false
  }

  get nodeValue() { return this._nodeValue }
  set nodeValue(v) { this._nodeValue = String(v) }

  get children() { return this.childNodes.filter((n) => n.nodeType === 1) }
  get firstChild() { return this.childNodes[0] || null }
  get firstElementChild() { return this.children[0] || null }

  get textContent() {
    if (this.nodeType === 3) return this._nodeValue
    return this.childNodes.map((n) => n.textContent).join('')
  }
  set textContent(v) {
    for (const c of this.childNodes) { c.parentNode = null; c.parentElement = null }
    this.childNodes = []
    if (v !== '' && v !== null && v !== undefined) {
      const txt = new MiniNode('#text', this.ownerDocument, 3, String(v))
      this.appendChild(txt)
    }
  }

  setAttribute(name, val) { this.attrs.set(name, String(val)) }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null }
  hasAttribute(name) { return this.attrs.has(name) }
  removeAttribute(name) { this.attrs.delete(name) }

  appendChild(child) {
    if (child.parentNode) child.remove()
    child.parentNode = this
    child.parentElement = this.nodeType === 1 ? this : null
    this.childNodes.push(child)
    return child
  }

  insertBefore(child, ref) {
    if (!ref) return this.appendChild(child)
    if (child.parentNode) child.remove()
    const idx = this.childNodes.indexOf(ref)
    child.parentNode = this
    child.parentElement = this.nodeType === 1 ? this : null
    if (idx < 0) this.childNodes.push(child)
    else this.childNodes.splice(idx, 0, child)
    return child
  }

  replaceChildren(...nodes) {
    for (const c of [...this.childNodes]) c.remove()
    for (const n of nodes) this.appendChild(n)
  }

  remove() {
    if (!this.parentNode) return
    const arr = this.parentNode.childNodes
    const idx = arr.indexOf(this)
    if (idx >= 0) arr.splice(idx, 1)
    this.parentNode = null
    this.parentElement = null
  }

  cloneNode(deep = false) {
    const copy = new MiniNode(this.tagName || '#text', this.ownerDocument, this.nodeType, this._nodeValue)
    copy.className = this.className
    for (const [k, v] of this.attrs.entries()) copy.attrs.set(k, v)
    if (deep) {
      for (const c of this.childNodes) copy.appendChild(c.cloneNode(true))
    }
    return copy
  }

  scrollIntoView() { this._scrolled += 1 }

  click() {
    const ev = makeEvent('click', { bubbles: true, cancelable: true })
    dispatchBubbling(this, ev)
  }

  matchesSimple(sel) {
    if (this.nodeType !== 1) return false
    let rest = sel.trim()
    const tagMatch = rest.match(/^([a-zA-Z0-9_-]+)/)
    if (tagMatch) {
      if (this.tagName !== tagMatch[1].toUpperCase()) return false
      rest = rest.slice(tagMatch[1].length)
    }
    const classMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)]
    for (const cm of classMatches) {
      const classes = String(this.className || '').split(/\s+/)
      if (!classes.includes(cm[1])) return false
      rest = rest.replace(cm[0], '')
    }
    const attrMatches = [...rest.matchAll(/\[([^\]=$*^~]+)(?:(\$=|=)"([^"]*)")?\]/g)]
    for (const am of attrMatches) {
      const [, attr, op, val] = am
      if (!this.hasAttribute(attr)) return false
      const actual = this.getAttribute(attr)
      if (op === '=' && actual !== val) return false
      if (op === '$=' && !String(actual).endsWith(val)) return false
    }
    return true
  }

  matchesOne(selector) {
    const tokens = selector.trim().split(/\s+/)
    // Support simple `A > B` and `A B` chains
    const parts = []
    for (let i = 0; i < tokens.length; i += 1) {
      if (tokens[i] === '>') {
        parts.push({ combinator: '>', sel: tokens[++i] })
      } else {
        parts.push({ combinator: parts.length === 0 ? null : ' ', sel: tokens[i] })
      }
    }
    const matchAt = (node, idx) => {
      if (!node || !node.matchesSimple(parts[idx].sel)) return false
      if (idx === 0) return true
      const comb = parts[idx].combinator
      if (comb === '>') return matchAt(node.parentElement, idx - 1)
      let anc = node.parentElement
      while (anc) {
        if (matchAt(anc, idx - 1)) return true
        anc = anc.parentElement
      }
      return false
    }
    return matchAt(this, parts.length - 1)
  }

  matches(selectorList) {
    return selectorList.split(',').some((s) => this.matchesOne(s))
  }

  closest(selectorList) {
    let cur = this
    while (cur && cur.nodeType === 1) {
      if (cur.matches(selectorList)) return cur
      cur = cur.parentElement
    }
    return null
  }

  querySelectorAll(selectorList) {
    const out = []
    const visit = (node) => {
      for (const c of node.children) {
        if (c.matches(selectorList)) out.push(c)
        visit(c)
      }
    }
    visit(this)
    return out
  }

  querySelector(selectorList) {
    return this.querySelectorAll(selectorList)[0] || null
  }
}

function makeEvent(type, extra = {}) {
  const ev = new Event(type, { bubbles: Boolean(extra.bubbles), cancelable: extra.cancelable !== false })
  for (const [k, v] of Object.entries(extra)) {
    if (k !== 'bubbles' && k !== 'cancelable') {
      try { ev[k] = v } catch { Object.defineProperty(ev, k, { value: v, configurable: true }) }
    }
  }
  let stopped = false
  const origStop = ev.stopPropagation.bind(ev)
  ev.stopPropagation = () => { stopped = true; origStop() }
  ev._isStopped = () => stopped
  return ev
}

// Simulate capture + target + bubble phases on our MiniNode tree.
function dispatchBubbling(target, ev) {
  const path = []
  let cur = target
  while (cur) {
    path.push(cur)
    cur = cur.parentNode
  }
  // Track capture vs bubble separately via overridden addEventListener on MiniNode
  for (let i = path.length - 1; i >= 1; i -= 1) {
    if (ev._isStopped()) return ev
    for (const fn of [...(path[i]._captureListeners?.get(ev.type) || [])]) {
      fn.call(path[i], ev)
      if (ev._isStopped()) return ev
    }
  }
  for (let i = 0; i < path.length; i += 1) {
    if (ev._isStopped()) return ev
    for (const fn of [...(path[i]._bubbleListeners?.get(ev.type) || [])]) {
      fn.call(path[i], ev)
      if (ev._isStopped()) return ev
    }
    if (!ev.bubbles) break
  }
  return ev
}

const origAdd = MiniNode.prototype.addEventListener
const origRemove = MiniNode.prototype.removeEventListener
MiniNode.prototype.addEventListener = function (type, fn, opts) {
  const capture = opts === true || Boolean(opts && opts.capture)
  const map = capture
    ? (this._captureListeners || (this._captureListeners = new Map()))
    : (this._bubbleListeners || (this._bubbleListeners = new Map()))
  if (!map.has(type)) map.set(type, new Set())
  map.get(type).add(fn)
  return origAdd.call(this, type, fn, opts)
}
MiniNode.prototype.removeEventListener = function (type, fn, opts) {
  const capture = opts === true || Boolean(opts && opts.capture)
  const map = capture ? this._captureListeners : this._bubbleListeners
  map?.get(type)?.delete(fn)
  return origRemove.call(this, type, fn, opts)
}

function createFakeDoc() {
  const doc = {
    createElement(tag) { return new MiniNode(tag, doc, 1) },
    createElementNS(_ns, tag) { return new MiniNode(tag, doc, 1) },
    createTextNode(text) { return new MiniNode('#text', doc, 3, text) },
    querySelectorAll(sel) {
      return [...doc.head.querySelectorAll(sel), ...doc.body.querySelectorAll(sel)]
    },
    querySelector(sel) {
      return doc.head.querySelector(sel) || doc.body.querySelector(sel)
    },
  }
  doc.head = new MiniNode('head', doc, 1)
  doc.body = new MiniNode('body', doc, 1)
  return doc
}

function buildNativeModelMenu(doc, { currentProvider = 'agy', currentModel = 'gemini-neon', filter = '' } = {}) {
  const catalog = [
    {
      id: 'deepseek-account',
      name: 'DeepSeek 账号',
      models: [
        { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', badge: '1214' },
        { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
      ],
    },
    {
      id: 'deepseek-api',
      name: 'DeepSeek API',
      models: [
        { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', badge: '1214' },
        { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
      ],
    },
    {
      id: 'agy',
      name: 'Antigravity (agy CLI)',
      models: [
        { id: 'gemini-neon', name: 'Gemini Neon' },
        { id: 'gemini-carbon', name: 'Gemini Carbon' },
        { id: 'gemini-helium', name: 'Gemini Helium' },
      ],
    },
  ]

  const surface = doc.createElement('div')
  surface.setAttribute('id', 'r1-menu')
  surface.setAttribute('role', 'group')

  const searchRow = doc.createElement('div')
  const searchInput = doc.createElement('input')
  searchInput.setAttribute('role', 'searchbox')
  searchInput.value = filter
  searchRow.appendChild(searchInput)
  surface.appendChild(searchRow)

  const groupsEl = doc.createElement('div')
  groupsEl.setAttribute('id', 'r1-models')
  groupsEl.setAttribute('role', 'menu')
  surface.appendChild(groupsEl)

  const selectedCalls = []

  function renderCatalog(q = '') {
    const needle = q.trim().toLowerCase()
    const oldSections = groupsEl.children.filter((c) => c.hasAttribute('data-menu-group'))
    for (const s of oldSections) s.remove()

    for (const group of catalog) {
      const models = needle
        ? group.models.filter((m) => m.name.toLowerCase().includes(needle))
        : group.models
      if (models.length === 0) continue

      const section = doc.createElement('section')
      section.setAttribute('role', 'group')
      section.setAttribute('data-menu-group', '')

      const start = doc.createElement('span')
      start.setAttribute('data-menu-group-start', '')
      section.appendChild(start)

      const heading = doc.createElement('div')
      heading.setAttribute('data-menu-group-heading', '')
      heading.appendChild(doc.createTextNode(group.name))
      section.appendChild(heading)

      for (const model of models) {
        const isCurrent = group.id === currentProvider && model.id === currentModel
        const btn = doc.createElement('button')
        btn.setAttribute('type', 'button')
        btn.setAttribute('role', 'menuitemradio')
        btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false')
        btn.setAttribute('title', model.name)
        if (isCurrent) btn.setAttribute('data-highlighted', '')

        const copy = doc.createElement('span')
        copy.className = '_optionCopy_abc'
        const labelHost = doc.createElement('span')
        labelHost.setAttribute('data-provider-id', group.id)
        labelHost.setAttribute('data-model-id', model.id)
        labelHost.textContent = model.badge ? `${model.name} ${model.badge}` : model.name
        copy.appendChild(labelHost)

        const check = doc.createElement('span')
        check.className = '_check_abc'
        if (isCurrent) check.textContent = '✓'

        btn.appendChild(copy)
        btn.appendChild(check)
        btn.addEventListener('click', () => {
          selectedCalls.push({ provider: group.id, model: model.id })
        })
        section.appendChild(btn)
      }
      groupsEl.appendChild(section)
    }
  }

  renderCatalog(filter)
  doc.body.appendChild(surface)
  return { surface, searchInput, groupsEl, selectedCalls, renderCatalog }
}

test('parseModelGroupsSettings defaults OFF and sanitizes favorites & disjoint fold lists', () => {
  assert.deepEqual(parseModelGroupsSettings(null), {
    enabled: false,
    showFavorites: true,
    rememberState: true,
    favorites: [],
    expandedGroups: [],
    collapsedGroups: [],
  })
  assert.deepEqual(parseModelGroupsSettings('invalid-json'), parseModelGroupsSettings(null))

  const parsed = parseModelGroupsSettings(JSON.stringify({
    enabled: true,
    showFavorites: false,
    rememberState: true,
    favorites: [' agy::gemini-neon ', '', 'agy::gemini-neon', 42, 'deepseek-api::deepseek-v4-pro'],
    expandedGroups: ['deepseek-api', 'agy', 'deepseek-api'],
    collapsedGroups: ['agy', 'deepseek-account'],
  }))
  assert.equal(parsed.enabled, true)
  assert.equal(parsed.showFavorites, false)
  assert.equal(parsed.rememberState, true)
  assert.deepEqual(parsed.favorites, ['agy::gemini-neon', 'deepseek-api::deepseek-v4-pro'])
  // `collapsedGroups` wins when a group appears in both lists
  assert.deepEqual(parsed.expandedGroups, ['deepseek-api'])
  assert.deepEqual(parsed.collapsedGroups, ['agy', 'deepseek-account'])
  assert.equal(makeModelFavoriteKey('agy', 'gemini-neon'), 'agy::gemini-neon')
  assert.equal(makeModelFavoriteKey('', 'gemini-neon'), '')
})

test('createModelGroupsStore persists toggles, favorites, group states, reset, and cross-tab sync', () => {
  const { storage } = createMemoryStorage()
  const win = new EventEmitter()
  win.addEventListener = (t, fn) => win.on(t, fn)
  win.removeEventListener = (t, fn) => win.off(t, fn)

  const store = createModelGroupsStore(storage, win)
  assert.equal(store.getSnapshot().enabled, false)

  let notifications = 0
  const unsub = store.subscribe(() => { notifications += 1 })

  store.update({ enabled: true })
  assert.equal(store.getSnapshot().enabled, true)
  assert.equal(store.toggleFavorite('deepseek-api', 'deepseek-v4.1-flash'), true)
  assert.deepEqual(store.getSnapshot().favorites, ['deepseek-api::deepseek-v4.1-flash'])

  store.setGroupExpanded('deepseek-api', true)
  store.setGroupExpanded('agy', false)
  assert.deepEqual(store.getSnapshot().expandedGroups, ['deepseek-api'])
  assert.deepEqual(store.getSnapshot().collapsedGroups, ['agy'])

  // Resetting fold states preserves favorites
  store.resetGroupStates()
  assert.deepEqual(store.getSnapshot().expandedGroups, [])
  assert.deepEqual(store.getSnapshot().collapsedGroups, [])
  assert.deepEqual(store.getSnapshot().favorites, ['deepseek-api::deepseek-v4.1-flash'])

  // Unfavorite removes key cleanly
  assert.equal(store.toggleFavorite('deepseek-api', 'deepseek-v4.1-flash'), false)
  assert.deepEqual(store.getSnapshot().favorites, [])

  // Cross-tab storage event updates snapshot
  win.emit('storage', {
    key: TWEAKEROO_MODEL_GROUPS_KEY,
    newValue: JSON.stringify({ enabled: true, favorites: ['agy::gemini-neon'], expandedGroups: ['deepseek-account'] }),
  })
  assert.deepEqual(store.getSnapshot().favorites, ['agy::gemini-neon'])
  assert.deepEqual(store.getSnapshot().expandedGroups, ['deepseek-account'])
  assert.ok(notifications >= 6)

  unsub()
  store.dispose()
})

test('resolveGroupExpanded honors defaults, rememberState, ephemeral sets, and search auto-expand', () => {
  const base = parseModelGroupsSettings(JSON.stringify({ enabled: true }))
  assert.equal(resolveGroupExpanded(FAVORITES_GROUP_ID, { settings: base }), true)
  assert.equal(resolveGroupExpanded('agy', { isCurrent: true, settings: base }), true)
  assert.equal(resolveGroupExpanded('deepseek-api', { isCurrent: false, settings: base }), false)

  // Persisted fold state overrides defaults when rememberState=true
  const remembered = parseModelGroupsSettings(JSON.stringify({
    enabled: true,
    rememberState: true,
    expandedGroups: ['deepseek-api'],
    collapsedGroups: ['agy', FAVORITES_GROUP_ID],
  }))
  assert.equal(resolveGroupExpanded('deepseek-api', { isCurrent: false, settings: remembered }), true)
  assert.equal(resolveGroupExpanded('agy', { isCurrent: true, settings: remembered }), false)
  assert.equal(resolveGroupExpanded(FAVORITES_GROUP_ID, { settings: remembered }), false)

  // Searching auto-expands every group unless explicitly collapsed mid-search
  assert.equal(resolveGroupExpanded('agy', { isCurrent: true, isSearching: true, settings: remembered }), true)
  assert.equal(resolveGroupExpanded('deepseek-account', { isSearching: true, settings: remembered }), true)
  assert.equal(resolveGroupExpanded('agy', { isSearching: true, settings: remembered, searchCollapsed: new Set(['agy']) }), false)

  // rememberState=false ignores saved lists and uses ephemeral per-open sets
  const ephemeral = parseModelGroupsSettings(JSON.stringify({
    enabled: true,
    rememberState: false,
    expandedGroups: ['deepseek-api'],
    collapsedGroups: ['agy'],
  }))
  assert.equal(resolveGroupExpanded('deepseek-api', { settings: ephemeral }), false)
  assert.equal(resolveGroupExpanded('agy', { isCurrent: true, settings: ephemeral }), true)
  assert.equal(resolveGroupExpanded('deepseek-api', { settings: ephemeral, sessionExpanded: new Set(['deepseek-api']) }), true)
  assert.equal(resolveGroupExpanded('agy', { isCurrent: true, settings: ephemeral, sessionCollapsed: new Set(['agy']) }), false)
})

test('installModelGroupsEngine is a strict no-op when OFF, enhances model menu when ON, supports favorites, search, keyboard, and clean teardown', async () => {
  const cleanupLocale = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale: 'zh' }) } })
  const { storage } = createMemoryStorage()
  const store = createModelGroupsStore(storage, {})
  const doc = createFakeDoc()
  const { surface, searchInput, groupsEl, selectedCalls, renderCatalog } = buildNativeModelMenu(doc)

  const strictLocaleListeners = new Set()
  const strictLocaleSvc = {
    subscribe(fn) {
      strictLocaleListeners.add(fn)
      return () => { strictLocaleListeners.delete(fn) }
    },
  }
  const strictCtx = new Proxy({
    reflect: { get(name) { return name === 'locale' ? strictLocaleSvc : undefined } },
  }, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && prop in target) return Reflect.get(target, prop, receiver)
      if (typeof prop === 'string' && ['locale', 'uiSession', 'remote', 'uiWorkspace', 'connection'].includes(prop)) {
        throw new Error(`cannot get property "${prop}" without inject`)
      }
      return undefined
    },
  })

  const dispose = installModelGroupsEngine(strictCtx, store, doc)
  try {
    // 1. Default OFF: zero style, zero DOM mutation
    assert.equal(doc.head.querySelector('style[data-dsh-tweakeroo-model-groups-style="1"]'), null)
    assert.equal(groupsEl.getAttribute('data-dsh-mg-enhanced'), null)
    assert.equal(groupsEl.querySelector('[data-dsh-mg-star="1"]'), null)

    // 2. Enable: injects style, collapses non-current providers, expands current provider (agy)
    store.update({ enabled: true })
    assert.ok(doc.head.querySelector('style[data-dsh-tweakeroo-model-groups-style="1"]'))
    assert.equal(groupsEl.getAttribute('data-dsh-mg-enhanced'), '1')

    const sections = groupsEl.children.filter((c) => c.hasAttribute('data-menu-group'))
    assert.equal(sections.length, 3)
    assert.equal(sections[0].getAttribute('data-dsh-mg-provider'), 'deepseek-account')
    assert.equal(sections[0].getAttribute('data-dsh-mg-collapsed'), '1')
    assert.equal(sections[0].querySelector('[data-dsh-mg-count="1"]').textContent, '2')
    assert.equal(sections[0].querySelector('[data-dsh-mg-current-dot="1"]'), null)

    assert.equal(sections[1].getAttribute('data-dsh-mg-provider'), 'deepseek-api')
    assert.equal(sections[1].getAttribute('data-dsh-mg-collapsed'), '1')

    assert.equal(sections[2].getAttribute('data-dsh-mg-provider'), 'agy')
    assert.equal(sections[2].getAttribute('data-dsh-mg-expanded'), '1')
    assert.equal(sections[2].getAttribute('data-dsh-mg-collapsed'), '0')
    assert.equal(sections[2].querySelector('[data-dsh-mg-count="1"]').textContent, '3')
    assert.ok(sections[2].querySelector('[data-dsh-mg-current-dot="1"]'))

    // 3. Clicking provider heading prevents mousedown blur and expands + persists group
    const apiHeading = sections[1].querySelector('[data-menu-group-heading]')
    const mdEv = makeEvent('mousedown', { bubbles: true, cancelable: true })
    dispatchBubbling(apiHeading, mdEv)
    assert.equal(mdEv.defaultPrevented, true, 'mousedown on group header must call preventDefault to avoid closing menu')

    apiHeading.click()
    assert.equal(sections[1].getAttribute('data-dsh-mg-expanded'), '1')
    assert.deepEqual(store.getSnapshot().expandedGroups, ['deepseek-api'])

    // 4. Starring a model under DeepSeek API must NOT trigger model selection, and pins top Favorites group
    const apiFlashBtn = sections[1].querySelectorAll('button[role="menuitemradio"]')[0]
    const apiFlashStar = apiFlashBtn.querySelector('[data-dsh-mg-star="1"]')
    assert.ok(apiFlashStar)
    apiFlashStar.click()
    assert.equal(selectedCalls.length, 0, 'clicking star must NOT select model')
    assert.deepEqual(store.getSnapshot().favorites, ['deepseek-api::deepseek-v4.1-flash'])
    assert.equal(apiFlashStar.getAttribute('data-starred'), '1')

    const favSec = groupsEl.firstElementChild
    assert.equal(favSec.getAttribute('data-dsh-mg-favorites'), '1')
    assert.equal(favSec.getAttribute('data-dsh-mg-expanded'), '1')
    assert.equal(favSec.querySelector('[data-dsh-mg-count="1"]').textContent, '1')
    const favRow = favSec.querySelector('[data-dsh-mg-fav-row="1"]')
    assert.ok(favRow)
    assert.ok(favRow.textContent.includes('DeepSeek-V4.1-Flash'))
    assert.ok(favRow.textContent.includes('DeepSeek API'))

    // Clicking the favorite row proxies click to the live native model button
    favRow.click()
    assert.deepEqual(selectedCalls, [{ provider: 'deepseek-api', model: 'deepseek-v4.1-flash' }])

    // Scrolling the model list sets data-stuck on Favorites header so it gets the same frosted backdrop as native headings
    const favHeader = favSec.querySelector('[data-dsh-mg-fav-header="1"]')
    assert.equal(favHeader.hasAttribute('data-stuck'), false)
    groupsEl.scrollTop = 24
    dispatchBubbling(groupsEl, makeEvent('scroll'))
    assert.equal(favHeader.hasAttribute('data-stuck'), true)
    groupsEl.scrollTop = 0
    dispatchBubbling(groupsEl, makeEvent('scroll'))
    assert.equal(favHeader.hasAttribute('data-stuck'), false)

    // 5. Keyboard navigation when collapsed skips hidden models and toggles headers
    const downEv = makeEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    dispatchBubbling(searchInput, downEv)
    assert.equal(downEv.defaultPrevented, true)
    assert.equal(groupsEl.getAttribute('data-dsh-mg-kb'), '1')
    const activeAfterDown = groupsEl.querySelector('[data-dsh-mg-kb-active="1"]')
    assert.ok(activeAfterDown)
    // Starting from checked Gemini Neon (agy[0]), ArrowDown moves to Gemini Carbon (agy[1])
    assert.ok(activeAfterDown.textContent.includes('Gemini Carbon'))

    // 6. Searching auto-expands collapsed groups without mutating saved expandedGroups/collapsedGroups
    const savedExpandedBefore = [...store.getSnapshot().expandedGroups]
    const savedCollapsedBefore = [...store.getSnapshot().collapsedGroups]
    searchInput.value = 'Flash'
    renderCatalog('Flash')
    dispatchBubbling(searchInput, makeEvent('input', { bubbles: true }))
    await Promise.resolve()

    const searchSections = groupsEl.children.filter((c) => c.hasAttribute('data-menu-group'))
    assert.equal(searchSections.length, 2)
    assert.equal(searchSections[0].getAttribute('data-dsh-mg-expanded'), '1', 'collapsed group must auto-expand during search')
    assert.equal(searchSections[1].getAttribute('data-dsh-mg-expanded'), '1')
    assert.deepEqual(store.getSnapshot().expandedGroups, savedExpandedBefore)
    assert.deepEqual(store.getSnapshot().collapsedGroups, savedCollapsedBefore)

    // Clearing search restores saved fold state (deepseek-account collapsed, deepseek-api expanded)
    searchInput.value = ''
    renderCatalog('')
    dispatchBubbling(searchInput, makeEvent('input', { bubbles: true }))
    await Promise.resolve()

    const restoredSections = groupsEl.children.filter((c) => c.hasAttribute('data-menu-group'))
    assert.equal(restoredSections[0].getAttribute('data-dsh-mg-collapsed'), '1')
    assert.equal(restoredSections[1].getAttribute('data-dsh-mg-expanded'), '1')
    assert.equal(restoredSections[2].getAttribute('data-dsh-mg-expanded'), '1')

    // 7. Unrelated root menu (pane === 'root') is untouched
    const rootMenu = doc.createElement('div')
    rootMenu.setAttribute('role', 'menu')
    const effortRow = doc.createElement('button')
    effortRow.setAttribute('role', 'menuitem')
    effortRow.textContent = '思考程度'
    rootMenu.appendChild(effortRow)
    doc.body.appendChild(rootMenu)
    assert.equal(rootMenu.getAttribute('data-dsh-mg-enhanced'), null)

    // 8. Disabling cleans up all injected DOM and styles cleanly
    store.update({ enabled: false })
    assert.equal(doc.head.querySelector('style[data-dsh-tweakeroo-model-groups-style="1"]'), null)
    assert.equal(groupsEl.getAttribute('data-dsh-mg-enhanced'), null)
    assert.equal(groupsEl.querySelector('[data-dsh-mg-favorites="1"]'), null)
    assert.equal(groupsEl.querySelector('[data-dsh-mg-star="1"]'), null)
    assert.equal(groupsEl.querySelector('[data-dsh-mg-caret="1"]'), null)
    assert.equal(groupsEl.querySelector('[data-dsh-mg-meta="1"]'), null)
  } finally {
    dispose()
    store.dispose()
    cleanupLocale()
  }
})

test('model-groups preferences sync through createHostSyncedStorage and client bundle exports', async () => {
  assert.ok(SYNCED_PREF_KEYS.includes(TWEAKEROO_MODEL_GROUPS_KEY))
  const mod = loadClientModule()
  assert.equal(mod.TWEAKEROO_MODEL_GROUPS_KEY, TWEAKEROO_MODEL_GROUPS_KEY)
  assert.equal(typeof mod.createModelGroupsStore, 'function')
  assert.equal(typeof mod.installModelGroupsEngine, 'function')

  const { storage: rawStorage } = createMemoryStorage()
  const posts = []
  const fakeFetch = async (_url, init) => {
    if (!init || init.method !== 'POST') {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          settings: {
            clientPrefs: {
              [TWEAKEROO_MODEL_GROUPS_KEY]: JSON.stringify({
                enabled: true,
                favorites: ['agy::gemini-neon'],
                collapsedGroups: ['deepseek-account'],
              }),
            },
          },
        }),
      }
    }
    posts.push(JSON.parse(init.body))
    return { ok: true, json: async () => ({ ok: true }) }
  }

  const hostSync = createHostSyncedStorage(rawStorage, { location: { origin: 'http://127.0.0.1:3000' } }, fakeFetch)
  const store = createModelGroupsStore(hostSync.storage, hostSync.win)
  try {
    await hostSync.hydrateFromHost()
    assert.equal(store.getSnapshot().enabled, true)
    assert.deepEqual(store.getSnapshot().favorites, ['agy::gemini-neon'])
    assert.deepEqual(store.getSnapshot().collapsedGroups, ['deepseek-account'])

    store.toggleFavorite('deepseek-api', 'deepseek-v4-pro')
    await hostSync.flushPending()
    assert.equal(posts.length, 1)
    const synced = JSON.parse(posts[0].clientPrefsPatch[TWEAKEROO_MODEL_GROUPS_KEY])
    assert.deepEqual(synced.favorites, ['agy::gemini-neon', 'deepseek-api::deepseek-v4-pro'])
  } finally {
    store.dispose()
    hostSync.dispose()
  }
})

test('installModelGroupsEngine detects DSH 0.3 <div data-document-portal><div data-model-menu> drill-in transition', async () => {
  const cleanupLocale = bindLocale({ locale: { register() {}, getSnapshot: () => ({ locale: 'zh' }) } })
  const { storage } = createMemoryStorage()
  const store = createModelGroupsStore(storage, {})
  store.update({ enabled: true })

  const doc = createFakeDoc()
  const docClickListeners = new Set()
  doc.addEventListener = (type, fn) => { if (type === 'click') docClickListeners.add(fn) }
  doc.removeEventListener = (type, fn) => { if (type === 'click') docClickListeners.delete(fn) }

  // Install a lightweight fake MutationObserver to exercise real body -> portal -> drill-in detection
  const prevMO = globalThis.MutationObserver
  const observers = []
  globalThis.MutationObserver = class FakeMO {
    constructor(cb) { this.cb = cb; this.target = null; this.targets = new Set(); observers.push(this) }
    observe(target) { this.target = target; this.targets.add(target) }
    disconnect() { this.target = null; this.targets.clear() }
    takeRecords() { return [] }
    trigger() { if (this.target) this.cb([], this) }
  }

  const dispose = installModelGroupsEngine({}, store, doc)
  try {
    // Step 1: DSH 0.3 DocumentPortal mounts <div data-document-portal> containing root pane MenuSurface
    const portalLayer = doc.createElement('div')
    portalLayer.setAttribute('data-document-portal', '')
    doc.body.appendChild(portalLayer)
    observers.find(o => o.target === doc.body).trigger()
    const portalObserver = observers.find(o => o.target === portalLayer)
    assert.ok(portalObserver)
    const original = doc.querySelectorAll.bind(doc)
    let scans = 0
    doc.querySelectorAll = selector => { scans++; return original(selector) }
    portalObserver.cb([{ type:'childList', addedNodes:[doc.createTextNode('unrelated')] }])
    await Promise.resolve()
    assert.equal(scans, 0, 'text changes in other popovers must not rescan the document')
    const surface = doc.createElement('div')
    surface.setAttribute('data-model-menu', '')
    surface.setAttribute('id', 'r9-menu')
    surface.setAttribute('role', 'menu')
    const modelCell = doc.createElement('button')
    modelCell.setAttribute('role', 'menuitem')
    modelCell.textContent = '模型'
    surface.appendChild(modelCell)
    portalLayer.appendChild(surface)

    // Body observer fires when portal layer appends to body
    observers.filter((o) => o.target === doc.body).forEach((o) => o.trigger())
    await Promise.resolve()

    // Confirm menuObserver attached directly to [data-model-menu] inside data-document-portal
    const menuObs = observers.find((o) => o.target === surface)
    assert.ok(menuObs, 'must attach menuObserver to [data-model-menu] inside [data-document-portal]')

    // Step 2: User drills into pane='model' inside the same MenuSurface
    modelCell.remove()
    surface.setAttribute('role', 'group')
    const built = buildNativeModelMenu(doc)
    // Move built groupsEl into our portal surface
    built.surface.remove()
    surface.appendChild(built.searchInput.parentElement)
    surface.appendChild(built.groupsEl)

    menuObs.trigger()
    await Promise.resolve()

    assert.equal(built.groupsEl.getAttribute('data-dsh-mg-enhanced'), '1')
    const sections = built.groupsEl.children.filter((c) => c.hasAttribute('data-menu-group'))
    assert.equal(sections[0].getAttribute('data-dsh-mg-collapsed'), '1')
    assert.equal(sections[2].getAttribute('data-dsh-mg-expanded'), '1')
    assert.ok(menuObs.targets.has(portalLayer))
    assert.equal(built.groupsEl._bubbleListeners.get('scroll').size, 1)
    const priorScans = scans
    menuObs.cb([{ type:'childList', target:portalLayer, addedNodes:[] }])
    await Promise.resolve()
    assert.equal(scans, priorScans, 'ignore unrelated portal siblings')
    // Escape closes the menu without a body mutation or an outside click.
    surface.remove()
    menuObs.cb([{ type:'childList', target:portalLayer, removedNodes:[surface] }])
    await Promise.resolve()
    assert.equal(menuObs.targets.size, 0)
    assert.equal(built.groupsEl._bubbleListeners.get('scroll').size, 0)
    assert.equal(built.searchInput._bubbleListeners.get('input').size, 0)
  } finally {
    dispose()
    store.dispose()
    cleanupLocale()
    globalThis.MutationObserver = prevMO
  }
})
