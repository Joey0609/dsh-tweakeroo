// Standalone expandable Prompt Polish card inside General tab (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet } from '../../core/services.js'
import { PROMPT_POLISH_API } from '../../features/prompts/polish-engine.js'

export function createPromptPolishCard(R, ui, polishStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, SelectDropdown, Collapsible } = ui

  return function PromptPolishCard() {
    useLocaleRevision(R)
    const cfg = polishStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(polishStore.subscribe, polishStore.getSnapshot)
      : (polishStore ? polishStore.getSnapshot() : {
        enabled: false,
        style: 'concise',
        provider: '',
        model: '',
        customInstruction: '',
      })

    const [catalog, setCatalog] = R.useState({ available: true, defaultModel: null, models: [] })
    const [instrInput, setInstrInput] = R.useState(cfg.customInstruction || '')

    R.useEffect(() => {
      setInstrInput(cfg.customInstruction || '')
    }, [cfg.customInstruction])

    R.useEffect(() => {
      if (cfg.enabled !== true) return
      let alive = true
      apiGet(PROMPT_POLISH_API).then((res) => {
        if (!alive || !res || !res.ok) return
        setCatalog({
          available: res.available !== false,
          defaultModel: res.defaultModel || null,
          models: Array.isArray(res.models) ? res.models : [],
        })
      })
      return () => { alive = false }
    }, [cfg.enabled])

    const selectedModelKey = cfg.provider && cfg.model ? `${cfg.provider}::${cfg.model}` : ''
    const defaultLabel = catalog.defaultModel
      ? t('polish.modelAutoNamed', { model: `${catalog.defaultModel.provider}/${catalog.defaultModel.model}` })
      : t('polish.modelAuto')

    return h(
      SettingCard,
      null,
      h(SettingRow, {
        title: t('polish.title'),
        description: t('polish.desc'),
        control: h(ToggleSwitch, {
          checked: cfg.enabled === true,
          ariaLabel: t('polish.title'),
          onChange: (enabled) => polishStore?.update({ enabled }),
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
            title: t('polish.styleTitle'),
            description: t('polish.styleDesc'),
            control: h(SegmentedControl, {
              value: cfg.style || 'concise',
              options: [
                { value: 'concise', label: t('polish.style.concise') },
                { value: 'structured', label: t('polish.style.structured') },
                { value: 'engineering', label: t('polish.style.engineering') },
              ],
              onChange: (style) => polishStore?.update({ style }),
            }),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('polish.modelTitle'),
            description: t('polish.modelDesc'),
            control: h(SelectDropdown, {
              value: selectedModelKey,
              ariaLabel: t('polish.modelTitle'),
              minWidth: 184,
              maxWidth: 240,
              options: [
                { value: '', label: defaultLabel },
                ...catalog.models.map((m) => ({
                  value: `${m.provider}::${m.model}`,
                  label: `${m.providerName || m.provider} / ${m.name || m.model}`,
                })),
              ],
              onChange: (val) => {
                if (!val) {
                  polishStore?.update({ provider: '', model: '' })
                } else {
                  const idx = val.indexOf('::')
                  if (idx > 0) {
                    polishStore?.update({
                      provider: val.slice(0, idx),
                      model: val.slice(idx + 2),
                    })
                  }
                }
              },
            }),
          }),
          h(Divider),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 16px 14px' } },
            h('div', { style: { fontSize: 13, fontWeight: 500 } }, t('polish.customTitle')),
            h('div', { style: { fontSize: 12, color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))' } }, t('polish.customDesc')),
            h('input', {
              type: 'text',
              value: instrInput,
              placeholder: t('polish.customPlaceholder'),
              onChange: (e) => setInstrInput(e.target.value),
              onBlur: () => polishStore?.update({ customInstruction: instrInput }),
              onKeyDown: (e) => {
                if (e.key === 'Enter') {
                  polishStore?.update({ customInstruction: instrInput })
                }
              },
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '6px 10px',
                borderRadius: 7,
                fontSize: 12.5,
                color: 'var(--ds-text-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
              },
            }),
          ),
        ),
      ),
    )
  }
}
