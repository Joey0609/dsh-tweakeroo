// Context management: local preferences stay available while the Host loads rules.

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost } from '../../core/services.js'

const CONTEXT_API_ROUTE = '/plugins/tweakeroo/context'

// On failure, keep the last accepted inventory (including any expanded row).
export async function requestContextInventory(payload, fetchFn) {
  const data = payload
    ? await apiPost(CONTEXT_API_ROUTE, payload, fetchFn)
    : await apiGet(CONTEXT_API_ROUTE, fetchFn)
  return data?.ok ? { data, status: '' } : { status: payload ? 'saveFailed' : 'loadFailed' }
}

export function createContextRulesTab(R, ui, settingsStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton } = ui

  return function ContextRulesTab({ state }) {
    useLocaleRevision(R)
    const [{ data, status }, setInventory] = R.useState({ status: 'loading' })
    const busy = status === 'loading' || status === 'saving'
    const [expandedKey, setExpandedKey] = R.useState(null)
    const [ruleName, setRuleName] = R.useState('')
    const [ruleTarget, setRuleTarget] = R.useState('runtime-context')
    const [ruleText, setRuleText] = R.useState('')

    const request = R.useCallback(async payload => {
      setInventory(current => ({ ...current, status: payload ? 'saving' : 'loading' }))
      const result = await requestContextInventory(payload)
      setInventory(current => ({ ...current, ...result }))
      return result.data !== undefined
    }, [])

    R.useEffect(() => { void request() }, [request])

    const addCustomRule = async () => {
      const name = ruleName.trim()
      const text = ruleText.trim()
      if (!name || !text || busy) return
      const saved = await request({
        action: 'upsert-rule',
        rule: { name, target: ruleTarget, enabled: true, text },
      })
      if (saved) {
        setRuleName(current => current === ruleName ? '' : current)
        setRuleText(current => current === ruleText ? '' : current)
      }
    }

    const sections = data?.sections ?? []
    const contexts = data?.contexts ?? []
    const customRules = data?.customRules ?? []

    function renderEntryRow(item, kind, idx) {
      const key = `${kind}:${item.name}`
      const isExpanded = expandedKey === key
      return h(
        'div',
        { key },
        idx > 0 ? h(Divider) : null,
        h(SettingRow, {
          title: item.name,
          badge: h(Badge, { text: `≈${item.tokens} tok` }),
          description: item.preview ? `${item.preview.slice(0, 96)}${item.preview.length > 96 ? '…' : ''}` : t('context.empty'),
          control: h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h(ActionButton, {
              label: isExpanded ? t('context.collapse') : t('context.raw'),
              onClick: () => setExpandedKey(isExpanded ? null : key),
            }),
            h(ToggleSwitch, {
              checked: item.enabled !== false,
              disabled: busy,
              ariaLabel: item.name,
              onChange: (next) => request({
                action: kind === 'section' ? 'toggle-section' : 'toggle-context',
                name: item.name,
                enabled: next,
              }),
            }),
          ),
        }),
        isExpanded
          ? h(
            'pre',
            {
              style: {
                margin: '0 16px 12px',
                padding: 10,
                borderRadius: 8,
                fontSize: 11.5,
                lineHeight: '17px',
                maxHeight: 200,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                backgroundColor: 'var(--ds-surface-muted, rgba(128, 128, 128, 0.08))',
              },
            },
            item.text || t('context.empty'),
          )
          : null,
      )
    }

    const controls = h(SettingCard, null,
      h(SettingRow, {
        title: t('context.panelTitle'),
        demoId: 'context-panel',
        control: h(ToggleSwitch, {
          checked: state.contextPanel === true,
          ariaLabel: t('context.panelTitle'),
          onChange: next => settingsStore.setSetting('contextPanel', next),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('general.timeCtx.title'),
        demoId: 'time-context',
        wrapControl: true,
        description: t('context.timeCtx.desc'),
        control: h(SegmentedControl, {
          value: state.timeContextMode,
          options: [
            { value: 'default', label: t('general.timeCtx.modeDefault') },
            { value: 'compact', label: t('general.timeCtx.modeCompact') },
            { value: 'remove', label: t('general.timeCtx.modeRemove') },
          ],
          onChange: mode => settingsStore.setSetting('timeContextMode', mode),
        }),
      }),
    )
    const stack = { style: { display: 'flex', flexDirection: 'column', gap: 14 } }
    const refresh = h(ActionButton, { label: t('context.refresh'), disabled: busy, onClick: () => request() })
    const feedback = status && h('div', {
      role: busy ? 'status' : 'alert',
      style: { fontSize: 13, color: busy ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-state-error-primary)' },
    }, t(`context.${status}`))
    if (!data) return h('div', stack, controls,
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, feedback, !busy && refresh))
    return h(
      'div', stack, controls, feedback,
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.runtimeHeading', { n: contexts.length })),
        refresh,
      ),
      h(
        SettingCard,
        null,
        contexts.length > 0
          ? contexts.map((item, idx) => renderEntryRow(item, 'context', idx))
          : h(SettingRow, { title: t('context.noRuntime'), description: t('context.noRuntimeDesc') }),
      ),
      h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.systemHeading', { n: sections.length })),
      h(
        SettingCard,
        null,
        sections.length > 0
          ? sections.map((item, idx) => renderEntryRow(item, 'section', idx))
          : h(SettingRow, { title: t('context.noSystem'), description: t('context.noSystemDesc') }),
      ),
      h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.customHeading', { n: customRules.length })),
      h(
        SettingCard,
        null,
        customRules.map((rule, idx) => h(
          'div',
          { key: rule.id },
          idx > 0 ? h(Divider) : null,
          h(SettingRow, {
            title: rule.name,
            badge: h(Badge, { text: rule.target === 'system' ? 'System' : 'Runtime', tone: 'accent' }),
            description: rule.text.slice(0, 120),
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h(ActionButton, {
                label: t('context.delete'),
                tone: 'danger',
                disabled: busy,
                onClick: () => request({ action: 'delete-rule', id: rule.id }),
              }),
              h(ToggleSwitch, {
                checked: rule.enabled !== false,
                disabled: busy,
                ariaLabel: rule.name,
                onChange: (next) => request({ action: 'toggle-rule', id: rule.id, enabled: next }),
              }),
            ),
          }),
        )),
        customRules.length > 0 ? h(Divider) : null,
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px' } },
          h(
            'div',
            { style: { display: 'flex', gap: 8, alignItems: 'center' } },
            h('input', {
              type: 'text',
              value: ruleName,
              onChange: (e) => setRuleName(e.target.value),
              placeholder: t('context.ruleNamePlaceholder'),
              style: {
                flex: 1,
                padding: '6px 10px',
                borderRadius: 7,
                fontSize: 12.5,
                color: 'var(--ds-text-primary, inherit)',
                backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
                border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
              },
            }),
            h(SegmentedControl, {
              value: ruleTarget,
              options: [
                { value: 'runtime-context', label: 'Runtime' },
                { value: 'system', label: 'System' },
              ],
              onChange: setRuleTarget,
            }),
          ),
          h('textarea', {
            value: ruleText,
            onChange: (e) => setRuleText(e.target.value),
            rows: 3,
            placeholder: t('context.ruleTextPlaceholder'),
            style: {
              width: '100%',
              boxSizing: 'border-box',
              padding: '7px 10px',
              borderRadius: 7,
              fontSize: 12.5,
              resize: 'vertical',
              color: 'var(--ds-text-primary, inherit)',
              backgroundColor: 'var(--ds-surface-input, rgba(128, 128, 128, 0.08))',
              border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
            },
          }),
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end' } },
            h(ActionButton, {
              label: t('context.addRule'),
              tone: 'primary',
              disabled: busy || !ruleName.trim() || !ruleText.trim(),
              onClick: addCustomRule,
            }),
          ),
        ),
      ),
    )
  }
}
