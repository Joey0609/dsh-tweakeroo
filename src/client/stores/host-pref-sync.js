// Cross-origin client preference sync backed by Host ~/.dsh/tweakeroo.json.
// Ensures Desktop Electron, localhost, and LAN/mobile browsers all share the same
// tweak switches, pinned workspaces, custom prompt presets, and sound/UI settings.

import { apiGet, apiPost } from '../services.js'

export const HOST_PREFS_ROUTE = '/plugins/tweakeroo/settings'

export const SYNCED_PREF_KEYS = Object.freeze([
  'dsh-tweakeroo:settings',
  'dsh-tweakeroo:pinned-workspaces',
  'dsh-tweakeroo:smooth-stream',
  'dsh-tweakeroo:paste-dock',
  'dsh-tweakeroo:effort-slider',
  'dsh-tweakeroo:notify-sound',
  'dsh-tweakeroo:prompt-polish',
  'dsh-tweakeroo:prompt-presets',
])

const SYNCED_KEY_SET = new Set(SYNCED_PREF_KEYS)

export function createHostSyncedStorage(rawStorage, rawWin, fetchFn) {
  const memoryFallback = new Map()
  const storageListeners = new Set()
  const pendingPatch = new Map()
  const userDirtyKeys = new Set()
  let hydrated = false
  let suppressPush = false
  let disposed = false
  let flushTimer = null

  function safeGet(key) {
    if (rawStorage && typeof rawStorage.getItem === 'function') {
      try {
        const val = rawStorage.getItem(key)
        if (val !== null && val !== undefined) return val
      } catch { /* fallback to memory */ }
    }
    return memoryFallback.has(key) ? memoryFallback.get(key) : null
  }

  function safeSetLocal(key, value) {
    const str = String(value)
    memoryFallback.set(key, str)
    if (rawStorage && typeof rawStorage.setItem === 'function') {
      try { rawStorage.setItem(key, str) } catch { /* ignore storage quota/privacy errors */ }
    }
  }

  function notifyStorage(key, newValue) {
    const event = { key, newValue }
    for (const fn of [...storageListeners]) {
      try { fn(event) } catch { /* isolate listener failures */ }
    }
  }

  async function flushPending() {
    if (disposed || pendingPatch.size === 0) return
    const patch = {}
    for (const [k, v] of pendingPatch.entries()) {
      patch[k] = v
    }
    pendingPatch.clear()
    await apiPost(HOST_PREFS_ROUTE, { clientPrefsPatch: patch }, fetchFn, rawWin)
  }

  function scheduleFlush() {
    if (disposed || !hydrated) return
    if (flushTimer !== null) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      void flushPending()
    }, 40)
  }

  const syncedStorage = {
    getItem(key) {
      return safeGet(key)
    },
    setItem(key, value) {
      const str = String(value)
      safeSetLocal(key, str)
      if (!suppressPush && SYNCED_KEY_SET.has(key)) {
        if (!hydrated) userDirtyKeys.add(key)
        pendingPatch.set(key, str)
        scheduleFlush()
      }
    },
    setItemSilent(key, value) {
      safeSetLocal(key, String(value))
    },
  }

  const syncedWin = {
    get location() { return rawWin?.location },
    get fetch() { return typeof rawWin?.fetch === 'function' ? rawWin.fetch.bind(rawWin) : undefined },
    addEventListener(type, fn, opts) {
      if (type === 'storage' && typeof fn === 'function') {
        storageListeners.add(fn)
      }
      rawWin?.addEventListener?.(type, fn, opts)
    },
    removeEventListener(type, fn, opts) {
      if (type === 'storage' && typeof fn === 'function') {
        storageListeners.delete(fn)
      }
      rawWin?.removeEventListener?.(type, fn, opts)
    },
  }

  async function hydrateFromHost() {
    if (disposed) return
    try {
      const payload = await apiGet(HOST_PREFS_ROUTE, fetchFn, rawWin)
      if (disposed) return
      const hostSettings = payload && payload.ok && payload.settings && typeof payload.settings === 'object'
        ? payload.settings
        : null
      const hostPrefs = hostSettings && hostSettings.clientPrefs && typeof hostSettings.clientPrefs === 'object'
        ? hostSettings.clientPrefs
        : {}

      const seedPatch = {}
      suppressPush = true
      try {
        for (const key of SYNCED_PREF_KEYS) {
          if (userDirtyKeys.has(key)) continue
          const hostVal = typeof hostPrefs[key] === 'string' && hostPrefs[key].trim() !== ''
            ? hostPrefs[key]
            : null
          const localVal = safeGet(key)
          if (hostVal !== null) {
            if (hostVal !== localVal) {
              safeSetLocal(key, hostVal)
              notifyStorage(key, hostVal)
            }
          } else if (localVal !== null && localVal.trim() !== '') {
            seedPatch[key] = localVal
          }
        }
      } finally {
        suppressPush = false
      }

      hydrated = true
      for (const [k, v] of Object.entries(seedPatch)) {
        if (!pendingPatch.has(k)) pendingPatch.set(k, v)
      }
      if (pendingPatch.size > 0) {
        await flushPending()
      }
    } catch {
      hydrated = true
    }
  }

  function dispose() {
    disposed = true
    if (flushTimer !== null) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    storageListeners.clear()
    pendingPatch.clear()
    userDirtyKeys.clear()
  }

  return {
    storage: syncedStorage,
    win: syncedWin,
    hydrateFromHost,
    flushPending,
    dispose,
  }
}
