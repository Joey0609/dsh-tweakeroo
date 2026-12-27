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

export function loadClientModule() {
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
  const fakeReact = createFakeReact()
  return registered.factory((id) => (id === 'react' ? fakeReact : {}))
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
