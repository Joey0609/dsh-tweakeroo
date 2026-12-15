// Local + host-synced settings store for dsh-tweakeroo.

import { apiGet, apiPost } from './services.js'

export const WORKSPACE_VIEW_STORAGE_KEY = 'dsh.workspace.view.v5'
export const TWEAKEROO_SETTINGS_STORAGE_KEY = 'dsh-tweakeroo:settings'
export const HOST_SETTINGS_ROUTE = '/plugins/tweakeroo/settings'

const DEFAULT_VIEW_STATE = Object.freeze({
  groupBy: 'workspace',
  orderBy: 'updated',
  archivedFilter: 'default',
})

const DEFAULT_TWEAKS = Object.freeze({
  workspaceRecentSort: false,
  workspacePinButton: false,
  removeTimeContext: false,
  timeContextMode: 'default',
  tempWorkspaceSession: false,
  quickAttachButton: false,
  claudeAttachmentCards: false,
  attachmentCardStyle: 'claude',
})

function sanitizeAttachmentCardStyle(value) {
  return value === 'compact' ? 'compact' : 'claude'
}

function sanitizeTimeContextMode(parsed) {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_TWEAKS.timeContextMode
  if (parsed.timeContextMode === 'default' || parsed.timeContextMode === 'compact' || parsed.timeContextMode === 'remove') {
    return parsed.timeContextMode
  }
  if (typeof parsed.removeTimeContext === 'boolean') {
    return parsed.removeTimeContext ? 'remove' : 'default'
  }
  return DEFAULT_TWEAKS.timeContextMode
}

export function parseWorkspaceViewState(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return DEFAULT_VIEW_STATE
  try {
    const parsed = JSON.parse(raw)
    const state = parsed && typeof parsed === 'object' && parsed.state && typeof parsed.state === 'object'
      ? parsed.state
      : parsed
    if (!state || typeof state !== 'object') return DEFAULT_VIEW_STATE
    const groupBy = state.groupBy === 'workspace' || state.groupBy === 'workspace-tree' || state.groupBy === 'flat'
      ? state.groupBy
      : DEFAULT_VIEW_STATE.groupBy
    const orderBy = state.orderBy === 'manual' || state.orderBy === 'updated'
      ? state.orderBy
      : DEFAULT_VIEW_STATE.orderBy
    const archivedFilter = state.archivedFilter === 'default' || state.archivedFilter === 'show' || state.archivedFilter === 'only'
      ? state.archivedFilter
      : DEFAULT_VIEW_STATE.archivedFilter
    return { groupBy, orderBy, archivedFilter }
  } catch {
    return DEFAULT_VIEW_STATE
  }
}

export function readWorkspaceViewState(storage) {
  if (!storage || typeof storage.getItem !== 'function') return DEFAULT_VIEW_STATE
  try {
    return parseWorkspaceViewState(storage.getItem(WORKSPACE_VIEW_STORAGE_KEY))
  } catch {
    return DEFAULT_VIEW_STATE
  }
}

export function parseTweakerooSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_TWEAKS }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_TWEAKS }
    const timeContextMode = sanitizeTimeContextMode(parsed)
    return {
      workspaceRecentSort: typeof parsed.workspaceRecentSort === 'boolean'
        ? parsed.workspaceRecentSort
        : DEFAULT_TWEAKS.workspaceRecentSort,
      workspacePinButton: typeof parsed.workspacePinButton === 'boolean'
        ? parsed.workspacePinButton
        : DEFAULT_TWEAKS.workspacePinButton,
      removeTimeContext: timeContextMode === 'remove',
      timeContextMode,
      tempWorkspaceSession: typeof parsed.tempWorkspaceSession === 'boolean'
        ? parsed.tempWorkspaceSession
        : DEFAULT_TWEAKS.tempWorkspaceSession,
      quickAttachButton: typeof parsed.quickAttachButton === 'boolean'
        ? parsed.quickAttachButton
        : DEFAULT_TWEAKS.quickAttachButton,
      claudeAttachmentCards: typeof parsed.claudeAttachmentCards === 'boolean'
        ? parsed.claudeAttachmentCards
        : DEFAULT_TWEAKS.claudeAttachmentCards,
      attachmentCardStyle: sanitizeAttachmentCardStyle(parsed.attachmentCardStyle),
    }
  } catch {
    return { ...DEFAULT_TWEAKS }
  }
}

