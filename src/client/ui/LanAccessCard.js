// Standalone expandable LAN Access card inside General tab (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../i18n.js'
import { apiGet, apiPost } from '../services.js'

const LAN_ACCESS_API = '/plugins/tweakeroo/lan-access'

export function createLanAccessCard(R, ui) {
  const h = R.createElement
  const { SettingCard, SettingRow, ToggleSwitch, Divider, Collapsible } = ui

  return function LanAccessCard() {
    useLocaleRevision(R)
    const [status, setStatus] = R.useState(null)
    const [busy, setBusy] = R.useState(false)
    const [portDraft, setPortDraft] = R.useState('3081')
    const [pwDraft, setPwDraft] = R.useState('')
    const [notice, setNotice] = R.useState('')
    const [copied, setCopied] = R.useState(false)

    const applyStatus = (next) => {
      if (!next || typeof next !== 'object') return
      setStatus(next)
      if (typeof next.preferredPort === 'number') {
        setPortDraft(String(next.preferredPort))
      }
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

    const onSavePassword = async () => {
      const trimmed = pwDraft.trim()
      if (busy || trimmed === '') return
      setBusy(true)
      setNotice('')
      try {
        const res = await apiPost(LAN_ACCESS_API, { action: 'set-password', password: trimmed })
        if (res && res.ok && res.status) {
          applyStatus(res.status)
          setPwDraft('')
          setNotice(t('lan.passwordSaved'))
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
          setPwDraft('')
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
      border: '1px solid var(--ds-border-subtle, rgba(128,128,128,0.28))',
      background: 'var(--ds-surface-input, transparent)',
      color: 'inherit',
      fontSize: 12,
      outline: 'none',
    }
    const btnStyle = (disabled, primary) => ({
      padding: '5px 10px',
      borderRadius: 7,
      border: primary ? 'none' : '1px solid var(--ds-border-subtle, rgba(128,128,128,0.28))',
      background: primary
        ? (disabled ? 'rgba(37, 99, 235, 0.38)' : 'var(--ds-accent-primary, #2563eb)')
        : 'transparent',
      color: primary ? '#fff' : 'inherit',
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
          { style: { display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 12 } },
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
                  padding: '6px 0 4px',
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
                ? h(
                  'select',
                  {
                    value: status.primaryIp || '',
                    onChange: (e) => onSelectIp(e.target.value),
                    style: { ...inputStyle, fontSize: 11.5, padding: '3px 8px' },
                  },
                  status.ips.map((item) =>
                    h('option', { key: item.address, value: item.address }, `${item.address} (${item.name})`),
                  ),
                )
                : null,
            )
            : null,
          status?.error || notice
            ? h(
              'div',
              {
                style: {
                  fontSize: 12,
                  color: status?.error ? '#dc2626' : 'var(--ds-accent-primary, #2563eb)',
                },
              },
              status?.error || notice,
            )
            : null,
          h(Divider),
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
            description: status?.hasPassword ? t('lan.passwordEnabled') : t('lan.passwordDisabled'),
            control: h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              h('input', {
                type: 'password',
                value: pwDraft,
                placeholder: t('lan.passwordPlaceholder'),
                onChange: (e) => setPwDraft(e.target.value),
                style: { ...inputStyle, width: 136 },
              }),
              h(
                'button',
                {
                  type: 'button',
                  disabled: busy || pwDraft.trim() === '',
                  onClick: onSavePassword,
                  style: btnStyle(busy || pwDraft.trim() === '', true),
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
