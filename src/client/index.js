// Client composition root for dsh-tweakeroo.

import { serviceOf } from './core/services.js'
import { LOCALE_NS, bindLocale, t } from './core/i18n.js'
import {
  WORKSPACE_VIEW_STORAGE_KEY,
  TWEAKEROO_SETTINGS_STORAGE_KEY,
  parseWorkspaceViewState,
  parseTweakerooSettings,
  createSettingsStore,
} from './core/settings-store.js'
import { createHostSyncedStorage, SYNCED_PREF_KEYS } from './core/host-pref-sync.js'
import {
  TWEAKEROO_PINNED_WORKSPACES_KEY,
  parsePinnedWorkspaces,
  createPinnedWorkspacesStore,
} from './core/pinned-store.js'
import {
  sortWorkspacesByRecency,
  applyPinnedWorkspaceOrder,
  installWorkspaceRecencySort,
} from './features/workspace/sort.js'
import {
  installWorkspacePinButtons,
  registerWorkspacePinContextMenu,
} from './features/workspace/pin-ui.js'
import {
  VIRTUAL_TEMP_WORKSPACE_ID,
  installTempWorkspaceButton,
  isTempWorkspaceSessionRow,
  rememberTempWorkspaceRoot,
  startTempWorkspaceSession,
} from './features/workspace/temp-workspace.js'
import {
  TWEAKEROO_SMOOTH_STREAM_KEY,
  advanceRevealCount,
  createSmoothStreamStore,
  installSmoothStreamEngine,
  parseSmoothStreamSettings,
} from './features/smooth-stream.js'
import {
  DSH_DRAFT_SUBMITTED_TAG,
  MAX_PASTE_BYTES,
  TWEAKEROO_PASTE_DOCK_KEY,
  computeExpandEditSpan,
  createPasteDockStashBridge,
  createPasteDockStore,
  exceedsMaxPasteBytes,
  expandEntryIntoDraft,
  expandPasteDraftBeforeSubmit,
  expandPastePlaceholders,
  formatFieldPlaceholder,
  formatFilePathReplacement,
  formatPasteBadge,
  installPasteDockEngine,
  isChatComposerTarget,
  parsePasteDockSettings,
  readDetectTextFromEditorState,
  readLiveDraft,
  shouldInterceptPaste,
  trackPasteSubmitLifecycle,
  utf8ByteLength,
  wrapKeyboardForSubmit,
} from './features/composer/paste-dock.js'
import {
  TWEAKEROO_EFFORT_SLIDER_KEY,
  createEffortSliderStore,
  effortIndexFromRatio,
  installEffortSliderEngine,
  isOffEffort,
  isPersistentEffort,
  parseEffortSliderSettings,
  resolveEffortColor,
  resolveEffortIndex,
  resolvePersistentToggleTarget,
  splitPersistentEffort,
  syncPersistentTriggerElements,
} from './features/composer/effort-slider.js'
import {
  FAVORITES_GROUP_ID,
  TWEAKEROO_MODEL_GROUPS_KEY,
  createModelGroupsStore,
  installModelGroupsEngine,
  makeModelFavoriteKey,
  parseModelGroupsSettings,
  resolveGroupExpanded,
} from './features/composer/model-groups.js'
import {
  TWEAKEROO_NOTIFY_SOUND_KEY,
  BUILTIN_SOUND_IDS,
  classifyPendingInteraction,
  computeUnreadBadgeCount,
  createNotifySoundStore,
  hasAnyNotifyOrSoundEnabled,
  installNotifySoundEngine,
  parseNotifySoundSettings,
  playNotificationSound,
  requestTaskbarBadgeDemo,
} from './features/notify-sound.js'
import {
  TWEAKEROO_PROMPT_POLISH_KEY,
  createPromptPolishStore,
  estimateDetectLength,
  installPromptPolishEngine,
  parsePromptPolishSettings,
  replaceDraftUndoable,
} from './features/prompts/polish-engine.js'
import {
  BUILTIN_PROMPT_PRESETS,
  TWEAKEROO_PROMPT_PRESETS_KEY,
  buildMergedPresetList,
  createPromptPresetsStore,
  filterPromptPresets,
  installPromptPresetsEngine,
  parsePromptPresetsSettings,
} from './features/prompts/presets-engine.js'
import { installQuickAttachButton } from './features/composer/quick-attach.js'
import { installSkillPicker } from './features/composer/skill-picker.js'
import { installSmartList } from './features/composer/smart-list.js'
import { installPromptStash } from './features/composer/prompt-stash.js'
import { installComposerTools } from './features/composer/composer-tools.js'
import { installMessageTime } from './features/message-time.js'
import { installAnswerStats } from './features/answer-stats.js'
import { installWorkspaceAppearance } from './features/workspace/appearance.js'
import { installComposerEasterEggs, matchComposerEasterEgg } from './features/composer/easter-eggs.js'
import { installConnectorMonitor } from './features/connector-monitor.js'
import { installCacheHitPrecision } from './features/composer/cache-hit.js'
import { installContextPanel } from './features/composer/context-panel.js'
import { installSessionFind } from './features/workspace/session-find.js'
import { installArchiveDelete } from './features/workspace/archive-delete.js'
import { installFullAccessShortcut, hostHasNativeFullAccessConfirmation } from './features/composer/full-access.js'
import { installFollowupSuggestions } from './features/prompts/followup-suggestions.js'
import { installSelectionFollowup } from './features/prompts/selection-followup.js'
import {
  resolveAttachmentBadge,
  formatAttachmentSize,
  installClaudeAttachmentCards,
} from './features/composer/attachment-cards.js'
import { createSettingsPanel, filterSettingsSearch, SETTINGS_SEARCH_INDEX } from './ui/SettingsApp.js'
import { extractLocalizedReleaseBody, parseReleaseMarkdown } from './ui/tabs/about/markdown.js'
import { getDesktopUpdatesBridge, resolveDesktopUpdateButtonState } from './ui/tabs/about/AboutDshTab.js'
import { normalizeDirPath, getTempDirButtonStates } from './ui/tabs/GeneralTab.js'