export function createSettingsStore(storage, win, fetchFn) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_TWEAKS }
    try {
      return parseTweakerooSettings(storage.getItem(TWEAKEROO_SETTINGS_STORAGE_KEY))
    } catch {
      return { ...DEFAULT_TWEAKS }
    }
  })()
  const listeners = new Set()
  let disposed = false

  function persistLocal(next, silent = false) {
    if (storage && typeof storage.setItem === 'function') {
      try {
        const serialized = JSON.stringify(next)
        if (silent && typeof storage.setItemSilent === 'function') {
          storage.setItemSilent(TWEAKEROO_SETTINGS_STORAGE_KEY, serialized)
        } else {
          storage.setItem(TWEAKEROO_SETTINGS_STORAGE_KEY, serialized)
        }
      } catch {
        // Ignore storage quota / privacy mode errors.
      }
    }
  }

  function emit() {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function applyPartial(partial, silent = false) {
    if (disposed || !partial || typeof partial !== 'object') return
    const hasMode = partial.timeContextMode === 'default' || partial.timeContextMode === 'compact' || partial.timeContextMode === 'remove'
    const hasRemoveBool = typeof partial.removeTimeContext === 'boolean'
    const nextTimeMode = hasMode
      ? partial.timeContextMode
      : (hasRemoveBool ? (partial.removeTimeContext ? 'remove' : 'default') : current.timeContextMode)
    const next = {
      workspaceRecentSort: typeof partial.workspaceRecentSort === 'boolean'
        ? partial.workspaceRecentSort
        : current.workspaceRecentSort,
      workspacePinButton: typeof partial.workspacePinButton === 'boolean'
        ? partial.workspacePinButton
        : current.workspacePinButton,
      removeTimeContext: nextTimeMode === 'remove',
      timeContextMode: nextTimeMode,
      tempWorkspaceSession: typeof partial.tempWorkspaceSession === 'boolean'
        ? partial.tempWorkspaceSession
        : current.tempWorkspaceSession,
      quickAttachButton: typeof partial.quickAttachButton === 'boolean'
        ? partial.quickAttachButton
        : current.quickAttachButton,
      claudeAttachmentCards: typeof partial.claudeAttachmentCards === 'boolean'
        ? partial.claudeAttachmentCards
        : current.claudeAttachmentCards,
      attachmentCardStyle: partial.attachmentCardStyle !== undefined
        ? sanitizeAttachmentCardStyle(partial.attachmentCardStyle)
        : current.attachmentCardStyle,
    }
    if (
      next.workspaceRecentSort === current.workspaceRecentSort
      && next.workspacePinButton === current.workspacePinButton
      && next.removeTimeContext === current.removeTimeContext
      && next.timeContextMode === current.timeContextMode
      && next.tempWorkspaceSession === current.tempWorkspaceSession
      && next.quickAttachButton === current.quickAttachButton
      && next.claudeAttachmentCards === current.claudeAttachmentCards
      && next.attachmentCardStyle === current.attachmentCardStyle
    ) {
      return
    }
    current = next
    persistLocal(current, silent)
    emit()
  }

  async function syncFromHost() {
    const payload = await apiGet(HOST_SETTINGS_ROUTE, fetchFn, win)
    if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
      const hostPrefsRaw = payload.settings.clientPrefs?.[TWEAKEROO_SETTINGS_STORAGE_KEY]
      const merged = typeof hostPrefsRaw === 'string' && hostPrefsRaw.trim() !== ''
        ? { ...parseTweakerooSettings(hostPrefsRaw), ...payload.settings }
        : payload.settings
      applyPartial(merged, true)
    }
  }

  async function pushHostSetting(patch) {
    const payload = await apiPost(HOST_SETTINGS_ROUTE, patch, fetchFn, win)
    if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
      applyPartial(payload.settings, true)
    }
  }

  function setSetting(key, value) {
    if (key === 'timeContextMode') {
      const mode = value === 'compact' || value === 'remove' ? value : 'default'
      const removeFlag = mode === 'remove'
      if (current.timeContextMode === mode && current.removeTimeContext === removeFlag) return
      current = { ...current, timeContextMode: mode, removeTimeContext: removeFlag }
      persistLocal(current)
      emit()
      void pushHostSetting({ timeContextMode: mode, removeTimeContext: removeFlag })
      return
    }
    if (key === 'removeTimeContext') {
      const removeFlag = Boolean(value)
      const mode = removeFlag ? 'remove' : 'default'
      if (current.removeTimeContext === removeFlag && current.timeContextMode === mode) return
      current = { ...current, removeTimeContext: removeFlag, timeContextMode: mode }
      persistLocal(current)
      emit()
      void pushHostSetting({ removeTimeContext: removeFlag, timeContextMode: mode })
      return
    }
    if (key === 'attachmentCardStyle') {
      const style = sanitizeAttachmentCardStyle(value)
      if (current.attachmentCardStyle === style) return
      current = { ...current, attachmentCardStyle: style }
      persistLocal(current)
      emit()
      return
    }
    if (current[key] === value) return
    current = { ...current, [key]: value }
    persistLocal(current)
    emit()
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_SETTINGS_STORAGE_KEY) return
    applyPartial(parseTweakerooSettings(event.newValue), true)
  }
  win?.addEventListener?.('storage', onStorage)

  // When backed by createHostSyncedStorage, hydrateFromHost() performs the single
  // authoritative initial pull so syncFromHost() never races and writes defaults first.
  if (!(storage && storage.__isHostSynced === true)) {
    void syncFromHost()
  }

  return {
    getSnapshot: () => current,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    setSetting,
    syncFromHost,
    dispose: () => {
      disposed = true
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}
