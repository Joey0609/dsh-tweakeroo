// Cross-origin client preference sync backed by Host ~/.dsh/tweakeroo.json.
// Ensures Desktop Electron, localhost, and LAN/mobile browsers all share the same
// tweak switches, pinned workspaces, custom prompt presets, and sound/UI settings.

import { apiGet, apiPost } from './services.js'
import { TWEAK_OPTIONS } from './tweak-options.js'

export const HOST_PREFS_ROUTE = '/plugins/tweakeroo/settings'

export const SYNCED_PREF_KEYS = Object.freeze([
  'dsh-tweakeroo:settings',
  'dsh-tweakeroo:pinned-workspaces',
  'dsh-tweakeroo:smooth-stream',
  'dsh-tweakeroo:paste-dock',
  'dsh-tweakeroo:effort-slider',
  'dsh-tweakeroo:model-groups',
  'dsh-tweakeroo:notify-sound',
  'dsh-tweakeroo:prompt-polish',
  'dsh-tweakeroo:prompt-presets',
])

const SYNCED_KEY_SET = new Set(SYNCED_PREF_KEYS)

// Detect whether a serialized local preference snapshot is strictly default/empty,
// so a fresh or upgraded origin never seeds all-OFF defaults into Host clientPrefs.
function isAllDefaultPrefSnapshot(key, rawValue) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') return true
  try {
    const parsed = JSON.parse(rawValue)
    if (key === 'dsh-tweakeroo:pinned-workspaces') {
      return !Array.isArray(parsed) || parsed.length === 0
    }
    if (!parsed || typeof parsed !== 'object') return true
    if (key === 'dsh-tweakeroo:settings') {
      return parsed.workspaceRecentSort !== true
        && parsed.workspaceRunningFirst !== true
        && parsed.workspacePinButton !== true
        && parsed.tempWorkspaceSession !== true
        && parsed.quickAttachButton !== true
        && parsed.smartList !== true
        && parsed.composerEasterEggs !== true
        && TWEAK_OPTIONS.every(([key]) => parsed[key] !== true)
        && !Object.keys(parsed.workspaceAppearanceMap || {}).length
        && !(Array.isArray(parsed.workspaceEmojiSlots) && parsed.workspaceEmojiSlots.some(Boolean))
        && !(typeof parsed.activeSessionColor === 'string' && /^#[a-f0-9]{6}$/i.test(parsed.activeSessionColor))
        && parsed.preciseCacheHit !== true
        && parsed.archiveDelete !== true
        && parsed.connectorMonitor !== true
        && parsed.sessionFind !== true
        && parsed.followupSuggestions !== true
        && parsed.followupPosition !== 'input'
        && parsed.enterForNewline !== true
        && parsed.claudeAttachmentCards !== true
        && (parsed.attachmentCardStyle === undefined || parsed.attachmentCardStyle === 'claude')
        && parsed.removeTimeContext !== true
        && (parsed.timeContextMode === undefined || parsed.timeContextMode === 'default')
    }
    if (key === 'dsh-tweakeroo:notify-sound') {
      return (parsed.turnCompleteNotify === undefined || parsed.turnCompleteNotify === 'off')
        && (parsed.approvalNotify === undefined || parsed.approvalNotify === 'off')
        && (parsed.questionNotify === undefined || parsed.questionNotify === 'off')
        && !parsed.turnCompleteFlash && !parsed.approvalFlash && !parsed.questionFlash
        && !parsed.taskbarBadge
        && (parsed.soundTurnComplete === undefined || parsed.soundTurnComplete === 'none')
        && (parsed.soundApproval === undefined || parsed.soundApproval === 'none')
        && (parsed.soundQuestion === undefined || parsed.soundQuestion === 'none')
    }
    if (key === 'dsh-tweakeroo:prompt-presets') {
      return parsed.enabled !== true
        && (!Array.isArray(parsed.customPresets) || parsed.customPresets.length === 0)
        && (!Array.isArray(parsed.pinnedIds) || parsed.pinnedIds.length === 0)
    }
    if (key === 'dsh-tweakeroo:model-groups') {
      return parsed.enabled !== true
        && (!Array.isArray(parsed.favorites) || parsed.favorites.length === 0)
        && (!Array.isArray(parsed.expandedGroups) || parsed.expandedGroups.length === 0)
        && (!Array.isArray(parsed.collapsedGroups) || parsed.collapsedGroups.length === 0)
    }
    if (typeof parsed.enabled === 'boolean') {
      return parsed.enabled !== true
    }
    return false
  } catch {
    return true
  }
}

