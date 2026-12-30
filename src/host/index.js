// Host composition root for dsh-tweakeroo.

import { dirname, isAbsolute } from 'node:path'
import { createInstructionsService } from './services/instructions.js'
import { createConnectorMonitor } from './services/connector-monitor.js'
import { createStorageInspectorService } from './services/storage-inspector.js'
import { createSessionSearchService, supportsSessionSearch } from './services/session-search.js'
import { createFollowupService } from './services/followups.js'
import {
  DEFAULT_ARCHIVE_CLEANER,
  DEFAULT_HOST_SETTINGS,
  defaultSettingsPath,
  loadHostSettings,
  normalizeHostSettings,
  saveHostSettings,
} from './core/settings-store.js'
import {
  createContextController,
  formatCompactDateLine,
  resolveTimeContextMode,
  stripTimeContextFromDecision,
} from './services/context-injector.js'
import { createTempWorkspaceService } from './services/temp-workspace.js'
import { createArchiveCleanerService } from './services/archive-cleaner.js'
import { createPasteDockService } from './services/paste-dock.js'
import { createSoundService } from './services/sound.js'
import { createLanAccessService } from './services/lan-access.js'
import { createPromptPolishService } from './services/prompt-polish.js'
import { createTaskbarBadgeService } from './services/taskbar-badge.js'
import {
  DSH_GITHUB_REPO,
  DSH_GITHUB_URL,
  compareSemver,
  createAboutDshService,
  detectCurrentDshVersion,
  detectRunningDshVersion,
  normalizeReleaseEntry,
  normalizeVersionString,
} from './services/about-dsh.js'
import {
  ABOUT_DSH_ROUTE,
  ARCHIVE_CLEANER_ROUTE,
  CONTEXT_ROUTE,
  LAN_ACCESS_ROUTE,
  PASTE_DOCK_ROUTE,
  PROMPT_POLISH_ROUTE,
  SETTINGS_ROUTE,
  SOUNDS_ROUTE,
  TASKBAR_BADGE_ROUTE,
  TEMP_WORKSPACE_ROUTE,
  registerHttpRoutes,
} from './core/http-router.js'

export const name = 'tweakeroo'

export {
  DEFAULT_ARCHIVE_CLEANER,
  DEFAULT_HOST_SETTINGS,
  SETTINGS_ROUTE,
  CONTEXT_ROUTE,
  TEMP_WORKSPACE_ROUTE,
  ARCHIVE_CLEANER_ROUTE,
  PASTE_DOCK_ROUTE,
  SOUNDS_ROUTE,
  TASKBAR_BADGE_ROUTE,
  LAN_ACCESS_ROUTE,
  PROMPT_POLISH_ROUTE,
  ABOUT_DSH_ROUTE,
  DSH_GITHUB_REPO,
  DSH_GITHUB_URL,
  compareSemver,
  createAboutDshService,
  detectCurrentDshVersion,
  normalizeReleaseEntry,
  normalizeVersionString,
  createSoundService,
  createLanAccessService,
  createPromptPolishService,
  defaultSettingsPath,
  loadHostSettings,
  normalizeHostSettings,
  saveHostSettings,
  formatCompactDateLine,
  resolveTimeContextMode,
  stripTimeContextFromDecision,
}

/**
 * Cordis host plugin entry point. Loads persisted settings, wires host services,
 * registers HTTP routes, and attaches lifecycle disposal hooks.
 */
