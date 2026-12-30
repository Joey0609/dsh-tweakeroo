// Local + host-synced settings store for dsh-tweakeroo.

import { apiGet, apiPost } from './services.js'
import { followupOptions } from '../../host/services/followup-options.js'
import { TWEAK_OPTIONS, readTweakSwitches } from './tweak-options.js'
import { normalizeWorkspaceAppearanceMap, normalizeWorkspaceEmojiSlots, normalizeActiveSessionColor } from '../features/workspace/appearance.js'

export const WORKSPACE_VIEW_STORAGE_KEY = 'dsh.workspace.view.v5'
export const TWEAKEROO_SETTINGS_STORAGE_KEY = 'dsh-tweakeroo:settings'
export const HOST_SETTINGS_ROUTE = '/plugins/tweakeroo/settings'

const DEFAULT_VIEW_STATE = Object.freeze({
  groupBy: 'workspace',
  orderBy: 'updated',
  archivedFilter: 'default',
})

function normalizeSessionSearch(value) {
  return {
    enabled: value?.enabled === true,
    includeUser: value?.includeUser !== false,
    includeAssistant: value?.includeAssistant === true,
    includeTools: value?.includeTools === true,
    includeArchived: value?.includeArchived === true,
    highlight: value?.highlight !== false,
    currentWorkspace: value?.currentWorkspace === true,
  }
}

