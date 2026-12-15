// Standalone expandable card for Smooth Stream (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'

export function createSmoothStreamCard(R, ui, smoothStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Collapsible } = ui

  return function SmoothStreamCard() {
    useLocaleRevision(R)
    const s = smoothStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
      : (smoothStore ? smoothStore.getSnapshot() : { enabled: false, preset: 'balanced' })

    const patch = R.useCallback((partial) => {
      smoothStore?.update(partial)
    }, [])

    return h(
      SettingCard,
      null,
      h(SettingRow, {
        title: t('smooth.enabled.title'),
        description: t('smooth.enabled.desc'),
        control: h(ToggleSwitch, {
          checked: s.enabled === true,
          ariaLabel: t('smooth.enabled.title'),
          onChange: (enabled) => patch({ enabled }),
        }),
      }),
      h(
        Collapsible,
        { open: s.enabled === true },
        h(
          'div',
          null,
          h(Divider),
          h(SettingRow, {
            title: t('smooth.preset.title'),
            description: t('smooth.preset.desc'),
            control: h(SegmentedControl, {
              value: s.preset ?? 'balanced',
              options: [
                { value: 'realtime', label: t('smooth.preset.realtime') },
                { value: 'balanced', label: t('smooth.preset.balanced') },
                { value: 'silky', label: t('smooth.preset.silky') },
              ],
              onChange: (preset) => patch({ preset }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.fade.title'),
            description: t('smooth.fade.desc'),
            control: h(ToggleSwitch, {
              checked: s.logarithmicFade !== false,
              ariaLabel: t('smooth.fade.title'),
              onChange: (logarithmicFade) => patch({ logarithmicFade }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.scroll.title'),
            description: t('smooth.scroll.desc'),
            control: h(ToggleSwitch, {
              checked: s.controlScroll === true,
              ariaLabel: t('smooth.scroll.title'),
              onChange: (controlScroll) => patch({ controlScroll }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.thinkRunning.title'),
            description: t('smooth.thinkRunning.desc'),
            control: h(SegmentedControl, {
              value: s.thinkRunning ?? 'expanded',
              options: [
                { value: 'expanded', label: t('smooth.fold.expanded') },
                { value: 'collapsed', label: t('smooth.fold.collapsed') },
              ],
              onChange: (thinkRunning) => patch({ thinkRunning }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.thinkSettled.title'),
            description: t('smooth.thinkSettled.desc'),
            control: h(SegmentedControl, {
              value: s.thinkSettled ?? 'collapsed',
              options: [
                { value: 'expanded', label: t('smooth.fold.keepExpanded') },
                { value: 'collapsed', label: t('smooth.fold.autoCollapse') },
              ],
              onChange: (thinkSettled) => patch({ thinkSettled }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('smooth.motion.title'),
            description: t('smooth.motion.desc'),
            control: h(SegmentedControl, {
              value: s.motionPreference ?? 'auto',
              options: [
                { value: 'auto', label: t('smooth.motion.auto') },
                { value: 'force-smooth', label: t('smooth.motion.forceSmooth') },
                { value: 'force-reduced', label: t('smooth.motion.forceReduced') },
              ],
              onChange: (motionPreference) => patch({ motionPreference }),
            }),
          }),
        ),
      ),
    )
  }
}
