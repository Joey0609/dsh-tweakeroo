// Main "更多设置" (More Settings) shell with Q-bounce draggable top pill slider tabs.

import { t, useLocaleRevision } from '../i18n.js'
import { createUiPrimitives } from './primitives.js'
import { createGeneralTab } from './GeneralTab.js'
import { createNotifySoundTab } from './NotifySoundTab.js'
import { createContextRulesTab } from './ContextRulesTab.js'

export function createSettingsPanel(settingsStore, smoothStore, ctx, pasteStore, effortStore, notifyStore) {
  if (!React || typeof React.createElement !== 'function') {
    return () => null
  }
  const h = React.createElement
  const ui = createUiPrimitives(React)
  const GeneralTab = createGeneralTab(React, ui, settingsStore, smoothStore, ctx, pasteStore, effortStore)
  const NotifySoundTab = createNotifySoundTab(React, ui, notifyStore)
  const ContextRulesTab = createContextRulesTab(React, ui, settingsStore)

  return function TweakerooSettingsPanel() {
    useLocaleRevision(React)
    const [activeTab, setActiveTab] = typeof React.useState === 'function'
      ? React.useState('general')
      : ['general', () => {}]

    const state = typeof React.useSyncExternalStore === 'function'
      ? React.useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
      : settingsStore.getSnapshot()

    const tabs = [
      { id: 'general', label: t('tab.general') },
      { id: 'notify', label: t('tab.notify') },
      { id: 'context', label: t('tab.context') },
    ]

    const body = activeTab === 'context'
      ? h(ContextRulesTab)
      : (activeTab === 'notify' ? h(NotifySoundTab) : h(GeneralTab, { state }))

    return h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          padding: '4px 0',
          color: 'var(--ds-text-primary, inherit)',
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        h('div', { style: { fontSize: 16, fontWeight: 600, lineHeight: '22px' } }, t('section.label')),
        h(
          'div',
          {
            style: {
              fontSize: 12,
              lineHeight: '18px',
              color: 'var(--ds-text-secondary, var(--ds-text-muted, rgba(128, 128, 128, 0.85)))',
            },
          },
          t('app.subtitle'),
        ),
      ),
      h(ui.PillTabs, {
        tabs,
        activeId: activeTab,
        onChange: setActiveTab,
      }),
      body,
    )
  }
}
