// Local + host-synced settings store for dsh-tweakeroo.

import { apiGet, apiPost } from '../services.js'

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
  tempWorkspaceSession: false,
})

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
    return {
      workspaceRecentSort: typeof parsed.workspaceRecentSort === 'boolean'
        ? parsed.workspaceRecentSort
        : DEFAULT_TWEAKS.workspaceRecentSort,
      workspacePinButton: typeof parsed.workspacePinButton === 'boolean'
        ? parsed.workspacePinButton
        : DEFAULT_TWEAKS.workspacePinButton,
      removeTimeContext: typeof parsed.removeTimeContext === 'boolean'
        ? parsed.removeTimeContext
        : DEFAULT_TWEAKS.removeTimeContext,
      tempWorkspaceSession: typeof parsed.tempWorkspaceSession === 'boolean'
        ? parsed.tempWorkspaceSession
        : DEFAULT_TWEAKS.tempWorkspaceSession,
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

  function persistLocal(next) {
    if (storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(TWEAKEROO_SETTINGS_STORAGE_KEY, JSON.stringify(next))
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

  function applyPartial(partial) {
    if (disposed || !partial || typeof partial !== 'object') return
    const next = {
      workspaceRecentSort: typeof partial.workspaceRecentSort === 'boolean'
        ? partial.workspaceRecentSort
        : current.workspaceRecentSort,
      workspacePinButton: typeof partial.workspacePinButton === 'boolean'
        ? partial.workspacePinButton
        : current.workspacePinButton,
      removeTimeContext: typeof partial.removeTimeContext === 'boolean'
        ? partial.removeTimeContext
        : current.removeTimeContext,
      tempWorkspaceSession: typeof partial.tempWorkspaceSession === 'boolean'
        ? partial.tempWorkspaceSession
        : current.tempWorkspaceSession,
    }
    if (
      next.workspaceRecentSort === current.workspaceRecentSort
      && next.workspacePinButton === current.workspacePinButton
      && next.removeTimeContext === current.removeTimeContext
      && next.tempWorkspaceSession === current.tempWorkspaceSession
    ) {
      return
    }
    current = next
    persistLocal(current)
    emit()
  }

  async function syncFromHost() {
    const payload = await apiGet(HOST_SETTINGS_ROUTE, fetchFn, win)
    if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
      applyPartial(payload.settings)
    }
  }

  async function pushHostSetting(patch) {
    const payload = await apiPost(HOST_SETTINGS_ROUTE, patch, fetchFn, win)
    if (payload && payload.ok && payload.settings && typeof payload.settings === 'object') {
      applyPartial(payload.settings)
    }
  }

  function setSetting(key, value) {
    if (current[key] === value) return
    current = { ...current, [key]: value }
    persistLocal(current)
    emit()
    if (key === 'removeTimeContext') {
      void pushHostSetting({ removeTimeContext: Boolean(value) })
    }
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_SETTINGS_STORAGE_KEY) return
    applyPartial(parseTweakerooSettings(event.newValue))
  }
  win?.addEventListener?.('storage', onStorage)

  void syncFromHost()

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
