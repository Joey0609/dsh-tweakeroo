// Tab 1: General Tweaks — simple toggles in one card, and every expandable feature in its own dedicated card.
// Includes Smooth Stream and Archive Cleaner as standalone expandable cards.

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost, serviceOf } from '../../core/services.js'
import { startTempWorkspaceSession, rememberTempWorkspaceRoot } from '../../features/workspace/temp-workspace.js'
import { createSmoothStreamCard } from '../cards/SmoothStreamCard.js'
import { createArchiveCleanerCard } from '../cards/ArchiveCleanerCard.js'
import { createLanAccessCard } from '../cards/LanAccessCard.js'
import { createPromptPolishCard } from '../cards/PromptPolishCard.js'
import { createPromptPresetsCard } from '../cards/PromptPresetsCard.js'
import { createFollowupCard } from '../cards/FollowupCard.js'
import { createSessionSearchCard } from '../cards/SessionSearchCard.js'
import { TWEAK_OPTIONS } from '../../core/tweak-options.js'
import { createEffortShapeSlider } from '../primitives/EffortShapeSlider.js'
import { InstructionsTab } from './InstructionsTab.js'
import { skipFullAccess, subscribeFullAccess, setSkipFullAccess } from '../../features/composer/full-access.js'

const TEMP_WS_ROUTE = '/plugins/tweakeroo/temp-workspace'

export const GENERAL_TAB_CSS = `
  button[data-tweakeroo-arrow] {
    display: grid; place-items: center; width: 30px; height: 30px; flex: none;
    margin-inline-end: -5px; border: 0; padding: 0; border-radius: 8px;
    cursor: pointer; background: transparent;
    color: var(--dsw-alias-label-secondary, var(--ds-text-secondary, #80858f));
  }
  button[data-tweakeroo-arrow][aria-expanded="true"] svg { transform: rotate(180deg); }
  button[data-tweakeroo-arrow]:focus-visible { outline: 2px solid var(--ds-accent-primary, #2563eb); }
  button[data-tweakeroo-arrow]:active { background: var(--dsw-alias-interactive-bg-hover, #80808026); }
  button[data-tweakeroo-demo] { background: transparent; }
  button[data-tweakeroo-demo]:focus-visible { outline: 2px solid currentColor; }
  @media (hover: hover) {
    button[data-tweakeroo-arrow]:hover { background: var(--dsw-alias-interactive-bg-hover, #80808018); color: inherit; }
    button[data-tweakeroo-demo]:hover { background: color-mix(in srgb, currentColor 9%, transparent); }
  }
  @media (prefers-reduced-motion: no-preference) {
    button[data-tweakeroo-arrow] { transition: background-color 150ms ease, color 150ms ease; }
    button[data-tweakeroo-arrow] svg { transition: transform 200ms ease; }
    button[data-tweakeroo-demo] { transition: background-color 150ms ease; }
  }
  @media (prefers-reduced-motion: reduce) {
    [id^="tweakeroo-details-"], [id^="tweakeroo-details-"] > div { transition: none !important; }
  }
`

export function normalizeDirPath(p) {
  if (typeof p !== 'string') return ''
  let s = p.trim().replace(/\\/g, '/')
  if (!s) return ''
  const isUnc = s.startsWith('//')
  s = (isUnc ? '//' : '') + s.slice(isUnc ? 2 : 0).replace(/\/+/g, '/')
  while (s.length > 1 && s.endsWith('/') && !/^[a-zA-Z]:\/$/.test(s)) {
    s = s.slice(0, -1)
  }
  if (/^[a-zA-Z]:(\/|$)/.test(s)) {
    s = s.toLowerCase()
  }
  return s
}

/**
 * Compute disabled states for the temp-workspace Save and Reset directory buttons.
 */
export function getTempDirButtonStates({ dirInput, currentDir, defaultDir, dirSaving, dirLoaded = true }) {
  if (dirSaving || !dirLoaded) {
    return { saveDisabled: true, resetDisabled: true }
  }
  const normDefault = normalizeDirPath(defaultDir)
  const normCurrent = normalizeDirPath(currentDir) || normDefault
  const trimmed = typeof dirInput === 'string' ? dirInput.trim() : ''
  const normInput = trimmed ? normalizeDirPath(trimmed) : normDefault

  const isSameAsCurrent = normInput === normCurrent
  const isSameAsDefault = normInput === normDefault && normCurrent === normDefault

  return {
    saveDisabled: isSameAsCurrent,
    resetDisabled: isSameAsDefault,
  }
}

