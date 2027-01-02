// Shared test helpers for dsh-tweakeroo unit & integration tests.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

export function fakeMutationObserver(observers) {
  return class FakeMO {
    constructor(cb) { this.cb = cb; this.target = null; this.targets = new Set(); observers.push(this) }
    observe(target) { this.target = target; this.targets.add(target) }
    disconnect() { this.target = null; this.targets.clear() }
    takeRecords() { return [] }
    trigger(records = []) { if (this.target) this.cb(records, this) }
  }
}

export function createFakeReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children }
    },
    useRef(init) { return { current: init } },
    useState(init) {
      return [typeof init === 'function' ? init() : init, () => {}]
    },
    useEffect() {},
    useCallback(fn) { return fn },
    useMemo(fn) { return fn() },
    useSyncExternalStore(subscribe, getSnapshot) {
      return getSnapshot()
    },
  }
}

export function loadClientModule(react = createFakeReact()) {
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  let registered = null
  const prevWindow = globalThis.window
  globalThis.window = {
    __ModuleLoader__: {
      load(spec) {
        registered = spec
      },
    },
  }
  try {
    vm.runInThisContext(code, { filename: 'lib/client.js' })
  } finally {
    if (prevWindow === undefined) delete globalThis.window
    else globalThis.window = prevWindow
  }
  assert.ok(registered, 'client.js must register with window.__ModuleLoader__.load')
  assert.equal(registered.id, 'dsh-tweakeroo')
  assert.equal(typeof registered.factory, 'function')
  return registered.factory((id) => (id === 'react' ? react : {}))
}

export function makeSession(id, updatedAt, extra = {}) {
  return {
    id,
    updatedAt,
    blank: false,
    origin: 'user',
    retainedBy: {},
    ...extra,
  }
}

export function makeWorkspace(workspaceId, path, sessionIds) {
  return {
    workspaceId,
    path,
    title: workspaceId,
    sessionIds,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

export function createMemoryStorage() {
  const map = new Map()
  const proto = {
    getItem(k) { return map.has(k) ? map.get(k) : null },
    setItem(k, v) { map.set(k, String(v)) },
  }
  return { storage: Object.create(proto), proto, map }
}

export function makeDemoHost() {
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
  const visible = node => node.style.opacity === '0' ? '' : [node.textContent, ...node.children.map(visible)].join(' ')
  return { doc, host, step, motion, pending: () => tick, textWrites: () => writes, visibleText: () => visible(host) }
}