/**
 * Cordis client plugin entry point. Creates host-synced stores, installs enabled
 * UI/composer/workspace features, registers settings and context menu entries,
 * and returns a best-effort disposer.
 */
function apply(ctx) {
  const rawStorage = typeof localStorage !== 'undefined' ? localStorage : undefined
  const rawWin = typeof window !== 'undefined' ? window : undefined
  const hostSync = createHostSyncedStorage(rawStorage, rawWin)
  const storage = hostSync.storage
  const win = hostSync.win
  const preferences = createSettingsStore(storage, win)
  const settingsStore = preferences.features
  const pinnedStore = createPinnedWorkspacesStore(storage, win)
  const smoothStore = createSmoothStreamStore(storage, win)
  const pasteStore = createPasteDockStore(storage, win)
  const effortStore = createEffortSliderStore(storage, win)
  const modelGroupsStore = createModelGroupsStore(storage, win)
  const notifyStore = createNotifySoundStore(storage, win)
  const polishStore = createPromptPolishStore(storage, win)
  const presetsStore = createPromptPresetsStore(storage, win)

  // Hydrate all client preferences from Host ~/.dsh/tweakeroo.json (or seed Host on first upgrade)
  // so Desktop Electron, localhost, and LAN/mobile browsers always share identical settings.
  void hostSync.hydrateFromHost()

  ctx.effect(() => bindLocale(ctx), 'tweakeroo: locale')
  ctx.effect(() => installFullAccessShortcut(serviceOf(ctx, 'slots'), React, hostHasNativeFullAccessConfirmation(ctx)), 'tweakeroo: permission slot')

  ctx.effect(() => {
    const disposeSort = installWorkspaceRecencySort(ctx, settingsStore, pinnedStore)
    const disposeFind = installSessionFind(ctx, settingsStore)
    const disposeArchiveDelete = installArchiveDelete(ctx, React, settingsStore)
    const disposeButtons = installWorkspacePinButtons(settingsStore, pinnedStore)
    const disposeTempBtn = installTempWorkspaceButton(ctx, settingsStore)
    const disposeSmooth = installSmoothStreamEngine(ctx, smoothStore)
    const pasteStashBridge = createPasteDockStashBridge()
    const disposePaste = installPasteDockEngine(ctx, pasteStore, pasteStashBridge)
    const disposeEffort = installEffortSliderEngine(ctx, effortStore)
    const disposeModelGroups = installModelGroupsEngine(ctx, modelGroupsStore)
    const disposeNotify = installNotifySoundEngine(ctx, notifyStore)
    const disposePolish = installPromptPolishEngine(ctx, polishStore)
    const disposeSuggestions = installFollowupSuggestions(ctx, settingsStore)
    const disposeSelection = installSelectionFollowup(ctx, settingsStore)
    const disposePresets = installPromptPresetsEngine(ctx, presetsStore)
    const disposeQuickAttach = installQuickAttachButton(ctx, settingsStore)
    const disposeSkillPicker = installSkillPicker(ctx, settingsStore, storage, win)
    const disposeSmartList = installSmartList(ctx, settingsStore)
    const disposeStash = installPromptStash(ctx, settingsStore, pasteStashBridge)
    const disposeComposerTools = installComposerTools(ctx, settingsStore)
    const disposeMessageTime = installMessageTime(ctx, settingsStore)
    const disposeStats = installAnswerStats(ctx, settingsStore)
    const disposeAppearance = installWorkspaceAppearance(ctx, preferences)
    const disposeEasterEggs = installComposerEasterEggs(ctx, settingsStore)
    const disposeMonitor = installConnectorMonitor(ctx, settingsStore)
    const disposeCacheHit = installCacheHitPrecision(ctx, settingsStore)
    const disposeContextPanel = installContextPanel(ctx, settingsStore)
    const disposeAttachCards = installClaudeAttachmentCards(ctx, settingsStore)
    const safeDispose = (fn) => {
      if (typeof fn !== 'function') return
      try { fn() } catch { /* isolate disposer failures so remaining listeners always clean up */ }
    }
    return () => {
      safeDispose(disposeAttachCards)
      safeDispose(disposeQuickAttach)
      safeDispose(disposeSkillPicker)
      safeDispose(disposeEasterEggs)
      safeDispose(disposeSmartList)
      safeDispose(disposeStash)
      safeDispose(disposeComposerTools)
      safeDispose(disposeMessageTime)
      safeDispose(disposeStats)
      safeDispose(disposeAppearance)
      safeDispose(disposeMonitor)
      safeDispose(disposeContextPanel)
      safeDispose(disposeCacheHit)
      safeDispose(disposePresets)
      safeDispose(disposePolish)
      safeDispose(disposeSelection)
      safeDispose(disposeSuggestions)
      safeDispose(disposeNotify)
      safeDispose(disposeModelGroups)
      safeDispose(disposeEffort)
      safeDispose(disposePaste)
      safeDispose(disposeSmooth)
      safeDispose(disposeTempBtn)
      safeDispose(disposeButtons)
      safeDispose(disposeSort)
      safeDispose(disposeFind)
      safeDispose(disposeArchiveDelete)
      safeDispose(() => presetsStore.dispose())
      safeDispose(() => polishStore.dispose())
      safeDispose(() => notifyStore.dispose())
      safeDispose(() => modelGroupsStore.dispose())
      safeDispose(() => effortStore.dispose())
      safeDispose(() => pasteStore.dispose())
      safeDispose(() => smoothStore.dispose())
      safeDispose(() => pinnedStore.dispose())
      safeDispose(() => preferences.dispose())
      safeDispose(() => hostSync.dispose())
    }
  }, 'tweakeroo: workspace-tweaks')

  registerWorkspacePinContextMenu(ctx, settingsStore, pinnedStore)

  const slots = serviceOf(ctx, 'slots')
  if (slots && typeof slots.inject === 'function' && typeof slots.register === 'function') {
    const SettingsPanel = createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore, polishStore, presetsStore, hostSync, modelGroupsStore)

    slots.inject('settings.section', () => {
      try {
        return slots.register(
          {
            name: 'settings.section',
            id: 'tweakeroo',
            order: 9999,
            label: () => t('section.label'),
            locale: LOCALE_NS,
          },
          SettingsPanel,
        )
      } catch (error) {
        console.warn('[dsh-tweakeroo] failed to register settings.section:', error)
        return () => {}
      }
    })

    slots.inject('plugins.bundle.config', () => {
      try {
        return slots.register(
          {
            name: 'plugins.bundle.config',
            key: 'dsh-tweakeroo',
            locale: LOCALE_NS,
          },
          (ownerProps) => {
            if (ownerProps && ownerProps.view === 'summary') return null
            return React && typeof React.createElement === 'function'
              ? React.createElement(SettingsPanel)
              : null
          },
        )
      } catch (error) {
        console.warn('[dsh-tweakeroo] failed to register plugins.bundle.config:', error)
        return () => {}
      }
    })
  }
}

