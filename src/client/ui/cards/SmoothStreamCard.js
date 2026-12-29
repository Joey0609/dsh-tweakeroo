// Standalone expandable card for Smooth Stream (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'

export function createSmoothStreamCard(R, ui, smoothStore) {
  const h = R.createElement
  const { SettingRow, Divider, ToggleSwitch, SegmentedControl, ExpandableCard } = ui

  return function SmoothStreamCard({ disclosure }) {
    useLocaleRevision(R)
    const s = smoothStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(smoothStore.subscribe, smoothStore.getSnapshot)
      : (smoothStore ? smoothStore.getSnapshot() : { enabled: false })

    const patch = R.useCallback((partial) => {
      smoothStore?.update(partial)
    }, [])

    return h(
      ExpandableCard,
      {
        disclosure,
        title: t('smooth.enabled.title'),
        description: t('smooth.enabled.desc'),
        checked: s.enabled === true,
        onChange: (enabled) => patch({ enabled }),
      },
      h(Divider),
      h(SettingRow, {
        title: t('smooth.fade.title'),
        control: h(ToggleSwitch, {
          checked: s.logarithmicFade !== false,
          ariaLabel: t('smooth.fade.title'),
          onChange: (logarithmicFade) => patch({ logarithmicFade }),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('smooth.scroll.title'),
        control: h(ToggleSwitch, {
          checked: s.controlScroll !== false,
          ariaLabel: t('smooth.scroll.title'),
          onChange: (controlScroll) => patch({ controlScroll }),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('smooth.thinkRunning.title'),
        wrapControl: true,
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
        wrapControl: true,
        control: h(SegmentedControl, {
          value: s.thinkSettled ?? 'collapsed',
          options: [
            { value: 'expanded', label: t('smooth.fold.expanded') },
            { value: 'collapsed', label: t('smooth.fold.collapsed') },
          ],
          onChange: (thinkSettled) => patch({ thinkSettled }),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('smooth.motion.title'),
        wrapControl: true,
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
    )
  }
}
