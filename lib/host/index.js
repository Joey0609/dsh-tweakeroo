// Host composition root for dsh-tweakeroo.

import {
  DEFAULT_ARCHIVE_CLEANER,
  DEFAULT_HOST_SETTINGS,
  defaultSettingsPath,
  loadHostSettings,
  normalizeHostSettings,
  saveHostSettings,
} from './settings-store.js'
import { createContextController, stripTimeContextFromDecision } from './context-injector.js'
import { createTempWorkspaceService } from './temp-workspace-service.js'
import { createArchiveCleanerService } from './archive-cleaner-service.js'
import { createPasteDockService } from './paste-dock-service.js'
import { createSoundService } from './sound-service.js'
import { createLanAccessService } from './lan-access-service.js'
import {
  ARCHIVE_CLEANER_ROUTE,
  CONTEXT_ROUTE,
  LAN_ACCESS_ROUTE,
  PASTE_DOCK_ROUTE,
  SETTINGS_ROUTE,
  SOUNDS_ROUTE,
  TEMP_WORKSPACE_ROUTE,
  registerHttpRoutes,
} from './http-router.js'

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
  LAN_ACCESS_ROUTE,
  createSoundService,
  createLanAccessService,
  defaultSettingsPath,
  loadHostSettings,
  normalizeHostSettings,
  saveHostSettings,
  stripTimeContextFromDecision,
}

export function apply(ctx, config = {}) {
  const settingsPath = typeof config?.settingsPath === 'string' && config.settingsPath !== ''
    ? config.settingsPath
    : defaultSettingsPath()

  let state = loadHostSettings(settingsPath)

  const getSettings = () => state
  const updateSettings = (patch) => {
    const next = normalizeHostSettings({ ...state, ...(patch && typeof patch === 'object' ? patch : {}) })
    state = saveHostSettings(next, settingsPath)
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
  let activeConnection = null
  const lanAccessSvc = createLanAccessService({
    dshHome: config?.dshHome,
    getTargetPort: () => {
      const ws = activeWebServer
      return ws?.port ?? ws?.server?.address?.()?.port ?? ws?.httpServer?.address?.()?.port ?? null
    },
    getLaunchToken: () => {
      const conn = activeConnection ?? ctx?.get?.('connection') ?? ctx?.connection
      if (!conn || typeof conn.authenticatedUrl !== 'function') return ''
      try {
        const authed = conn.authenticatedUrl('http://127.0.0.1/')
        return new URL(authed).searchParams.get('token') || ''
      } catch {
        return ''
      }
    },
  })

  archiveCleanerSvc.syncTimer()
  void lanAccessSvc.syncFromConfig()
  ctx?.effect?.(() => () => {
    archiveCleanerSvc.dispose()
    lanAccessSvc.dispose()
  }, 'tweakeroo: host-services')

  if (typeof ctx?.inject === 'function') {
    ctx.inject(['connection'], (sub) => {
      activeConnection = sub?.get?.('connection') ?? sub?.connection ?? null
      return () => { activeConnection = null }
    })
    ctx.inject(['webServer'], (sub) => {
      const webServer = sub?.get?.('webServer') ?? sub?.webServer
      activeWebServer = webServer ?? null
      return registerHttpRoutes(webServer, {
        getSettings,
        updateSettings,
        contextCtrl,
        tempWorkspaceSvc,
        archiveCleanerSvc,
        pasteDockSvc,
        soundSvc,
        lanAccessSvc,
      })
    })
  }
}
