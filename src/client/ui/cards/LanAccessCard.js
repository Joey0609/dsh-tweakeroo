// Standalone expandable LAN Access card inside General tab (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost } from '../../core/services.js'

const LAN_ACCESS_API = '/plugins/tweakeroo/lan-access'

export function createLanAccessCard(R, ui) {
  const h = R.createElement
  const { SettingCard, SettingRow, ToggleSwitch, Divider, SelectDropdown, Collapsible } = ui

  return function LanAccessCard() {
    useLocaleRevision(R)
    const [status, setStatus] = R.useState(null)
    const [busy, setBusy] = R.useState(false)
    const [portDraft, setPortDraft] = R.useState('3081')
    const [pwDraft, setPwDraft] = R.useState('')
    const [showPassword, setShowPassword] = R.useState(false)
    const [notice, setNotice] = R.useState('')
    const [copied, setCopied] = R.useState(false)

    const applyStatus = (next) => {
      if (!next || typeof next !== 'object') return
      setStatus(next)
      if (typeof next.preferredPort === 'number') {
        setPortDraft(String(next.preferredPort))
      }
      setPwDraft(next.hasPassword && typeof next.displayPassword === 'string' ? next.displayPassword : '')
    }

    R.useEffect(() => {
      let alive = true
      apiGet(LAN_ACCESS_API).then((res) => {
        if (alive && res && res.ok && res.status) {
          applyStatus(res.status)
        }
      })
      return () => { alive = false }
    }, [])

    const onToggle = async (nextEnabled) => {
      if (busy) return
      setBusy(true)
      setNotice('')
      try {
        const res = await apiPost(LAN_ACCESS_API, { action: 'toggle', enabled: nextEnabled })
        if (res && res.ok && res.status) {
          applyStatus(res.status)
        } else if (res && res.error) {
          setNotice(res.error)
        }
      } finally {
        setBusy(false)
      }
    }

    const parsedPort = Number(portDraft)
    const validPort = Number.isInteger(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535
    const portDirty = validPort && status && parsedPort !== status.preferredPort

    const onSavePort = async () => {
      if (busy || !portDirty) return
      setBusy(true)
      setNotice('')
      try {
        const res = await apiPost(LAN_ACCESS_API, { action: 'set-port', port: parsedPort })
        if (res && res.ok && res.status) {
          applyStatus(res.status)
          setNotice(t('lan.portSaved', { port: res.status.boundPort ?? res.status.preferredPort }))
        } else if (res && res.error) {
          setNotice(res.error)
        }
      } finally {
        setBusy(false)
      }
    }

    const minPwLen = status?.minPasswordLength || 4
    const savedPassword = status?.hasPassword && typeof status?.displayPassword === 'string' ? status.displayPassword : ''
    const pwDirty = pwDraft.trim() !== savedPassword
    const pwCanSave = !busy && pwDirty && pwDraft.trim().length >= minPwLen

    const onSavePassword = async () => {
      const trimmed = pwDraft.trim()
      if (busy || !pwDirty || trimmed === '') return
      if (trimmed.length < minPwLen) {
        setNotice(t('lan.passwordTooShort', { min: minPwLen }))
        return
      }
      setBusy(true)
      setNotice('')
      try {
        const res = await apiPost(LAN_ACCESS_API, { action: 'set-password', password: trimmed })
        if (res && res.ok && res.status) {
          applyStatus(res.status)
          setNotice(t('lan.passwordSaved'))
        } else if (res && res.error) {
          setNotice(res.error)
        }
      } finally {
        setBusy(false)
      }
    }

    const onClearPassword = async () => {
      if (busy || !status?.hasPassword) return
      setBusy(true)
      setNotice('')
      try {
        const res = await apiPost(LAN_ACCESS_API, { action: 'clear-password' })
        if (res && res.ok && res.status) {
          applyStatus(res.status)
          setNotice(t('lan.passwordCleared'))
        }
      } finally {
        setBusy(false)
      }
    }

    const onSelectIp = async (ip) => {
      if (busy || !ip) return
      const res = await apiPost(LAN_ACCESS_API, { action: 'select-ip', ip })
      if (res && res.ok && res.status) applyStatus(res.status)
    }

    const onCopyUrl = () => {
      const url = status?.url
      if (!url) return
      try {
        navigator?.clipboard?.writeText?.(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      } catch { /* ignore */ }
    }

    const enabled = status?.enabled === true
    const running = status?.running === true
    const qrSrc = status?.qrSvg ? `data:image/svg+xml;utf8,${encodeURIComponent(status.qrSvg)}` : ''
    const fallbackNote = running && status?.boundPort && status.boundPort !== status.preferredPort
      ? t('lan.portFallbackUsed', { preferred: status.preferredPort, bound: status.boundPort })
      : t('lan.portDesc', { range: status?.fallbackRange || '3081–3090' })

    const inputStyle = {
      padding: '5px 9px',
      borderRadius: 7,
      border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.28)))',
      background: 'var(--ds-surface-input, rgba(128,128,128,0.08))',
      color: 'var(--dsw-alias-label-primary, inherit)',
      fontSize: 12,
      outline: 'none',
    }
    const btnStyle = (disabled, primary) => ({
      padding: '5px 10px',
      borderRadius: 8,
      border: primary ? 'none' : '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,0.28)))',
      background: primary
        ? (disabled ? 'rgba(37, 99, 235, 0.38)' : 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))')
        : 'transparent',
      color: primary ? '#fff' : 'var(--dsw-alias-label-primary, inherit)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.55 : 1,
      fontSize: 12,
      fontWeight: primary ? 500 : 400,
    })

    return h(
      SettingCard,
      null,
      h(SettingRow, {
        title: t('lan.title'),
        description: t('lan.desc'),
        control: h(ToggleSwitch, {
          checked: enabled,
          disabled: busy,
          ariaLabel: t('lan.title'),
          onChange: onToggle,
        }),
      }),
      h(
        Collapsible,
        { open: enabled },
        h(
          'div',
          null,
          h(Divider),
          running && qrSrc
            ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  padding: '16px 16px 14px',
                },
              },
              h(
                'div',
                {
                  style: {
                    padding: 12,
                    borderRadius: 14,
                    background: '#ffffff',
                    border: '1px solid rgba(128, 128, 128, 0.2)',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.05)',
                    lineHeight: 0,
                  },
                },
                h('img', {
                  src: qrSrc,
                  alt: status.url,
                  width: 176,
                  height: 176,
                  style: { display: 'block', width: 176, height: 176, imageRendering: 'pixelated' },
                }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: onCopyUrl,
                  title: t('lan.copyTip'),
                  style: {
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: 13.5,
                    fontWeight: 500,
                    padding: '2px 8px',
                    borderRadius: 6,
                  },
                },
                copied ? `${status.url} · ${t('lan.copied')}` : status.url,
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: 12,
                    color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                    textAlign: 'center',
                  },
                },
                t('lan.scanHint'),
              ),
              Array.isArray(status.ips) && status.ips.length > 1
                ? h(SelectDropdown, {
                  value: status.primaryIp || '',
                  size: 'sm',
                  minWidth: 164,
                  maxWidth: 240,
                  options: status.ips.map((item) => ({
                    value: item.address,
                    label: `${item.address} (${item.name})`,
                  })),
                  onChange: (ip) => onSelectIp(ip),
                })
                : null,
            )
            : null,
          status?.error || notice
            ? h(
              'div',
              {
                style: {
                  padding: '0 16px 12px',
                  fontSize: 12,
                  textAlign: 'center',
                  color: status?.error
                    ? 'var(--dsw-alias-state-error-primary, #dc2626)'
                    : 'var(--dsw-alias-state-business-primary, #2563eb)',
                },
              },
              status?.error || notice,
            )
            : null,
          running && qrSrc ? h(Divider) : null,
          h(SettingRow, {
            title: t('lan.portTitle'),
            description: fallbackNote,
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              h('input', {
                type: 'number',
                min: 1024,
                max: 65535,
                value: portDraft,
                onChange: (e) => setPortDraft(e.target.value),
                style: { ...inputStyle, width: 84 },
              }),
              h(
                'button',
                {
                  type: 'button',
                  disabled: busy || !portDirty,
                  onClick: onSavePort,
                  style: btnStyle(busy || !portDirty, true),
                },
                t('lan.applyPort'),
              ),
            ),
          }),
          h(Divider),
          h(SettingRow, {
            title: t('lan.passwordTitle'),
            description: status?.hasPassword
              ? t('lan.passwordEnabled')
              : t('lan.passwordDisabled'),
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' } },
              h(
                'div',
                { style: { position: 'relative', display: 'inline-flex', alignItems: 'center' } },
                h('input', {
                  type: showPassword ? 'text' : 'password',
                  value: pwDraft,
                  placeholder: t('lan.passwordPlaceholder', { min: minPwLen }),
                  onChange: (e) => setPwDraft(e.target.value),
                  style: {
                    ...inputStyle,
                    width: 148,
                    paddingRight: 30,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    letterSpacing: showPassword ? '0.04em' : 'normal',
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': showPassword ? t('lan.hidePassword') : t('lan.showPassword'),
                    title: showPassword ? t('lan.hidePassword') : t('lan.showPassword'),
                    onClick: () => setShowPassword((prev) => !prev),
                    style: {
                      position: 'absolute',
                      right: 4,
                      width: 24,
                      height: 24,
                      display: 'grid',
                      placeItems: 'center',
                      border: 'none',
                      borderRadius: 6,
                      background: 'transparent',
                      color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                      cursor: 'pointer',
                      padding: 0,
                    },
                  },
                  showPassword
                    ? h(
                      'svg',
                      { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
                      h('path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' }),
                      h('path', { d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' }),
                      h('path', { d: 'M14.12 14.12a3 3 0 1 1-4.24-4.24' }),
                      h('line', { x1: 1, y1: 1, x2: 23, y2: 23 }),
                    )
                    : h(
                      'svg',
                      { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
                      h('path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }),
                      h('circle', { cx: 12, cy: 12, r: 3 }),
                    ),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  disabled: !pwCanSave,
                  onClick: onSavePassword,
                  style: btnStyle(!pwCanSave, true),
                },
                t('lan.savePassword'),
              ),
              status?.hasPassword
                ? h(
                  'button',
                  {
                    type: 'button',
                    disabled: busy,
                    onClick: onClearPassword,
                    style: btnStyle(busy, false),
                  },
                  t('lan.clearPassword'),
                )
                : null,
            ),
          }),
        ),
      ),
    )
  }
}
