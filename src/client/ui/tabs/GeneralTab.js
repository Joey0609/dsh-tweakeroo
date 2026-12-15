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

const TEMP_WS_ROUTE = '/plugins/tweakeroo/temp-workspace'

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

export function createGeneralTab(R, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore, polishStore, presetsStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, Collapsible, SelectDropdown } = ui
  const SmoothStreamCard = createSmoothStreamCard(R, ui, smoothStore)
  const ArchiveCleanerCard = createArchiveCleanerCard(R, ui)
  const LanAccessCard = createLanAccessCard(R, ui)
  const PromptPolishCard = createPromptPolishCard(R, ui, polishStore)
  const PromptPresetsCard = createPromptPresetsCard(R, ui, presetsStore)

  return function GeneralTab({ state }) {
    useLocaleRevision(R)
    const pasteState = pasteStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(pasteStore.subscribe, pasteStore.getSnapshot)
      : (pasteStore ? pasteStore.getSnapshot() : { enabled: false, minChars: 800, minLines: 15, badgeFormat: 'at-path' })
    const effortState = effortStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(effortStore.subscribe, effortStore.getSnapshot)
      : (effortStore ? effortStore.getSnapshot() : { enabled: false, style: 'codex', knobShape: 'pill', accent: 'violet', starfield: true })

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

    R.useEffect(() => {
      if (state.tempWorkspaceSession === true) loadTempDir()
    }, [state.tempWorkspaceSession, loadTempDir])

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
          description: t('general.recentSort.desc'),
          control: h(ToggleSwitch, {
            checked: state.workspaceRecentSort === true,
            ariaLabel: t('general.recentSort.title'),
            onChange: (next) => settingsStore.setSetting('workspaceRecentSort', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.pinButton.title'),
          description: t('general.pinButton.desc'),
          control: h(ToggleSwitch, {
            checked: state.workspacePinButton === true,
            ariaLabel: t('general.pinButton.title'),
            onChange: (next) => settingsStore.setSetting('workspacePinButton', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.quickAttach.title'),
          description: t('general.quickAttach.desc'),
          control: h(ToggleSwitch, {
            checked: state.quickAttachButton === true,
            ariaLabel: t('general.quickAttach.title'),
            onChange: (next) => settingsStore.setSetting('quickAttachButton', next),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('general.timeCtx.title'),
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

      // Card 1.5: Attachment Card Style (standalone expandable card)
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.attachCards.title'),
          description: t('general.attachCards.desc'),
          control: h(ToggleSwitch, {
            checked: state.claudeAttachmentCards === true,
            ariaLabel: t('general.attachCards.title'),
            onChange: (next) => settingsStore.setSetting('claudeAttachmentCards', next),
          }),
        }),
        h(
          Collapsible,
          { open: state.claudeAttachmentCards === true },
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
      ),

      // Card 2: Temp Workspace (standalone expandable card)
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.tempWs.title'),
          description: t('general.tempWs.desc'),
          control: h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            state.tempWorkspaceSession === true
              ? h(ActionButton, { label: starting ? t('general.tempWs.creating') : t('general.tempWs.newBtn'), disabled: starting, onClick: onStartTemp })
              : null,
            h(ToggleSwitch, {
              checked: state.tempWorkspaceSession === true,
              ariaLabel: t('general.tempWs.title'),
              onChange: (next) => settingsStore.setSetting('tempWorkspaceSession', next),
            }),
          ),
        }),
        h(
          Collapsible,
          { open: state.tempWorkspaceSession === true },
          h(
            'div',
            null,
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
                canBrowse ? h(ActionButton, { label: t('general.tempWs.browse'), disabled: dirSaving, onClick: onBrowseDir }) : null,
                h(ActionButton, { label: t('general.tempWs.save'), tone: 'primary', disabled: saveDisabled, onClick: onSaveDir }),
                h(ActionButton, { label: t('general.tempWs.resetBtn'), disabled: resetDisabled, onClick: onResetDir }),
              ),
            ),
          ),
        ),
      ),

      // Card 3: Paste Dock (standalone expandable card)
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.paste.title'),
          description: t('general.paste.desc'),
          control: h(ToggleSwitch, {
            checked: pasteState.enabled === true,
            ariaLabel: t('general.paste.title'),
            onChange: (enabled) => pasteStore?.update({ enabled }),
          }),
        }),
        h(
          Collapsible,
          { open: pasteState.enabled === true },
          h(
            'div',
            null,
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
        ),
      ),

      // Card 4: Prompt Presets (standalone expandable card)
      h(PromptPresetsCard),

      // Card 5: Prompt Polish (standalone expandable card)
      h(PromptPolishCard),

      // Card 5: Effort Slider (standalone expandable card)
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.effort.title'),
          description: t('general.effort.desc'),
          control: h(ToggleSwitch, {
            checked: effortState.enabled === true,
            ariaLabel: t('general.effort.title'),
            onChange: (enabled) => effortStore?.update({ enabled }),
          }),
        }),
        h(
          Collapsible,
          { open: effortState.enabled === true },
          h(
            'div',
            null,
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
              control: h(SegmentedControl, {
                value: effortState.knobShape ?? 'pill',
                options: [
                  { value: 'pill', label: t('general.effort.knob.pill') },
                  { value: 'circle', label: t('general.effort.knob.circle') },
                  { value: 'diamond', label: t('general.effort.knob.diamond') },
                ],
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
        ),
      ),

      // Card 5: Smooth Stream (standalone expandable card)
      h(SmoothStreamCard),

      // Card 6: Archive Cleaner (standalone expandable card)
      h(ArchiveCleanerCard),

      // Card 7: LAN Access (standalone expandable card)
      h(LanAccessCard),
    )
  }
}