export function createGeneralTab(R, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore, polishStore, presetsStore, modelGroupsStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, ExpandableCard, SelectDropdown } = ui
  const SmoothStreamCard = createSmoothStreamCard(R, ui, smoothStore)
  const ArchiveCleanerCard = createArchiveCleanerCard(R, ui)
  const LanAccessCard = createLanAccessCard(R, ui)
  const PromptPolishCard = createPromptPolishCard(R, ui, polishStore)
  const PromptPresetsCard = createPromptPresetsCard(R, ui, presetsStore)
  const FollowupCard = createFollowupCard(R, ui, settingsStore)
  const SessionSearchCard = createSessionSearchCard(R, ui, settingsStore)
  const EffortShapeSlider = createEffortShapeSlider(R)
  // Keep edits across tab changes without writing drafts to preferences.
  const instructionDraft = { current: null }

  return function GeneralTab({ state, disclose, hasConnectors, hasSessionSearch }) {
    useLocaleRevision(R)
    const directAccess = R.useSyncExternalStore?.(subscribeFullAccess, skipFullAccess) ?? false
    const pasteState = pasteStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(pasteStore.subscribe, pasteStore.getSnapshot)
      : (pasteStore ? pasteStore.getSnapshot() : { enabled: false, minChars: 800, minLines: 15, badgeFormat: 'at-path' })
    const effortState = effortStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(effortStore.subscribe, effortStore.getSnapshot)
      : (effortStore ? effortStore.getSnapshot() : { enabled: false, style: 'codex', knobShape: 'pill', accent: 'violet', starfield: true })
    const modelGroupsState = modelGroupsStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(modelGroupsStore.subscribe, modelGroupsStore.getSnapshot)
      : (modelGroupsStore ? modelGroupsStore.getSnapshot() : { enabled: false, showFavorites: true, rememberState: true, favorites: [], expandedGroups: [], collapsedGroups: [] })

    const [starting, setStarting] = R.useState(false)
    const [dirInput, setDirInput] = R.useState('')
    const [currentDir, setCurrentDir] = R.useState('')
    const [defaultDir, setDefaultDir] = R.useState('')
    const [customDir, setCustomDir] = R.useState('')
    const [dirLoaded, setDirLoaded] = R.useState(false)
    const [dirSaving, setDirSaving] = R.useState(false)
    const [dirNoticeKey, setDirNoticeKey] = R.useState('')

    const loadTempDir = R.useCallback(() => {
      apiGet(TEMP_WS_ROUTE).then((res) => {
        if (res && res.ok) {
          const defDir = res.defaultRootDir || ''
          const curDir = res.rootDir || res.customDir || defDir
          setDefaultDir(defDir)
          setCustomDir(res.customDir || '')
          setCurrentDir(curDir)
          setDirInput(res.customDir || curDir)
          setDirLoaded(true)
          if (defDir) rememberTempWorkspaceRoot(defDir)
          if (curDir) rememberTempWorkspaceRoot(curDir)
        }
      })
    }, [])

    const tempDir = disclose('temp-workspace')
    R.useEffect(() => {
      if (tempDir.open && !dirLoaded) loadTempDir()
    }, [tempDir.open, dirLoaded, loadTempDir])

    const onStartTemp = R.useCallback(() => {
      if (starting) return
      setStarting(true)
      startTempWorkspaceSession(ctx)
        .catch((err) => { console.warn('[dsh-tweakeroo] temp chat failed:', err) })
        .finally(() => { setStarting(false) })
    }, [starting])

    const { saveDisabled, resetDisabled } = getTempDirButtonStates({
      dirInput,
      currentDir,
      defaultDir,
      dirSaving,
      dirLoaded,
    })

    const onSaveDir = R.useCallback(() => {
      if (saveDisabled) return
      setDirSaving(true)
      setDirNoticeKey('')
      apiPost(TEMP_WS_ROUTE, { action: 'set-dir', dir: dirInput.trim() }).then((res) => {
        if (res && res.ok) {
          const defDir = res.defaultRootDir || ''
          const curDir = res.rootDir || res.customDir || defDir
          setDefaultDir(defDir)
          setCustomDir(res.customDir || '')
          setCurrentDir(curDir)
          setDirInput(res.customDir || curDir)
          setDirNoticeKey('general.tempWs.saved')
          if (curDir) rememberTempWorkspaceRoot(curDir)
        }
        setDirSaving(false)
      })
    }, [dirInput, saveDisabled])

    const onResetDir = R.useCallback(() => {
      if (resetDisabled) return
      setDirSaving(true)
      setDirNoticeKey('')
      apiPost(TEMP_WS_ROUTE, { action: 'reset-dir' }).then((res) => {
        if (res && res.ok) {
          const defDir = res.defaultRootDir || ''
          const curDir = res.rootDir || defDir
          setDefaultDir(defDir)
          setCustomDir('')
          setCurrentDir(curDir)
          setDirInput(curDir)
          setDirNoticeKey('general.tempWs.reset')
        }
        setDirSaving(false)
      })
    }, [resetDisabled])

    const onBrowseDir = R.useCallback(() => {
      const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') return
      uiWorkspace.pickDirectory().then((picked) => {
        if (typeof picked === 'string' && picked.trim() !== '') {
          setDirInput(picked.trim())
          setDirNoticeKey('')
        }
      }).catch(() => {})
    }, [])

    const canBrowse = Boolean(serviceOf(ctx, 'uiWorkspace')?.pickDirectory)
    const instructions = disclose('instructions')
    const effortDisclosure = disclose('effort-slider')
    const dirStatusText = dirNoticeKey
      ? t(dirNoticeKey)
      : (customDir ? t('general.tempWs.customActive') : t('general.tempWs.defaultDir', { dir: defaultDir || '~/.dsh/tweakeroo/temp-workspaces' }))

    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 12 } },

      // Card 1: Simple single-toggle tweaks
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.recentSort.title'),
          demoId: 'sort-recency',
          description: t('general.recentSort.desc'),
          control: h(ToggleSwitch, {
            checked: state.workspaceRecentSort === true,
            ariaLabel: t('general.recentSort.title'),
            onChange: (next) => settingsStore.setSetting('workspaceRecentSort', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.runningFirst.title'),
          demoId: 'sort-running',
          description: t('general.runningFirst.desc'),
          control: h(ToggleSwitch, {
            checked: state.workspaceRunningFirst === true,
            ariaLabel: t('general.runningFirst.title'),
            onChange: (next) => settingsStore.setSetting('workspaceRunningFirst', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.pinButton.title'),
          demoId: 'folder-pin',
          description: t('general.pinButton.desc'),
          control: h(ToggleSwitch, {
            checked: state.workspacePinButton === true,
            ariaLabel: t('general.pinButton.title'),
            onChange: (next) => settingsStore.setSetting('workspacePinButton', next),
          }),
        }),
        h(Divider),
        ...TWEAK_OPTIONS.flatMap(([key, demoId]) => [
          h(SettingRow, {
            key, demoId, title: t(`general.${key}.title`), description: t(`general.${key}.desc`),
            control: h(ToggleSwitch, {
              checked: state[key] === true, ariaLabel: t(`general.${key}.title`),
              onChange: (next) => settingsStore.setSetting(key, next),
            }),
          }),
          h(Divider, { key: `${key}-divider` }),
          ...(key === 'activeSessionHighlight' ? [
            h(SettingRow, {
              key: 'active-session-color', title: t('general.activeSessionColor.title'),
              description: t('general.activeSessionColor.desc'), wrapControl: true,
              control: h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                h('input', {
                  type: 'color', value: state.activeSessionColor || '#2563eb',
                  disabled: !state.activeSessionHighlight,
                  'aria-label': t('general.activeSessionColor.title'),
                  style: { width: 36, height: 28, cursor: state.activeSessionHighlight ? 'pointer' : 'default' },
                  onChange: e => settingsStore.setSetting('activeSessionColor', e.target.value),
                }),
                h(ActionButton, {
                  label: t('general.activeSessionColor.reset'), disabled: !state.activeSessionHighlight || !state.activeSessionColor,
                  onClick: () => settingsStore.setSetting('activeSessionColor', ''),
                }),
              ),
            }),
            h(Divider, { key: 'active-session-color-divider' }),
          ] : []),
        ]),
        h(SettingRow, {
          title: t('general.quickAttach.title'),
          demoId: 'quick-attach',
          description: t('general.quickAttach.desc'),
          control: h(ToggleSwitch, {
            checked: state.quickAttachButton === true,
            ariaLabel: t('general.quickAttach.title'),
            onChange: (next) => settingsStore.setSetting('quickAttachButton', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.enterForNewline.title'),
          demoId: 'enter-newline',
          description: t('general.enterForNewline.desc'),
          control: h(ToggleSwitch, {
            checked: state.enterForNewline === true,
            ariaLabel: t('general.enterForNewline.title'),
            onChange: (next) => settingsStore.setSetting('enterForNewline', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.smartList.title'),
          demoId: 'smart-list',
          description: t('general.smartList.desc'),
          control: h(ToggleSwitch, {
            checked: state.smartList === true,
            ariaLabel: t('general.smartList.title'),
            onChange: (next) => settingsStore.setSetting('smartList', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.cacheHit.title'),
          demoId: 'cache-hit',
          description: t('general.cacheHit.desc'),
          control: h(ToggleSwitch, {
            checked: state.preciseCacheHit === true,
            ariaLabel: t('general.cacheHit.title'),
            onChange: (next) => settingsStore.setSetting('preciseCacheHit', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.fullAccess.title'),
          demoId: 'full-access',
          description: t('general.fullAccess.desc'),
          control: h(ToggleSwitch, {
            checked: directAccess,
            ariaLabel: t('general.fullAccess.title'),
            onChange: setSkipFullAccess,
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.archiveDelete.title'),
          demoId: 'archive-delete',
          description: t('general.archiveDelete.desc'),
          control: h(ToggleSwitch, {
            checked: state.archiveDelete === true,
            ariaLabel: t('general.archiveDelete.title'),
            onChange: next => settingsStore.setSetting('archiveDelete', next),
          }),
        }),
        hasConnectors && h(Divider),
        hasConnectors && h(SettingRow, {
          title: t('general.connectorMonitor.title'),
          demoId: 'connector-monitor',
          description: t('general.connectorMonitor.desc'),
          control: h(ToggleSwitch, {
            checked: state.connectorMonitor === true,
            ariaLabel: t('general.connectorMonitor.title'),
            onChange: (next) => settingsStore.setSetting('connectorMonitor', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.sessionFind.title'),
          demoId: 'session-find',
          description: t('general.sessionFind.desc'),
          control: h(ToggleSwitch, {
            checked: state.sessionFind === true,
            ariaLabel: t('general.sessionFind.title'),
            onChange: next => settingsStore.setSetting('sessionFind', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.easterEggs.title'),
          demoId: 'easter-eggs',
          description: t('general.easterEggs.desc'),
          control: h(ToggleSwitch, {
            checked: state.composerEasterEggs === true,
            ariaLabel: t('general.easterEggs.title'),
            onChange: next => settingsStore.setSetting('composerEasterEggs', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.timeCtx.title'),
          demoId: 'time-context',
          description: t('general.timeCtx.desc'),
          control: h(SegmentedControl, {
            value: state.timeContextMode || (state.removeTimeContext === true ? 'remove' : 'default'),
            options: [
              { value: 'default', label: t('general.timeCtx.modeDefault') },
              { value: 'compact', label: t('general.timeCtx.modeCompact') },
              { value: 'remove', label: t('general.timeCtx.modeRemove') },
            ],
            onChange: (mode) => settingsStore.setSetting('timeContextMode', mode),
          }),
        }),
      ),

      hasSessionSearch && h(SessionSearchCard, { disclosure: disclose('session-search'), options: state.sessionSearch }),
      h(FollowupCard, { disclosure: disclose('followup-suggestions'), state }),
      h(FollowupCard, { disclosure: disclose('selection-followup'), state, selection: true }),
      h(ExpandableCard, { disclosure: instructions, title: t('tab.instructions') },
        h(Divider),
        instructions.open && h(InstructionsTab, { ui, draft: instructionDraft, R }),
      ),

      // Card 1.5: Attachment Card Style (standalone expandable card)
      h(
        ExpandableCard,
        {
          disclosure: disclose('attach-cards'),
          title: t('general.attachCards.title'),
          description: t('general.attachCards.desc'),
          checked: state.claudeAttachmentCards === true,
          onChange: (next) => settingsStore.setSetting('claudeAttachmentCards', next),
        },
        h(Divider),
        h(SettingRow, {
          title: t('general.attachCards.styleLabel'),
          description: t('general.attachCards.styleDesc'),
          control: h(SelectDropdown, {
            value: state.attachmentCardStyle === 'compact' ? 'compact' : 'claude',
            ariaLabel: t('general.attachCards.styleLabel'),
            minWidth: 152,
            maxWidth: 210,
            options: [
              { value: 'claude', label: t('general.attachCards.styleClaude') },
              { value: 'compact', label: t('general.attachCards.styleCompact') },
            ],
            onChange: (style) => settingsStore.setSetting('attachmentCardStyle', style),
          }),
        }),
      ),

      // Card 2: Temp Workspace (standalone expandable card)
      h(
        ExpandableCard,
        {
          disclosure: tempDir,
          title: t('general.tempWs.title'),
          description: t('general.tempWs.desc'),
          checked: state.tempWorkspaceSession === true,
          onChange: (next) => settingsStore.setSetting('tempWorkspaceSession', next),
          action: state.tempWorkspaceSession === true
            ? h(ActionButton, { label: starting ? t('general.tempWs.creating') : t('general.tempWs.newBtn'), disabled: starting, onClick: onStartTemp })
            : null,
        },
        h(Divider),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px 14px' } },
          h('div', { style: { fontSize: 12, color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))' } }, dirStatusText),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6 } },
            h('input', {
              type: 'text',
              value: dirInput,
              disabled: !dirLoaded || dirSaving,
              onChange: (e) => { setDirInput(e.target.value); setDirNoticeKey('') },
              placeholder: defaultDir || '~/.dsh/tweakeroo/temp-workspaces',
              style: {
                flex: 1,
                minWidth: 0,
                padding: '6px 10px',
                borderRadius: 7,
                fontSize: 12.5,
                color: 'var(--ds-text-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
              },
            }),
            canBrowse ? h(ActionButton, { label: t('general.tempWs.browse'), disabled: !dirLoaded || dirSaving, onClick: onBrowseDir }) : null,
            h(ActionButton, { label: t('general.tempWs.save'), tone: 'primary', disabled: saveDisabled, onClick: onSaveDir }),
            h(ActionButton, { label: t('general.tempWs.resetBtn'), disabled: resetDisabled, onClick: onResetDir }),
          ),
        ),
      ),

      // Card 3: Paste Dock (standalone expandable card)
      h(
        ExpandableCard,
        {
          disclosure: disclose('paste-dock'),
          title: t('general.paste.title'),
          description: t('general.paste.desc'),
          checked: pasteState.enabled === true,
          onChange: (enabled) => pasteStore?.update({ enabled }),
        },
        h(Divider),
        h(SettingRow, {
          title: t('general.paste.minChars'),
          description: t('general.paste.minCharsDesc'),
          control: h(SegmentedControl, {
            value: pasteState.minChars ?? 800,
            options: [
              { value: 300, label: '300' },
              { value: 800, label: '800' },
              { value: 1500, label: '1500' },
              { value: 3000, label: '3000' },
            ],
            onChange: (minChars) => pasteStore?.update({ minChars }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.paste.minLines'),
          description: t('general.paste.minLinesDesc'),
          control: h(SegmentedControl, {
            value: pasteState.minLines ?? 15,
            options: [
              { value: 8, label: t('general.paste.linesUnit', { n: 8 }) },
              { value: 15, label: t('general.paste.linesUnit', { n: 15 }) },
              { value: 30, label: t('general.paste.linesUnit', { n: 30 }) },
              { value: 50, label: t('general.paste.linesUnit', { n: 50 }) },
            ],
            onChange: (minLines) => pasteStore?.update({ minLines }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.paste.submitMode'),
          description: t('general.paste.submitModeDesc'),
          control: h(SegmentedControl, {
            value: pasteState.submitMode ?? 'inline',
            options: [
              { value: 'inline', label: t('general.paste.submitMode.inline') },
              { value: 'file-path', label: t('general.paste.submitMode.filePath') },
            ],
            onChange: (submitMode) => pasteStore?.update({ submitMode }),
          }),
        }),
      ),

      // Card 4: Prompt Presets (standalone expandable card)
      h(PromptPresetsCard, { disclosure: disclose('prompt-presets') }),

      // Card 5: Prompt Polish (standalone expandable card)
      h(PromptPolishCard, { disclosure: disclose('prompt-polish') }),

      // Card 5: Effort Slider (standalone expandable card)
      h(
        ExpandableCard,
        {
          disclosure: effortDisclosure,
          title: t('general.effort.title'),
          description: t('general.effort.desc'),
          checked: effortState.enabled === true,
          onChange: (enabled) => effortStore?.update({ enabled }),
        },
        h(Divider),
        h(SettingRow, {
          title: t('general.effort.accent'),
          description: t('general.effort.accentDesc'),
          control: h(SegmentedControl, {
            value: effortState.accent ?? 'violet',
            options: [
              { value: 'violet', label: t('general.effort.accent.violet') },
              { value: 'cyan', label: t('general.effort.accent.cyan') },
              { value: 'pink', label: t('general.effort.accent.pink') },
              { value: 'amber', label: t('general.effort.accent.amber') },
            ],
            onChange: (accent) => effortStore?.update({ accent }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.effort.knob'),
          description: t('general.effort.knobDesc'),
          control: h(EffortShapeSlider, {
            open: effortDisclosure.open,
            settings: effortState,
            onChange: (knobShape) => effortStore?.update({ knobShape }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.effort.starfield'),
          description: t('general.effort.starfieldDesc'),
          control: h(ToggleSwitch, {
            checked: effortState.starfield !== false,
            ariaLabel: t('general.effort.starfield'),
            onChange: (starfield) => effortStore?.update({ starfield }),
          }),
        }),
      ),

      // Card 5.5: Model Groups & Favorites (standalone expandable card)
      h(
        ExpandableCard,
        {
          disclosure: disclose('model-groups'),
          title: t('general.modelGroups.title'),
          description: t('general.modelGroups.desc'),
          checked: modelGroupsState.enabled === true,
          onChange: (enabled) => modelGroupsStore?.update({ enabled }),
        },
        h(Divider),
        h(SettingRow, {
          title: t('general.modelGroups.favorites'),
          description: t('general.modelGroups.favoritesDesc'),
          control: h(ToggleSwitch, {
            checked: modelGroupsState.showFavorites !== false,
            ariaLabel: t('general.modelGroups.favorites'),
            onChange: (showFavorites) => modelGroupsStore?.update({ showFavorites }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.modelGroups.remember'),
          description: t('general.modelGroups.rememberDesc'),
          control: h(ToggleSwitch, {
            checked: modelGroupsState.rememberState !== false,
            ariaLabel: t('general.modelGroups.remember'),
            onChange: (rememberState) => modelGroupsStore?.update({ rememberState }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.modelGroups.resetStates'),
          description: t('general.modelGroups.resetStatesDesc', {
            saved: (modelGroupsState.expandedGroups?.length || 0) + (modelGroupsState.collapsedGroups?.length || 0),
            favs: modelGroupsState.favorites?.length || 0,
          }),
          control: h(ActionButton, {
            label: t('general.modelGroups.resetStatesBtn'),
            disabled: ((modelGroupsState.expandedGroups?.length || 0) + (modelGroupsState.collapsedGroups?.length || 0)) === 0,
            onClick: () => modelGroupsStore?.resetGroupStates?.(),
          }),
        }),
      ),

      // Card 5: Smooth Stream (standalone expandable card)
      h(SmoothStreamCard, { disclosure: disclose('smooth-stream') }),

      // Card 6: Archive Cleaner (standalone expandable card)
      h(ArchiveCleanerCard, { disclosure: disclose('archive-cleaner') }),

      // Card 7: LAN Access (standalone expandable card)
      h(LanAccessCard, { disclosure: disclose('lan-access') }),
    )
  }
}