function mergeHostTimeContextIntoSettingsRaw(raw, hostSettings) {
  if (!hostSettings || typeof hostSettings !== 'object') return raw
  const hasMode = hostSettings.timeContextMode === 'default'
    || hostSettings.timeContextMode === 'compact'
    || hostSettings.timeContextMode === 'remove'
  const hasBool = typeof hostSettings.removeTimeContext === 'boolean'
  if (!hasMode && !hasBool) return raw
  const mode = hasMode ? hostSettings.timeContextMode : (hostSettings.removeTimeContext ? 'remove' : 'default')
  let base = {}
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') base = parsed
    } catch { /* ignore */ }
  }
  const merged = {
    workspaceRecentSort: base.workspaceRecentSort === true,
    workspaceRunningFirst: base.workspaceRunningFirst === true,
    workspacePinButton: base.workspacePinButton === true,
    tempWorkspaceSession: base.tempWorkspaceSession === true,
    quickAttachButton: base.quickAttachButton === true,
    smartList: base.smartList === true,
    preciseCacheHit: base.preciseCacheHit === true,
    archiveDelete: base.archiveDelete === true,
    connectorMonitor: base.connectorMonitor === true,
    sessionFind: base.sessionFind === true,
    enterForNewline: base.enterForNewline === true,
    ...base,
    timeContextMode: mode,
    removeTimeContext: mode === 'remove',
  }
  return JSON.stringify(merged)
}

/**
 * Wrap browser `localStorage` so tweakeroo preference keys stay synchronized
 * with the Host while isolating listeners and quota failures.
 */