exports.name = 'tweakeroo-client'
exports.inject = ['workspaces', 'sessions', 'slots']
exports.apply = apply
exports.WORKSPACE_VIEW_STORAGE_KEY = WORKSPACE_VIEW_STORAGE_KEY
exports.TWEAKEROO_SETTINGS_STORAGE_KEY = TWEAKEROO_SETTINGS_STORAGE_KEY
exports.TWEAKEROO_PINNED_WORKSPACES_KEY = TWEAKEROO_PINNED_WORKSPACES_KEY
exports.parseWorkspaceViewState = parseWorkspaceViewState
exports.parseTweakerooSettings = parseTweakerooSettings
exports.parsePinnedWorkspaces = parsePinnedWorkspaces
exports.createSettingsStore = createSettingsStore
exports.createPinnedWorkspacesStore = createPinnedWorkspacesStore
exports.sortWorkspacesByRecency = sortWorkspacesByRecency
exports.applyPinnedWorkspaceOrder = applyPinnedWorkspaceOrder
exports.installWorkspaceRecencySort = installWorkspaceRecencySort
exports.startTempWorkspaceSession = startTempWorkspaceSession
exports.installTempWorkspaceButton = installTempWorkspaceButton
exports.isTempWorkspaceSessionRow = isTempWorkspaceSessionRow
exports.rememberTempWorkspaceRoot = rememberTempWorkspaceRoot
exports.VIRTUAL_TEMP_WORKSPACE_ID = VIRTUAL_TEMP_WORKSPACE_ID
exports.TWEAKEROO_SMOOTH_STREAM_KEY = TWEAKEROO_SMOOTH_STREAM_KEY
exports.parseSmoothStreamSettings = parseSmoothStreamSettings
exports.createSmoothStreamStore = createSmoothStreamStore
exports.advanceRevealCount = advanceRevealCount
exports.installSmoothStreamEngine = installSmoothStreamEngine
exports.TWEAKEROO_PASTE_DOCK_KEY = TWEAKEROO_PASTE_DOCK_KEY
exports.parsePasteDockSettings = parsePasteDockSettings
exports.createPasteDockStore = createPasteDockStore
exports.shouldInterceptPaste = shouldInterceptPaste
exports.formatPasteBadge = formatPasteBadge
exports.formatFieldPlaceholder = formatFieldPlaceholder
exports.DSH_DRAFT_SUBMITTED_TAG = DSH_DRAFT_SUBMITTED_TAG
exports.MAX_PASTE_BYTES = MAX_PASTE_BYTES
exports.computeExpandEditSpan = computeExpandEditSpan
exports.createPasteDockStashBridge = createPasteDockStashBridge
exports.exceedsMaxPasteBytes = exceedsMaxPasteBytes
exports.expandEntryIntoDraft = expandEntryIntoDraft
exports.expandPastePlaceholders = expandPastePlaceholders
exports.expandPasteDraftBeforeSubmit = expandPasteDraftBeforeSubmit
exports.formatFilePathReplacement = formatFilePathReplacement
exports.isChatComposerTarget = isChatComposerTarget
exports.readDetectTextFromEditorState = readDetectTextFromEditorState
exports.readLiveDraft = readLiveDraft
exports.trackPasteSubmitLifecycle = trackPasteSubmitLifecycle
exports.utf8ByteLength = utf8ByteLength
exports.wrapKeyboardForSubmit = wrapKeyboardForSubmit
exports.installPasteDockEngine = installPasteDockEngine
exports.TWEAKEROO_EFFORT_SLIDER_KEY = TWEAKEROO_EFFORT_SLIDER_KEY
exports.parseEffortSliderSettings = parseEffortSliderSettings
exports.createEffortSliderStore = createEffortSliderStore
exports.isOffEffort = isOffEffort
exports.isPersistentEffort = isPersistentEffort
exports.splitPersistentEffort = splitPersistentEffort
exports.resolvePersistentToggleTarget = resolvePersistentToggleTarget
exports.syncPersistentTriggerElements = syncPersistentTriggerElements
exports.resolveEffortColor = resolveEffortColor
exports.resolveEffortIndex = resolveEffortIndex
exports.effortIndexFromRatio = effortIndexFromRatio
exports.installEffortSliderEngine = installEffortSliderEngine
exports.TWEAKEROO_MODEL_GROUPS_KEY = TWEAKEROO_MODEL_GROUPS_KEY
exports.FAVORITES_GROUP_ID = FAVORITES_GROUP_ID
exports.makeModelFavoriteKey = makeModelFavoriteKey
exports.parseModelGroupsSettings = parseModelGroupsSettings
exports.createModelGroupsStore = createModelGroupsStore
exports.resolveGroupExpanded = resolveGroupExpanded
exports.installModelGroupsEngine = installModelGroupsEngine
exports.LOCALE_NS = LOCALE_NS
exports.bindLocale = bindLocale
exports.t = t
exports.normalizeDirPath = normalizeDirPath
exports.getTempDirButtonStates = getTempDirButtonStates
exports.TWEAKEROO_NOTIFY_SOUND_KEY = TWEAKEROO_NOTIFY_SOUND_KEY
exports.BUILTIN_SOUND_IDS = BUILTIN_SOUND_IDS
exports.parseNotifySoundSettings = parseNotifySoundSettings
exports.hasAnyNotifyOrSoundEnabled = hasAnyNotifyOrSoundEnabled
exports.createNotifySoundStore = createNotifySoundStore
exports.classifyPendingInteraction = classifyPendingInteraction
exports.computeUnreadBadgeCount = computeUnreadBadgeCount
exports.installNotifySoundEngine = installNotifySoundEngine
exports.playNotificationSound = playNotificationSound
exports.requestTaskbarBadgeDemo = requestTaskbarBadgeDemo
exports.filterSettingsSearch = filterSettingsSearch
exports.SETTINGS_SEARCH_INDEX = SETTINGS_SEARCH_INDEX
exports.TWEAKEROO_PROMPT_POLISH_KEY = TWEAKEROO_PROMPT_POLISH_KEY
exports.parsePromptPolishSettings = parsePromptPolishSettings
exports.createPromptPolishStore = createPromptPolishStore
exports.estimateDetectLength = estimateDetectLength
exports.replaceDraftUndoable = replaceDraftUndoable
exports.installPromptPolishEngine = installPromptPolishEngine
exports.BUILTIN_PROMPT_PRESETS = BUILTIN_PROMPT_PRESETS
exports.TWEAKEROO_PROMPT_PRESETS_KEY = TWEAKEROO_PROMPT_PRESETS_KEY
exports.parsePromptPresetsSettings = parsePromptPresetsSettings
exports.createPromptPresetsStore = createPromptPresetsStore
exports.buildMergedPresetList = buildMergedPresetList
exports.filterPromptPresets = filterPromptPresets
exports.installPromptPresetsEngine = installPromptPresetsEngine
exports.installQuickAttachButton = installQuickAttachButton
exports.resolveAttachmentBadge = resolveAttachmentBadge
exports.formatAttachmentSize = formatAttachmentSize
exports.installClaudeAttachmentCards = installClaudeAttachmentCards
exports.extractLocalizedReleaseBody = extractLocalizedReleaseBody
exports.parseReleaseMarkdown = parseReleaseMarkdown
exports.getDesktopUpdatesBridge = getDesktopUpdatesBridge
exports.resolveDesktopUpdateButtonState = resolveDesktopUpdateButtonState
exports.matchComposerEasterEgg = matchComposerEasterEgg
exports.installComposerEasterEggs = installComposerEasterEggs
exports.createHostSyncedStorage = createHostSyncedStorage
exports.SYNCED_PREF_KEYS = SYNCED_PREF_KEYS