export function apply(ctx, config = {}) {
  const settingsPath = typeof config?.settingsPath === 'string' && config.settingsPath !== ''
    ? config.settingsPath
    : defaultSettingsPath()

  let state = loadHostSettings(settingsPath)

  const getSettings = () => state
  const monitor = createConnectorMonitor(ctx)
  const taskbarBadgeSvc = createTaskbarBadgeService()
  monitor.sync(state)
  const updateSettings = (patch) => {
    const safePatch = patch && typeof patch === 'object' ? { ...patch } : {}
    if (safePatch.timeContextMode === undefined && typeof safePatch.removeTimeContext === 'boolean') {
      safePatch.timeContextMode = safePatch.removeTimeContext ? 'remove' : 'default'
    }
    if (safePatch.clientPrefsPatch && typeof safePatch.clientPrefsPatch === 'object' && !Array.isArray(safePatch.clientPrefsPatch)) {
      const merged = { ...(state.clientPrefs || {}) }
      for (const [k, v] of Object.entries(safePatch.clientPrefsPatch)) {
        if (typeof k === 'string' && k.startsWith('dsh-tweakeroo:')) {
          if (v === null || v === undefined) delete merged[k]
          else if (typeof v === 'string') merged[k] = v
        }
      }
      safePatch.clientPrefs = merged
      delete safePatch.clientPrefsPatch
    }
    state = saveHostSettings({ ...state, ...safePatch }, settingsPath)
    monitor.sync(state)
    try {
      const notifyRaw = state.clientPrefs?.['dsh-tweakeroo:notify-sound']
      if (typeof notifyRaw === 'string') {
        const parsed = JSON.parse(notifyRaw)
        if (parsed && parsed.taskbarBadge !== true) taskbarBadgeSvc.setCount(0)
      }
    } catch { /* ignore malformed prefs */ }
    return state
  }

  const contextCtrl = createContextController(ctx, getSettings)
  const tempWorkspaceSvc = createTempWorkspaceService(getSettings, config?.dshHome)
  const archiveCleanerSvc = createArchiveCleanerService(getSettings, {
    dshHome: config?.dshHome,
    now: config?.now,
  })
  const pasteDockSvc = createPasteDockService(config?.dshHome)
  const soundSvc = createSoundService(config?.dshHome)
  let activeWebServer = null
  let activeLlm = null
  let activeDefaultModel = null
  const lanAccessSvc = createLanAccessService({
    dshHome: config?.dshHome,
    getTargetPort: () => {
      const ws = activeWebServer
      return ws?.port ?? ws?.server?.address?.()?.port ?? ws?.httpServer?.address?.()?.port ?? null
    },
    getLaunchToken: () => {
      // DSH >= 0.3: official `webserver/entry-url` event (handled by @deepseek-ai/dsh-host-authentication-token)
      try {
        const ws = activeWebServer ?? ctx?.get?.('webServer')
        if (ws && typeof ctx?.emit === 'function') {
          const entries = []
          ctx.emit(ws, 'webserver/entry-url', 'http://127.0.0.1/', entries)
          for (const entry of entries) {
            if (entry && typeof entry.url === 'string') {
              const tok = new URL(entry.url).searchParams.get('token')
              if (tok) return tok
            }
          }
        }
      } catch { /* ignore */ }
      return ''
    },
  })

  let workspaceRegistry, sessions, sessionQuery, sessionPersistence, projectionCache, tokenMeter, compaction
  const runtimeVersion = detectRunningDshVersion(ctx)
  const sessionSearchSvc = supportsSessionSearch(runtimeVersion) ? createSessionSearchService({
    getSessionQuery: () => workspaceRegistry && sessionQuery,
    getSessionPersistence: () => sessionPersistence,
    getWorkspaces: () => workspaceRegistry.list(),
    getArchivedSessionIds: () => workspaceRegistry.archivedSessionIds,
  }) : null
  const fileAccess = {
    dshHome: config?.dshHome || process.env.DSH_HOME || dirname(defaultSettingsPath()),
    getWorkspaces: async () => (workspaceRegistry?.list() ?? [])
      .filter(ws => typeof ws?.id === 'string' && ws.id && typeof ws.path === 'string' && isAbsolute(ws.path))
      .map(({ id, path, title }) => ({ id, root: path, name: title || path })),
  }
  const instructionsSvc = createInstructionsService({ dshHome: fileAccess.dshHome })
  const storageInspectorSvc = createStorageInspectorService(fileAccess)
  const models = {
    getLlm: () => activeLlm ?? ctx?.get?.('llm') ?? null,
    getDefaultModel: () => {
      const dm = activeDefaultModel ?? ctx?.get?.('agentDefaultModel') ?? null
      return dm && typeof dm.currentSelection === 'function' ? dm.currentSelection() : null
    },
  }
  const promptPolishSvc = createPromptPolishService(models)
  const getSession = id => sessions?.get(id)
  const followupSvc = createFollowupService({ ...models, getSession })
  const aboutDshSvc = createAboutDshService({ ctx, dshHome: config?.dshHome, currentVersionOverride: runtimeVersion })

  archiveCleanerSvc.syncTimer()
  void lanAccessSvc.syncFromConfig()
  ctx?.effect?.(() => () => {
    taskbarBadgeSvc.dispose()
    followupSvc.dispose()
    storageInspectorSvc.dispose()
    sessionSearchSvc?.dispose()
    archiveCleanerSvc.dispose()
    lanAccessSvc.dispose()
  }, 'tweakeroo: host-services')

  if (typeof ctx?.inject === 'function') {
    ctx.inject(['sessionProjectionCache'], sub => {
      projectionCache = sub.get?.('sessionProjectionCache') ?? sub.sessionProjectionCache
      return () => { projectionCache = undefined }
    })
    // The context panel can also inspect inactive sessions on newer DSH builds.
    ctx.inject(['sessionQuery'], sub => {
      sessionQuery = sub.get?.('sessionQuery') ?? sub.sessionQuery
      return () => { sessionQuery = undefined }
    })
    ctx.inject(['sessionPersistence'], sub => {
      sessionPersistence = sub.get?.('sessionPersistence') ?? sub.sessionPersistence
      return () => { sessionPersistence = undefined }
    })
    ctx.inject(['workspaceRegistry'], (sub) => {
      workspaceRegistry = sub.workspaceRegistry ?? sub.get?.('workspaceRegistry')
      return () => { workspaceRegistry = undefined }
    })
    ctx.inject(['sessions'], (sub) => {
      sessions = sub.sessions ?? sub.get?.('sessions')
      return () => { sessions = undefined }
    })
    ctx.inject(['tokenMeter'], sub => {
      tokenMeter = sub.get?.('tokenMeter') ?? sub.tokenMeter
      return () => { tokenMeter = undefined }
    })
    ctx.inject(['compaction'], sub => {
      compaction = sub.get?.('compaction') ?? sub.compaction
      return () => { compaction = undefined }
    })
    ctx.inject(['llm'], (sub) => {
      activeLlm = sub?.get?.('llm') ?? sub?.llm ?? null
      return () => { activeLlm = null }
    })
    ctx.inject(['agentDefaultModel'], (sub) => {
      activeDefaultModel = sub?.get?.('agentDefaultModel') ?? sub?.agentDefaultModel ?? null
      return () => { activeDefaultModel = null }
    })
    ctx.inject(['webServer'], (sub) => {
      const webServer = sub?.get?.('webServer') ?? sub?.webServer
      activeWebServer = webServer ?? null
      return registerHttpRoutes(webServer, {
        monitor,
        getSettings,
        updateSettings,
        contextCtrl,
        getSession,
        getSessionQuery: () => sessionQuery,
        getTokenMeter: () => tokenMeter,
        getCompaction: () => compaction,
        tempWorkspaceSvc,
        archiveCleanerSvc,
        archiveAccess: () => ({ registry: workspaceRegistry, sessions, store: sessionPersistence,
          cache: projectionCache, removed: id => ctx.emit('api-session/removed', id) }),
        pasteDockSvc,
        soundSvc,
        lanAccessSvc,
        promptPolishSvc,
        followupSvc,
        instructionsSvc,
        storageInspectorSvc,
        sessionSearchSvc,
        aboutDshSvc,
        taskbarBadgeSvc,
      })
    })
  }
}
