// Standalone expandable Prompt Presets card inside General tab (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import {
  BUILTIN_PROMPT_PRESETS,
  PROMPT_PRESET_CATEGORIES,
} from '../../features/prompts/presets-engine.js'

export function createPromptPresetsCard(R, ui, presetsStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, SelectDropdown, Badge, Collapsible } = ui

  return function PromptPresetsCard() {
    useLocaleRevision(R)
    const cfg = presetsStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(presetsStore.subscribe, presetsStore.getSnapshot)
      : (presetsStore ? presetsStore.getSnapshot() : {
        enabled: false,
        showBuiltins: true,
        insertMode: 'append',
        customPresets: [],
        pinnedIds: [],
      })

    const [nameDraft, setNameDraft] = R.useState('')
    const [catDraft, setCatDraft] = R.useState('custom')
    const [bodyDraft, setBodyDraft] = R.useState('')

    const onAddCustom = () => {
      const name = nameDraft.trim()
      const body = bodyDraft.trim()
      if (!name || !body) return
      presetsStore?.addPreset({ name, category: catDraft, body })
      setNameDraft('')
      setBodyDraft('')
    }

    const customPresets = Array.isArray(cfg.customPresets) ? cfg.customPresets : []

    return h(
      SettingCard,
      null,
      h(SettingRow, {
        title: t('presets.title'),
        description: t('presets.desc'),
        control: h(ToggleSwitch, {
          checked: cfg.enabled === true,
          ariaLabel: t('presets.title'),
          onChange: (enabled) => presetsStore?.update({ enabled }),
        }),
      }),
      h(
        Collapsible,
        { open: cfg.enabled === true },
        h(
          'div',
          null,
          h(Divider),
          h(SettingRow, {
            title: t('presets.insertModeTitle'),
            description: t('presets.insertModeDesc'),
            control: h(SegmentedControl, {
              value: cfg.insertMode || 'append',
              options: [
                { value: 'append', label: t('presets.mode.append') },
                { value: 'replace', label: t('presets.mode.replace') },
              ],
              onChange: (insertMode) => presetsStore?.update({ insertMode }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('presets.showBuiltinsTitle'),
            description: t('presets.showBuiltinsDesc', { n: BUILTIN_PROMPT_PRESETS.length }),
            control: h(ToggleSwitch, {
              checked: cfg.showBuiltins !== false,
              ariaLabel: t('presets.showBuiltinsTitle'),
              onChange: (showBuiltins) => presetsStore?.update({ showBuiltins }),
            }),
          }),
          h(Divider),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: '13px 16px 15px' } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 } },
              h('span', { style: { fontSize: 13, fontWeight: 500 } }, t('presets.customHeading', { n: customPresets.length })),
            ),
            customPresets.length > 0
              ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                customPresets.map((item) =>
                  h(
                    'div',
                    {
                      key: item.id,
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 9,
                        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.18))',
                        backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.06))',
                      },
                    },
                    h(
                      'div',
                      { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                        h('span', { style: { fontSize: 12.5, fontWeight: 500 } }, item.name),
                        h(Badge, { text: t(`presets.cat.${item.category}`) || item.category }),
                      ),
                      h(
                        'div',
                        {
                          style: {
                            fontSize: 11.5,
                            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          },
                        },
                        String(item.body || '').replace(/\s+/g, ' ').trim(),
                      ),
                    ),
                    h(ActionButton, {
                      label: t('presets.deleteBtn'),
                      tone: 'danger',
                      onClick: () => presetsStore?.deletePreset(item.id),
                    }),
                  ),
                ),
              )
              : null,
            h(
              'div',
              { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h('input', {
                type: 'text',
                value: nameDraft,
                placeholder: t('presets.namePlaceholder'),
                onChange: (e) => setNameDraft(e.target.value),
                style: {
                  flex: 1,
                  minWidth: 160,
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(SelectDropdown, {
                value: catDraft,
                ariaLabel: t('presets.categoryLabel'),
                minWidth: 116,
                options: PROMPT_PRESET_CATEGORIES.map((cat) => ({
                  value: cat,
                  label: t(`presets.cat.${cat}`),
                })),
                onChange: (nextCat) => setCatDraft(nextCat),
              }),
            ),
            h('textarea', {
              value: bodyDraft,
              placeholder: t('presets.bodyPlaceholder'),
              rows: 3,
              onChange: (e) => setBodyDraft(e.target.value),
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '7px 10px',
                borderRadius: 8,
                fontSize: 12.5,
                lineHeight: 1.5,
                resize: 'vertical',
                fontFamily: 'inherit',
                color: 'var(--dsw-alias-label-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
                border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                outline: 'none',
              },
            }),
            h(
              'div',
              { style: { display: 'flex', justifyContent: 'flex-end' } },
              h(ActionButton, {
                label: t('presets.addCustomBtn'),
                tone: 'primary',
                disabled: !nameDraft.trim() || !bodyDraft.trim(),
                onClick: onAddCustom,
              }),
            ),
          ),
        ),
      ),
    )
  }
}
