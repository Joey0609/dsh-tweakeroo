// Interactive Update Check & version picker modal for About DSH tab.

import { t } from '../../../core/i18n.js'
import { ExternalArrowIcon } from './markdown.js'

export function renderAboutUpdateModal(R, props) {
  const h = R.createElement
  const {
    modalOpen,
    setModalOpen,
    info,
    releases,
    selectedVer,
    setSelectedVer,
    selectedRelease,
    currentVersion,
    pillBadge,
    renderPrereleaseBadge,
    installNotice,
    setInstallNotice,
    installError,
    setInstallError,
    copiedCmd,
    handleCopyCommand,
    installing,
    handleInstallSelected,
  } = props

  const modalNode = modalOpen
    ? h(
      'div',
      {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('about.checkUpdate'),
        onClick: (e) => {
          if (e.target === e.currentTarget) setModalOpen(false)
        },
        style: {
          position: 'fixed',
          inset: 0,
          zIndex: 2147483200,
          backgroundColor: 'rgba(0, 0, 0, 0.36)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        },
      },
      h(
        'div',
        {
          style: {
            width: 'min(440px, 100%)',
            maxHeight: 'min(520px, 84vh)',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 16,
            overflow: 'hidden',
            background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
            backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(22px) saturate(1.4))',
            WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(22px) saturate(1.4))',
            border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
            boxShadow: 'var(--dsw-elevation-prominent, 0 20px 48px rgba(0,0,0,0.22))',
            color: 'var(--dsw-alias-label-primary, inherit)',
            animation: 'dsh-tk-about-modal-in 170ms cubic-bezier(0.22, 1.2, 0.36, 1)',
          },
        },
        // Modal header
        h(
          'div',
          {
            style: {
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '14px 16px 12px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            h('span', { style: { fontSize: 14.5, fontWeight: 600 } }, t('about.modalTitle')),
            info?.hasUpdate
              ? pillBadge(t('about.updateAvailable', { version: info.latestVersion }), 'current')
              : pillBadge(t('about.upToDate'), 'latest'),
          ),
          h(
            'button',
            {
              type: 'button',
              'aria-label': t('about.close'),
              onClick: () => setModalOpen(false),
              style: {
                width: 26,
                height: 26,
                display: 'grid',
                placeItems: 'center',
                border: 'none',
                borderRadius: 7,
                background: 'transparent',
                color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                cursor: 'pointer',
                fontSize: 16,
              },
            },
            '×',
          ),
        ),
        // Version list
        h(
          'div',
          {
            style: {
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              padding: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            },
          },
          releases.length === 0
            ? h(
              'div',
              {
                style: {
                  padding: '24px 12px',
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                },
              },
              info?.error || t('about.noReleases'),
            )
            : releases.map((rel, idx) => {
              const isSelected = rel.version === selectedVer
              const isCurrent = currentVersion !== '—' && rel.version === currentVersion
              return h(
                'button',
                {
                  key: rel.tag || rel.version,
                  type: 'button',
                  className: 'dsh-tk-about-ver-row',
                  onClick: () => {
                    setSelectedVer(rel.version)
                    setInstallNotice('')
                    setInstallError('')
                  },
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    width: '100%',
                    padding: '9px 11px',
                    borderRadius: 10,
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: 'inherit',
                    border: isSelected
                      ? '1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 48%, transparent)'
                      : '1px solid transparent',
                    backgroundColor: isSelected
                      ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 10%, transparent)'
                      : 'transparent',
                  },
                },
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' } },
                  h('span', {
                    style: {
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      flexShrink: 0,
                      boxSizing: 'border-box',
                      border: isSelected
                        ? '4px solid var(--dsw-alias-state-business-primary, #2563eb)'
                        : '1.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.45))',
                    },
                  }),
                  h(
                    'span',
                    {
                      style: {
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                        fontSize: 13,
                        fontWeight: 600,
                      },
                    },
                    rel.version,
                  ),
                  idx === 0 ? pillBadge(t('about.badgeLatest'), 'latest') : null,
                  isCurrent ? pillBadge(t('about.badgeCurrent'), 'current') : null,
                  renderPrereleaseBadge(rel),
                ),
                h(
                  'span',
                  {
                    style: {
                      fontSize: 11.5,
                      color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                      flexShrink: 0,
                    },
                  },
                  rel.date,
                ),
              )
            }),
        ),
        // Desktop-managed guidance or install status notice
        info?.desktopManaged && !installNotice && !installError
          ? h(
            'div',
            {
              style: {
                flexShrink: 0,
                padding: '8px 14px',
                fontSize: 11.5,
                lineHeight: 1.5,
                color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.05))',
                borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.12))',
              },
            },
            t('about.desktopManagedHint'),
          )
          : null,
        installNotice || installError
          ? h(
            'div',
            {
              style: {
                flexShrink: 0,
                padding: '8px 14px',
                fontSize: 12,
                color: installError ? 'var(--dsw-alias-state-error-primary, #dc2626)' : '#059669',
                borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.12))',
              },
            },
            installError || installNotice,
          )
          : null,
        // Modal footer actions
        h(
          'div',
          {
            style: {
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '10px 14px',
              borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
              flexWrap: 'wrap',
            },
          },
          selectedRelease
            ? h(
              'a',
              {
                href: selectedRelease.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'dsh-tk-about-link',
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                },
              },
              t('about.viewOnGithub'),
              ExternalArrowIcon(R),
            )
            : h('span'),
          h(
            'div',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
            selectedVer
              ? h(
                'button',
                {
                  type: 'button',
                  onClick: () => handleCopyCommand(selectedVer),
                  style: {
                    padding: '6px 11px',
                    borderRadius: 8,
                    border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.24))',
                    background: 'transparent',
                    color: 'inherit',
                    fontSize: 12,
                    cursor: 'pointer',
                  },
                },
                copiedCmd ? t('about.copiedCmd') : t('about.copyCmd'),
              )
              : null,
            !info?.isDesktop && selectedVer
              ? h(
                'button',
                {
                  type: 'button',
                  disabled: installing,
                  onClick: handleInstallSelected,
                  style: {
                    padding: '6px 13px',
                    borderRadius: 8,
                    border: 'none',
                    background: 'linear-gradient(135deg, #4D6BFE, #2563EB)',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: installing ? 'wait' : 'pointer',
                    opacity: installing ? 0.65 : 1,
                  },
                },
                installing ? t('about.installing') : t('about.installSelected'),
              )
              : null,
          ),
        ),
      ),
    )
    : null

  return modalNode
}
