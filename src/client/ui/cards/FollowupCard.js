import { t } from '../../core/i18n.js'
import { apiGet } from '../../core/services.js'
import { PROMPT_POLISH_API } from '../../features/prompts/polish-engine.js'
import { followupOptions } from '../../../host/services/followup-options.js'

export function createFollowupCard(R, ui, store) {
  const h = R.createElement
  function NumberField({ value, min, max, label, onChange }) {
    const [text, setText] = R.useState(String(value))
    R.useEffect(() => setText(String(value)), [value])
    return h('input', {
      'aria-label': label, type: 'number', inputMode: 'numeric', value: text, min, max,
      onChange: e => setText(e.target.value),
      onKeyDown: e => { if (e.key === 'Enter') e.currentTarget.blur() },
      onBlur: () => {
        const n = text === '' ? value : Math.min(max, Math.max(min, Math.round(Number(text))))
        setText(String(n))
        if (n !== value) onChange(n)
      },
      style: { width: 100, boxSizing: 'border-box', background: 'var(--ds-surface-input,#8881)', color: 'inherit', fontSize: 13, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2,#8884)' },
    })
  }
  return function FollowupCard({ disclosure, state, selection = false }) {
    const enabledKey = selection ? 'selectionFollowup' : 'followupSuggestions'
    const optionsKey = selection ? 'selectionOptions' : 'suggestionOptions'
    const options = followupOptions(state[optionsKey], selection)
    const update = patch => store.setSetting(optionsKey, patch)
    const [models, setModels] = R.useState([])
    const custom = options.mode === 'custom'
    const cached = options.mode === 'cache'
    R.useEffect(() => {
      if (!disclosure.open || !custom) return
      let live = true
      void apiGet(PROMPT_POLISH_API).then(result => {
        if (live && Array.isArray(result?.models)) setModels(result.models)
      })
      return () => { live = false }
    }, [custom, disclosure.open])
    const rows = []
    const row = (label, control, description) => rows.push(
      h(ui.Divider, { key: label + '-divider' }), h(ui.SettingRow, { key: label, title: t(label), control, description }),
    )
    const select = (label, key, values, disabled = false) => row(label, h(ui.SelectDropdown, {
      value: disabled ? 'inherit' : options[key], ariaLabel: t(label), disabled, minWidth: 138, maxWidth: 185,
      options: values.map(value => ({ value, label: t(`followups.${value}`) })), onChange: value => update({ [key]: value }),
    }))
    const number = (label, key, min, max, unit = 1) => row(label, h(NumberField, {
      value: options[key] / unit, min, max, label: t(label), onChange: value => update({ [key]: value * unit }),
    }))
    if (!selection) {
      const inline = state.followupPosition === 'input'
      row('followups.position', h(ui.SegmentedControl, {
        value: inline ? 'input' : 'tail',
        options: ['tail', 'input'].map(value => ({ value, label: t(`followups.${value}`) })),
        onChange: value => store.setSetting('followupPosition', value),
      }))
      row('followups.count', h(ui.SegmentedControl, {
        value: inline ? 1 : state.followupCount, disabled: inline,
        options: [1, 2, 3].map(value => ({ value, label: String(value) })),
        onChange: count => { if (!inline) store.setSetting('followupCount', count) },
      }))
    }
    select('followups.mode', 'mode', ['compact', 'cache', 'custom'])
    if (custom) {
      const key = options.provider && options.model ? JSON.stringify([options.provider, options.model]) : ''
      const routes = models.map(m => ({ value: JSON.stringify([m.provider, m.model]), label: `${m.providerName || m.provider} / ${m.name || m.model}` }))
      if (key && !routes.some(route => route.value === key)) routes.unshift({ value: key, label: `${options.provider} / ${options.model}` })
      row('followups.model', h(ui.SelectDropdown, {
        value: key, ariaLabel: t('followups.model'), minWidth: 138, maxWidth: 215,
        options: [{ value: '', label: t('followups.choose') }, ...routes],
        onChange: value => { const [provider, model] = value ? JSON.parse(value) : ['', '']; update({ provider, model }) },
      }))
    }
    const selectedModel = custom && options.provider && options.model
      ? models.find(m => m.provider === options.provider && m.model === options.model)
      : null
    const effortValues = selectedModel && Array.isArray(selectedModel.efforts) && selectedModel.efforts.length > 0
      ? [...new Set(['lowest', 'inherit', ...selectedModel.efforts.map(e => e.id)])]
      : ['lowest', 'inherit', 'low', 'medium', 'high']
    const effortDisabled = cached || (selectedModel && Array.isArray(selectedModel.efforts) && selectedModel.efforts.length === 0)
    const effortLabel = id => {
      const customName = selectedModel?.efforts?.find?.(e => e.id === id)?.name
      const map = { lowest: t('followups.lowest'), inherit: t('followups.inherit'), low: t('followups.low'), medium: t('followups.medium'), high: t('followups.high') }
      return map[id] || customName || id
    }
    if (selection && !cached) select('followups.context', 'context', ['selection', 'recent', 'all'])
    row('followups.effort', h(ui.SelectDropdown, {
      value: effortDisabled ? 'inherit' : (effortValues.includes(options.effort) ? options.effort : 'lowest'),
      ariaLabel: t('followups.effort'), disabled: effortDisabled, minWidth: 138, maxWidth: 185,
      options: effortValues.map(value => ({ value, label: effortLabel(value) })),
      onChange: value => update({ effort: value }),
    }))
    if (!cached) number(selection ? 'followups.contextTotal' : 'followups.contextSide', 'maxContextChars', 128, selection ? 48000 : 12000)
    number('followups.maxTokens', 'maxTokens', 64, selection ? 32768 : 8192)
    number('followups.timeout', 'timeoutMs', 5, 300, 1000)
    return h(ui.ExpandableCard, {
      disclosure, checked: state[enabledKey], onChange: next => store.setSetting(enabledKey, next),
      title: t(selection ? 'selection.title' : 'followups.title'),
      notice: cached ? t('followups.warning') : t(selection ? 'selection.cost' : 'followups.cost'),
    }, ...rows)
  }
}