const DEFAULT_TWEAKS = Object.freeze({
  ...readTweakSwitches(),
  workspaceAppearanceMap: Object.freeze({}),
  workspaceEmojiSlots: Object.freeze([]),
  activeSessionColor: '',
  sessionSearch: Object.freeze(normalizeSessionSearch()),
  workspaceRecentSort: false,
  workspaceRunningFirst: false,
  workspacePinButton: false,
  removeTimeContext: false,
  timeContextMode: 'default',
  tempWorkspaceSession: false,
  quickAttachButton: false,
  smartList: false,
  composerEasterEggs: false,
  preciseCacheHit: false,
  archiveDelete: false,
  connectorMonitor: false,
  sessionFind: false,
  enterForNewline: false,
  claudeAttachmentCards: false,
  attachmentCardStyle: 'claude',
  followupSuggestions: false,
  followupCount: 3,
  followupPosition: 'tail',
  selectionFollowup: false,
  suggestionOptions: Object.freeze(followupOptions()),
  selectionOptions: Object.freeze(followupOptions(null, true)),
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
      ...readTweakSwitches(parsed),
      workspaceAppearanceMap: normalizeWorkspaceAppearanceMap(parsed.workspaceAppearanceMap),
      workspaceEmojiSlots: normalizeWorkspaceEmojiSlots(parsed.workspaceEmojiSlots),
      activeSessionColor: normalizeActiveSessionColor(parsed.activeSessionColor),
      workspaceRecentSort: typeof parsed.workspaceRecentSort === 'boolean'
        ? parsed.workspaceRecentSort
        : DEFAULT_TWEAKS.workspaceRecentSort,
      workspaceRunningFirst: parsed.workspaceRunningFirst === true,
      workspacePinButton: typeof parsed.workspacePinButton === 'boolean'
        ? parsed.workspacePinButton
        : DEFAULT_TWEAKS.workspacePinButton,
      removeTimeContext: timeContextMode === 'remove',
      timeContextMode,
      sessionSearch: normalizeSessionSearch(parsed.sessionSearch),
      tempWorkspaceSession: typeof parsed.tempWorkspaceSession === 'boolean'
        ? parsed.tempWorkspaceSession
        : DEFAULT_TWEAKS.tempWorkspaceSession,
      quickAttachButton: typeof parsed.quickAttachButton === 'boolean'
        ? parsed.quickAttachButton
        : DEFAULT_TWEAKS.quickAttachButton,
      smartList: parsed.smartList === true,
      composerEasterEggs: parsed.composerEasterEggs === true,
      preciseCacheHit: parsed.preciseCacheHit === true,
      archiveDelete: parsed.archiveDelete === true,
      connectorMonitor: parsed.connectorMonitor === true,
      sessionFind: parsed.sessionFind === true,
      enterForNewline: parsed.enterForNewline === true,
      claudeAttachmentCards: typeof parsed.claudeAttachmentCards === 'boolean'
        ? parsed.claudeAttachmentCards
        : DEFAULT_TWEAKS.claudeAttachmentCards,
      attachmentCardStyle: sanitizeAttachmentCardStyle(parsed.attachmentCardStyle),
      followupSuggestions: parsed.followupSuggestions === true,
      followupCount: [1, 2, 3].includes(parsed.followupCount) ? parsed.followupCount : DEFAULT_TWEAKS.followupCount,
      followupPosition: parsed.followupPosition === 'input' ? 'input' : 'tail',
      selectionFollowup: parsed.selectionFollowup === true,
      suggestionOptions: followupOptions(parsed.suggestionOptions),
      selectionOptions: followupOptions(parsed.selectionOptions, true),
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
  // Only the workspace picker consumes these two collections. Other features
  // (including per-message React subscribers) need a stable snapshot on picks.
  function featureSettings({ workspaceAppearanceMap, workspaceEmojiSlots, ...rest }) { return rest }
  let featureSnapshot = featureSettings(current)
  const featureListeners = new Set()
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

  function notify(subscribers) {
    for (const fn of [...subscribers]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function emit(appearanceOnly = false) {
    if (!appearanceOnly) featureSnapshot = featureSettings(current)
    notify(listeners)
    if (!appearanceOnly) notify(featureListeners)
  }

  function applyPartial(partial, silent = false) {
    if (disposed || !partial || typeof partial !== 'object') return
    const hasMode = partial.timeContextMode === 'default' || partial.timeContextMode === 'compact' || partial.timeContextMode === 'remove'
    const hasRemoveBool = typeof partial.removeTimeContext === 'boolean'
    const nextTimeMode = hasMode
      ? partial.timeContextMode
      : (hasRemoveBool ? (partial.removeTimeContext ? 'remove' : 'default') : current.timeContextMode)
    const next = {
      ...readTweakSwitches(partial, current),
      workspaceAppearanceMap: partial.workspaceAppearanceMap === undefined ? current.workspaceAppearanceMap
        : normalizeWorkspaceAppearanceMap(partial.workspaceAppearanceMap),
      workspaceEmojiSlots: partial.workspaceEmojiSlots === undefined ? current.workspaceEmojiSlots
        : normalizeWorkspaceEmojiSlots(partial.workspaceEmojiSlots),
      activeSessionColor: partial.activeSessionColor === undefined ? current.activeSessionColor : normalizeActiveSessionColor(partial.activeSessionColor),
      composerEasterEggs: typeof partial.composerEasterEggs === 'boolean' ? partial.composerEasterEggs : current.composerEasterEggs,
      sessionSearch: partial.sessionSearch ? normalizeSessionSearch(partial.sessionSearch) : current.sessionSearch,
      suggestionOptions: partial.suggestionOptions ? followupOptions(partial.suggestionOptions) : current.suggestionOptions,
      selectionOptions: partial.selectionOptions ? followupOptions(partial.selectionOptions, true) : current.selectionOptions,
      followupSuggestions: typeof partial.followupSuggestions === 'boolean' ? partial.followupSuggestions : current.followupSuggestions,
      selectionFollowup: typeof partial.selectionFollowup === 'boolean' ? partial.selectionFollowup : current.selectionFollowup,
      followupCount: [1, 2, 3].includes(partial.followupCount) ? partial.followupCount : current.followupCount,
      followupPosition: ['tail', 'input'].includes(partial.followupPosition) ? partial.followupPosition : current.followupPosition,
      workspaceRecentSort: typeof partial.workspaceRecentSort === 'boolean'
        ? partial.workspaceRecentSort
        : current.workspaceRecentSort,
      workspaceRunningFirst: typeof partial.workspaceRunningFirst === 'boolean' ? partial.workspaceRunningFirst : current.workspaceRunningFirst,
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
      smartList: typeof partial.smartList === 'boolean' ? partial.smartList : current.smartList,
      preciseCacheHit: typeof partial.preciseCacheHit === 'boolean' ? partial.preciseCacheHit : current.preciseCacheHit,
      archiveDelete: typeof partial.archiveDelete === 'boolean' ? partial.archiveDelete : current.archiveDelete,
      connectorMonitor: typeof partial.connectorMonitor === 'boolean' ? partial.connectorMonitor : current.connectorMonitor,
      sessionFind: typeof partial.sessionFind === 'boolean' ? partial.sessionFind : current.sessionFind,
      enterForNewline: typeof partial.enterForNewline === 'boolean' ? partial.enterForNewline : current.enterForNewline,
      claudeAttachmentCards: typeof partial.claudeAttachmentCards === 'boolean'
        ? partial.claudeAttachmentCards
        : current.claudeAttachmentCards,
      attachmentCardStyle: partial.attachmentCardStyle !== undefined
        ? sanitizeAttachmentCardStyle(partial.attachmentCardStyle)
        : current.attachmentCardStyle,
    }
    const sameFeatures = next.workspaceRecentSort === current.workspaceRecentSort
      && TWEAK_OPTIONS.every(([key]) => next[key] === current[key])
      && next.activeSessionColor === current.activeSessionColor
      && next.composerEasterEggs === current.composerEasterEggs
      && next.workspaceRunningFirst === current.workspaceRunningFirst
      && JSON.stringify(next.sessionSearch) === JSON.stringify(current.sessionSearch)
      && next.workspacePinButton === current.workspacePinButton
      && next.removeTimeContext === current.removeTimeContext
      && next.timeContextMode === current.timeContextMode
      && next.tempWorkspaceSession === current.tempWorkspaceSession
      && next.quickAttachButton === current.quickAttachButton
      && next.smartList === current.smartList
      && next.preciseCacheHit === current.preciseCacheHit
      && next.archiveDelete === current.archiveDelete
      && next.connectorMonitor === current.connectorMonitor
      && next.sessionFind === current.sessionFind
      && next.enterForNewline === current.enterForNewline
      && next.claudeAttachmentCards === current.claudeAttachmentCards
      && next.attachmentCardStyle === current.attachmentCardStyle
      && next.followupSuggestions === current.followupSuggestions
      && next.followupCount === current.followupCount
      && next.followupPosition === current.followupPosition
      && next.selectionFollowup === current.selectionFollowup
      && JSON.stringify(next.suggestionOptions) === JSON.stringify(current.suggestionOptions)
      && JSON.stringify(next.selectionOptions) === JSON.stringify(current.selectionOptions)
    if (sameFeatures && JSON.stringify(next.workspaceAppearanceMap) === JSON.stringify(current.workspaceAppearanceMap)
      && JSON.stringify(next.workspaceEmojiSlots) === JSON.stringify(current.workspaceEmojiSlots)) return
    current = next
    persistLocal(current, silent)
    emit(sameFeatures)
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
    if (key === 'workspaceAppearanceMap' || key === 'workspaceEmojiSlots' || key === 'activeSessionColor' || TWEAK_OPTIONS.some(([name]) => key === name)) {
      applyPartial({ [key]: value })
      return
    }
    if (key === 'suggestionOptions' || key === 'selectionOptions' || key === 'sessionSearch') {
      applyPartial({ [key]: { ...current[key], ...value } })
      return
    }
    if (key === 'followupPosition' || key === 'followupCount' || key === 'followupSuggestions' || key === 'selectionFollowup') {
      applyPartial({ [key]: value })
      return
    }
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

  const subscribeTo = subscribers => fn => {
    subscribers.add(fn)
    return () => { subscribers.delete(fn) }
  }
  return {
    getSnapshot: () => current,
    subscribe: subscribeTo(listeners),
    features: { getSnapshot: () => featureSnapshot, subscribe: subscribeTo(featureListeners), setSetting, syncFromHost },
    setSetting,
    // Save both halves of a picker action in one snapshot for other clients.
    setWorkspaceAppearance: (workspaceAppearanceMap, workspaceEmojiSlots) => applyPartial({ workspaceAppearanceMap, workspaceEmojiSlots }),
    syncFromHost,
    dispose: () => {
      disposed = true
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
      featureListeners.clear()
    },
  }
}
