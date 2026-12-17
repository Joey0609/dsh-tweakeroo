import { t } from '../../core/i18n.js'
import { historyFailureKey, requestSessionSearch } from '../../features/workspace/session-search.js'

export function createSessionSearchCard(R, ui, store) {
  const h = R.createElement
  return function SessionSearchCard({ disclosure, options = {} }) {
    const [notice, setNotice] = R.useState('')
    const update = patch => store.setSetting('sessionSearch', patch)
    const controls = []
    const row = (key, control, description) => controls.push(
      h(ui.Divider, { key: key + '-sep' }),
      h(ui.SettingRow, { key, title: t('history.' + key), control, description }),
    )
    for (const key of ['includeUser', 'includeAssistant', 'includeTools', 'includeArchived', 'highlight']) {
      row(key, h(ui.ToggleSwitch, {
        checked: options[key], ariaLabel: t('history.' + key), onChange: value => update({ [key]: value }),
      }))
    }
    row('scope', h(ui.SelectDropdown, {
      ariaLabel: t('history.scope'), value: options.currentWorkspace ? 'current' : 'allWorkspaces',
      options: ['allWorkspaces', 'current'].map(value => ({ value, label: t('history.' + value) })),
      onChange: value => update({ currentWorkspace: value === 'current' }),
    }))
    row('index', h(ui.ActionButton, {
      label: t('history.rebuild'), disabled: notice === 'busy',
      onClick: async () => {
        setNotice('busy')
        try { await requestSessionSearch({ action: 'rebuild' }); setNotice('cleared') }
        catch (error) { setNotice(historyFailureKey(error)) }
      },
    }), notice && t('history.' + notice))
    return h(ui.ExpandableCard, {
      disclosure, title: t('history.name'), description: t('history.desc'),
      checked: options.enabled === true, onChange: enabled => update({ enabled }),
    }, ...controls)
  }
}