export function createHostSyncedStorage(rawStorage, rawWin, fetchFn) {
  const memoryFallback = new Map()
  const storageListeners = new Set()
  // Runtime capability, never persisted or inferred from a saved search switch.
  const searchListeners = new Set()
  let hasSessionSearch = false
  const sessionSearchAvailable = {
    getSnapshot: () => hasSessionSearch,
    subscribe(fn) {
      searchListeners.add(fn)
      return () => searchListeners.delete(fn)
    },
  }
  const pendingPatch = new Map()
  const userDirtyKeys = new Set()
  let hydrated = false
  let suppressPush = false
  let disposed = false
  let flushTimer = null
  let inflightHydrate = null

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

  let lastHydrateFailAt = 0
  let retryTimer = null
  let retryCount = 0

  function clearRetryTimer() {
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  function scheduleRetry(delayMs) {
    if (disposed || retryTimer !== null) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (disposed) return
      if (!hydrated) {
        void hydrateFromHost()
      } else if (pendingPatch.size > 0) {
        void flushPending()
      }
    }, Math.max(100, delayMs))
    if (typeof retryTimer?.unref === 'function') retryTimer.unref()
  }

  async function flushPending() {
    if (disposed || pendingPatch.size === 0) return
    const patch = {}
    for (const [k, v] of pendingPatch.entries()) {
      patch[k] = v
      userDirtyKeys.delete(k)
    }
    pendingPatch.clear()
    const res = await apiPost(HOST_PREFS_ROUTE, { clientPrefsPatch: patch }, fetchFn, rawWin)
    if (!res || !res.ok) {
      for (const [k, v] of Object.entries(patch)) {
        if (!pendingPatch.has(k)) {
          pendingPatch.set(k, v)
          if (!hydrated) userDirtyKeys.add(k)
        }
      }
      if (retryCount < 3) {
        retryCount += 1
        scheduleRetry(5000 * retryCount)
      }
      return
    }
    retryCount = 0
    clearRetryTimer()
  }

  function scheduleFlush() {
    if (disposed) return
    if (!hydrated) {
      // Retry hydration with a cooldown timer so pending edits sync once Host recovers without spamming GET.
      const elapsed = Date.now() - lastHydrateFailAt
      if (elapsed >= 5000) {
        void hydrateFromHost()
      } else {
        scheduleRetry(5000 - elapsed)
      }
      return
    }
    if (flushTimer !== null) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      void flushPending()
    }, 40)
  }

  const syncedStorage = {
    __isHostSynced: true,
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

  function noteHydrateFailure() {
    lastHydrateFailAt = Date.now()
    if (!hydrated && pendingPatch.size > 0 && retryCount < 3) {
      retryCount += 1
      scheduleRetry(5000 * retryCount)
    }
  }

  function hydrateFromHost() {
    if (disposed) return Promise.resolve()
    if (inflightHydrate) return inflightHydrate
    inflightHydrate = (async () => {
      try {
        const payload = await apiGet(HOST_PREFS_ROUTE, fetchFn, rawWin)
        if (disposed) return
        const hostSettings = payload && payload.ok && payload.settings && typeof payload.settings === 'object'
          ? payload.settings
          : null
        if (!hostSettings) {
          // Do not seed local preferences or mark hydrated when Host state could not be fetched.
          noteHydrateFailure()
          return
        }
        const available = payload.capabilities?.sessionSearch === true
        if (hasSessionSearch && !available) setSearchAvailable(false)
        lastHydrateFailAt = 0
        retryCount = 0
        clearRetryTimer()
        const hostPrefs = hostSettings.clientPrefs && typeof hostSettings.clientPrefs === 'object'
          ? hostSettings.clientPrefs
          : {}

        const seedPatch = {}
        suppressPush = true
        try {
          for (const key of SYNCED_PREF_KEYS) {
            if (userDirtyKeys.has(key) || pendingPatch.has(key)) continue
            const hostVal = typeof hostPrefs[key] === 'string' && hostPrefs[key].trim() !== ''
              ? hostPrefs[key]
              : null
            const localVal = safeGet(key)
            if (hostVal !== null) {
              const effectiveHostVal = key === 'dsh-tweakeroo:settings'
                ? mergeHostTimeContextIntoSettingsRaw(hostVal, hostSettings)
                : hostVal
              if (effectiveHostVal !== localVal) {
                safeSetLocal(key, effectiveHostVal)
                notifyStorage(key, effectiveHostVal)
              }
            } else if (!hydrated && localVal !== null && localVal.trim() !== '' && !isAllDefaultPrefSnapshot(key, localVal)) {
              seedPatch[key] = localVal
            } else if (key === 'dsh-tweakeroo:settings' && hostSettings) {
              // Host has top-level timeContextMode (e.g. upgraded from v1.0.1) without clientPrefs yet:
              // reflect it locally without seeding all-OFF booleans back to Host.
              const mergedLocal = mergeHostTimeContextIntoSettingsRaw(localVal, hostSettings)
              if (mergedLocal !== localVal && !isAllDefaultPrefSnapshot(key, mergedLocal)) {
                safeSetLocal(key, mergedLocal)
                notifyStorage(key, mergedLocal)
              }
            }
          }
        } finally {
          suppressPush = false
        }

        hydrated = true
        if (!hasSessionSearch && available) setSearchAvailable(true)
        for (const [k, v] of Object.entries(seedPatch)) {
          if (!pendingPatch.has(k)) pendingPatch.set(k, v)
        }
        if (pendingPatch.size > 0) {
          await flushPending()
        }
      } catch {
        // Leave hydrated false so transient errors never trigger stale local seeding.
        noteHydrateFailure()
      } finally {
        inflightHydrate = null
      }
    })()
    return inflightHydrate
  }

  function setSearchAvailable(value) {
    hasSessionSearch = value
    for (const fn of [...searchListeners]) {
      try { fn() } catch { /* isolate listener failures */ }
    }
  }

  function dispose() {
    disposed = true
    if (flushTimer !== null) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    clearRetryTimer()
    storageListeners.clear()
    searchListeners.clear()
    pendingPatch.clear()
    userDirtyKeys.clear()
  }

  return {
    storage: syncedStorage,
    win: syncedWin,
    sessionSearchAvailable,
    hydrateFromHost,
    flushPending,
    dispose,
  }
}
