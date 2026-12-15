// Tab 3: Context Injection Rules (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost } from '../../core/services.js'

const CONTEXT_API_ROUTE = '/plugins/tweakeroo/context'

export function createContextRulesTab(R, ui, settingsStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton } = ui

  return function ContextRulesTab() {
    useLocaleRevision(R)
    const [data, setData] = R.useState(null)
    const [loading, setLoading] = R.useState(true)
    const [expandedKey, setExpandedKey] = R.useState(null)
    const [ruleName, setRuleName] = R.useState('')
    const [ruleTarget, setRuleTarget] = R.useState('runtime-context')
    const [ruleText, setRuleText] = R.useState('')

    const load = R.useCallback(() => {
      setLoading(true)
      apiGet(CONTEXT_API_ROUTE).then((res) => {
        if (res && res.ok) setData(res)
        setLoading(false)
      })
    }, [])

    R.useEffect(() => { load() }, [load])

    const runAction = R.useCallback((payload) => {
      apiPost(CONTEXT_API_ROUTE, payload).then((res) => {
        if (res && res.ok) {
          setData(res)
          if (payload.action === 'toggle-time-context') {
            settingsStore.setSetting('removeTimeContext', payload.removeTimeContext)
          } else if (payload.action === 'set-time-context-mode') {
            settingsStore.setSetting('timeContextMode', payload.timeContextMode)
          }
        }
      })
    }, [])

    const addCustomRule = R.useCallback(() => {
      const name = ruleName.trim()
      const text = ruleText.trim()
      if (!name || !text) return
      runAction({
        action: 'upsert-rule',
        rule: { name, target: ruleTarget, enabled: true, text },
      })
      setRuleName('')
      setRuleText('')
    }, [ruleName, ruleTarget, ruleText, runAction])

    if (loading && !data) {
      return h('div', { style: { fontSize: 13, opacity: 0.7, padding: '12px 2px' } }, t('context.loading'))
    }

    const sections = data?.sections ?? []
    const contexts = data?.contexts ?? []
    const customRules = data?.customRules ?? []
    const timeContextMode = data?.timeContextMode || (data?.removeTimeContext === true ? 'remove' : 'default')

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
              ariaLabel: item.name,
              onChange: (next) => runAction({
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

    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('general.timeCtx.title'),
          badge: h(Badge, { text: 'pre-step', tone: 'accent' }),
          description: t('context.timeCtx.desc'),
          control: h(SegmentedControl, {
            value: timeContextMode,
            options: [
              { value: 'default', label: t('general.timeCtx.modeDefault') },
              { value: 'compact', label: t('general.timeCtx.modeCompact') },
              { value: 'remove', label: t('general.timeCtx.modeRemove') },
            ],
            onChange: (mode) => runAction({ action: 'set-time-context-mode', timeContextMode: mode }),
          }),
        }),
      ),
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('div', { style: { fontSize: 12.5, fontWeight: 600, opacity: 0.8 } }, t('context.runtimeHeading', { n: contexts.length })),
        h(ActionButton, { label: t('context.refresh'), onClick: load }),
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
                onClick: () => runAction({ action: 'delete-rule', id: rule.id }),
              }),
              h(ToggleSwitch, {
                checked: rule.enabled !== false,
                ariaLabel: rule.name,
                onChange: (next) => runAction({ action: 'toggle-rule', id: rule.id, enabled: next }),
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
              disabled: !ruleName.trim() || !ruleText.trim(),
              onClick: addCustomRule,
            }),
          ),
        ),
      ),
    )
  }
}
