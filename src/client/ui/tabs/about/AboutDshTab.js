// Tab 4: About DSH — refined brand header, version/platform/repo info,
// interactive Update Check & version picker modal, and clean Markdown release notes.

import { t, useLocaleRevision } from '../../../core/i18n.js'
import { apiGet, apiPost } from '../../../core/services.js'
import {
  ABOUT_DSH_API,
  ensureAboutStyles,
  extractLocalizedReleaseBody,
  parseReleaseMarkdown,
  renderInlineMarkdown,
  DeepSeekWhaleLogo,
  RefreshIcon,
  ExternalArrowIcon,
  headingDotColor,
} from './markdown.js'
import { renderAboutUpdateModal } from './UpdateModal.js'

export function createAboutDshTab(R, ui) {
  const h = R.createElement
  const { SettingCard, Divider, Collapsible } = ui
  const createPortal = typeof ReactDOM !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
    ? ReactDOM.createPortal
    : null

  return function AboutDshTab() {
    useLocaleRevision(R)
    const isEn = t('tab.general') === 'General'

    const [info, setInfo] = R.useState(null)
    const [hostUnavailable, setHostUnavailable] = R.useState(false)
    const [loading, setLoading] = R.useState(true)
    const [refreshing, setRefreshing] = R.useState(false)
    const [checking, setChecking] = R.useState(false)
    const [checkedOnce, setCheckedOnce] = R.useState(false)
    const [expandedMap, setExpandedMap] = R.useState({ 0: true })
    const [modalOpen, setModalOpen] = R.useState(false)
    const [selectedVer, setSelectedVer] = R.useState('')
    const [copiedCmd, setCopiedCmd] = R.useState(false)
    const [installing, setInstalling] = R.useState(false)
    const [installNotice, setInstallNotice] = R.useState('')
    const [installError, setInstallError] = R.useState('')

    R.useEffect(() => {
      ensureAboutStyles()
    }, [])

    const loadInfo = R.useCallback(async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true)
      else setLoading(true)
      try {
        const res = await apiGet(`${ABOUT_DSH_API}${forceRefresh ? '?refresh=1' : ''}`)
        if (res && res.ok) {
          setHostUnavailable(false)
          setInfo(res)
          if (Array.isArray(res.releases) && res.releases.length > 0 && !selectedVer) {
            setSelectedVer(res.releases[0].version)
          }
        } else {
          // Host process hasn't restarted to load /plugins/tweakeroo/about-dsh yet:
          // gracefully fall back to browser GitHub Releases fetch so changelog still renders.
          setHostUnavailable(true)
          const directReleases = await fetchReleasesDirectFallback()
          setInfo((prev) => ({
            version: prev?.version || 'unknown',
            platformLabel: prev?.platformLabel || (typeof navigator !== 'undefined' ? (navigator.platform || '—') : '—'),
            repoUrl: 'https://github.com/deepseek-ai/deepseek-harness',
            desktopManaged: true,
            isDesktop: true,
            latestVersion: directReleases[0]?.version || '',
            hasUpdate: false,
            releases: directReleases,
            error: '',
          }))
          if (directReleases.length > 0 && !selectedVer) {
            setSelectedVer(directReleases[0].version)
          }
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    }, [selectedVer])

    R.useEffect(() => {
      void loadInfo(false)
    }, [])

    R.useEffect(() => {
      if (!modalOpen || typeof document === 'undefined') return
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          setModalOpen(false)
        }
      }
      document.addEventListener('keydown', onKey, true)
      return () => document.removeEventListener('keydown', onKey, true)
    }, [modalOpen])

    const handleCheckUpdates = async () => {
      if (checking) return
      setChecking(true)
      setInstallNotice('')
      setInstallError('')
      try {
        const res = await apiPost(ABOUT_DSH_API, { action: 'check' })
        if (res && res.ok) {
          setHostUnavailable(false)
          setInfo(res)
          setCheckedOnce(true)
          if (Array.isArray(res.releases) && res.releases.length > 0) {
            setSelectedVer(res.releases[0].version)
          }
          setModalOpen(true)
        } else {
          setHostUnavailable(true)
          const directReleases = await fetchReleasesDirectFallback()
          setInfo((prev) => ({
            ...(prev || {}),
            version: prev?.version || 'unknown',
            platformLabel: prev?.platformLabel || (typeof navigator !== 'undefined' ? (navigator.platform || '—') : '—'),
            repoUrl: 'https://github.com/deepseek-ai/deepseek-harness',
            desktopManaged: true,
            isDesktop: true,
            latestVersion: directReleases[0]?.version || '',
            releases: directReleases,
          }))
          if (directReleases.length > 0) setSelectedVer(directReleases[0].version)
          setModalOpen(true)
        }
      } finally {
        setChecking(false)
      }
    }

    const handleCopyCommand = (version) => {
      const clean = String(version || '').replace(/^v/i, '')
      if (!clean || !navigator?.clipboard?.writeText) return
      const cmd = `npm i -g @deepseek-ai/dsh@${clean}`
      navigator.clipboard.writeText(cmd).then(() => {
        setCopiedCmd(true)
        setTimeout(() => setCopiedCmd(false), 1600)
      }, () => {})
    }

    const handleInstallSelected = async () => {
      if (!selectedVer || installing) return
      setInstalling(true)
      setInstallNotice('')
      setInstallError('')
      try {
        const res = await apiPost(ABOUT_DSH_API, { action: 'install', version: selectedVer })
        if (!res || !res.ok) {
          setInstallError(res?.error || t('about.installFailed'))
        } else if (res.installed) {
          setInstallNotice(t('about.installDone', { version: res.version || selectedVer }))
        } else {
          setInstallNotice(t('about.installDesktopHint'))
        }
      } catch (err) {
        setInstallError(err instanceof Error ? err.message : t('about.installFailed'))
      } finally {
        setInstalling(false)
      }
    }

    const toggleRelease = (idx) => {
      setExpandedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
    }

    const releases = Array.isArray(info?.releases) ? info.releases : []
    const currentVersion = info?.version && info.version !== 'unknown' ? info.version : '—'
    const platformLabel = info?.platformLabel || '—'
    const repoUrl = info?.repoUrl || 'https://github.com/deepseek-ai/deepseek-harness'
    const selectedRelease = releases.find((r) => r.version === selectedVer) || releases[0] || null

    const pillBadge = (text, tone = 'neutral') => {
      const stylesByTone = {
        latest: {
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
          color: '#059669',
        },
        current: {
          backgroundColor: 'rgba(77, 107, 254, 0.14)',
          color: 'var(--dsw-alias-state-business-primary, #2563eb)',
        },
        prerelease: {
          backgroundColor: 'rgba(14, 165, 233, 0.13)',
          color: '#0284c7',
        },
        alpha: {
          backgroundColor: 'rgba(207, 34, 46, 0.12)',
          color: '#dc2626',
        },
        beta: {
          backgroundColor: 'rgba(217, 119, 6, 0.14)',
          color: '#b45309',
        },
        neutral: {
          backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))',
          color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
        },
      }
      const palette = stylesByTone[tone] || stylesByTone.neutral
      return h(
        'span',
        {
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            height: 20,
            padding: '0 7px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 500,
            lineHeight: 1,
            whiteSpace: 'nowrap',
            ...palette,
          },
        },
        text,
      )
    }

    const renderPrereleaseBadge = (rel) => {
      if (!rel || !rel.prerelease) return null
      const kind = rel.prereleaseKind || (/-alpha/i.test(rel.version) ? 'alpha' : (/-beta/i.test(rel.version) ? 'beta' : 'rc'))
      if (kind === 'alpha') return pillBadge(t('about.badgeAlpha'), 'alpha')
      if (kind === 'beta') return pillBadge(t('about.badgeBeta'), 'beta')
      return pillBadge(t('about.badgePrerelease'), 'prerelease')
    }

    const metaRow = (label, valueNode) => h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '11px 16px',
          fontSize: 13,
        },
      },
      h('span', { style: { color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))' } }, label),
      valueNode,
    )

    const modalNode = renderAboutUpdateModal(R, {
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
    })

    const portalModal = modalNode
      ? (createPortal && typeof document !== 'undefined' && document.body
        ? createPortal(modalNode, document.body)
        : modalNode)
      : null

    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 14 } },

      // Card 1: Brand Hero + Version/Platform/Homepage + Check Update action
      h(
        SettingCard,
        null,
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              padding: '16px 16px 14px',
              background: 'linear-gradient(135deg, rgba(77, 107, 254, 0.08) 0%, rgba(77, 107, 254, 0.01) 58%, transparent 100%)',
              flexWrap: 'wrap',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 } },
            h(
              'div',
              {
                style: {
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  flexShrink: 0,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'linear-gradient(135deg, #4D6BFE 0%, #2563EB 100%)',
                  color: '#ffffff',
                  boxShadow: '0 6px 16px rgba(77, 107, 254, 0.28)',
                },
              },
              DeepSeekWhaleLogo(R),
            ),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
              h(
                'div',
                { style: { fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: '22px' } },
                'DeepSeek Harness',
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: 12.5,
                    lineHeight: '17px',
                    color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.88))',
                  },
                },
                t('about.subtitle'),
              ),
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              disabled: checking,
              onClick: handleCheckUpdates,
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 32,
                padding: '0 14px',
                borderRadius: 9,
                border: 'none',
                background: 'linear-gradient(135deg, #4D6BFE 0%, #2563EB 100%)',
                color: '#ffffff',
                fontSize: 12.5,
                fontWeight: 500,
                cursor: checking ? 'wait' : 'pointer',
                opacity: checking ? 0.72 : 1,
                boxShadow: '0 2px 8px rgba(77, 107, 254, 0.26)',
                flexShrink: 0,
              },
            },
            checking ? RefreshIcon(R, true) : null,
            checking ? t('about.checking') : t('about.checkUpdate'),
          ),
        ),
        h(Divider),
        metaRow(
          t('about.currentVersion'),
          h(
            'div',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
            info?.hasUpdate
              ? pillBadge(t('about.updateAvailable', { version: info.latestVersion }), 'current')
              : (checkedOnce ? pillBadge(t('about.upToDate'), 'latest') : null),
            h(
              'span',
              {
                style: {
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: '2px 9px',
                  borderRadius: 6,
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                },
              },
              currentVersion,
            ),
          ),
        ),
        h(Divider),
        metaRow(
          t('about.platform'),
          h(
            'span',
            {
              style: {
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: 12.5,
                fontWeight: 500,
                padding: '2px 9px',
                borderRadius: 6,
                backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))',
                color: 'var(--dsw-alias-label-primary, inherit)',
              },
            },
            platformLabel,
          ),
        ),
        h(Divider),
        metaRow(
          t('about.homepage'),
          h(
            'a',
            {
              href: repoUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'dsh-tk-about-link',
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--dsw-alias-state-business-primary, #2563eb)',
              },
            },
            'GitHub · deepseek-harness',
            ExternalArrowIcon(R),
          ),
        ),
      ),

      hostUnavailable
        ? h(
          'div',
          {
            style: {
              padding: '9px 12px',
              borderRadius: 10,
              fontSize: 12,
              backgroundColor: 'rgba(77, 107, 254, 0.08)',
              border: '1px solid rgba(77, 107, 254, 0.22)',
              color: 'var(--dsw-alias-label-primary, inherit)',
            },
          },
          t('about.restartRequiredHint'),
        )
        : null,

      // Section 2: Release Notes (clean header without redundant parenthetical hint)
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '2px 2px 0',
          },
        },
        h(
          'div',
          { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
          h('span', { style: { fontSize: 14, fontWeight: 600 } }, t('about.changelogTitle')),
          releases.length > 0 ? pillBadge(String(releases.length), 'neutral') : null,
        ),
        h(
          'button',
          {
            type: 'button',
            disabled: refreshing || loading,
            onClick: () => void loadInfo(true),
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              height: 28,
              padding: '0 10px',
              borderRadius: 8,
              border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
              background: 'var(--dsw-alias-button-elevated-fill, transparent)',
              color: 'var(--dsw-alias-label-primary, inherit)',
              fontSize: 12,
              fontWeight: 500,
              cursor: refreshing || loading ? 'wait' : 'pointer',
              opacity: refreshing || loading ? 0.65 : 1,
            },
          },
          RefreshIcon(R, refreshing || loading),
          t('about.refresh'),
        ),
      ),

      info?.error
        ? h(
          'div',
          {
            style: {
              padding: '9px 12px',
              borderRadius: 10,
              fontSize: 12,
              backgroundColor: 'rgba(220, 38, 38, 0.08)',
              border: '1px solid rgba(220, 38, 38, 0.22)',
              color: 'var(--dsw-alias-state-error-primary, #dc2626)',
            },
          },
          t('about.fetchError', { error: info.error }),
        )
        : null,

      // Releases card list
      loading && releases.length === 0
        ? h(
          SettingCard,
          null,
          h(
            'div',
            { style: { padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } },
            h('div', { className: 'dsh-tk-about-shimmer', style: { height: 18, width: '38%' } }),
            h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '92%' } }),
            h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '84%' } }),
            h('div', { className: 'dsh-tk-about-shimmer', style: { height: 13, width: '70%' } }),
          ),
        )
        : (releases.length === 0
          ? h(
            SettingCard,
            null,
            h(
              'div',
              {
                style: {
                  padding: '22px 16px',
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                },
              },
              t('about.noReleases'),
            ),
          )
          : h(
            SettingCard,
            null,
            releases.map((rel, idx) => {
              const isExpanded = Boolean(expandedMap[idx])
              const isCurrent = currentVersion !== '—' && rel.version === currentVersion
              const localizedBody = isExpanded ? extractLocalizedReleaseBody(rel.body, isEn) : ''
              const blocks = isExpanded ? parseReleaseMarkdown(localizedBody) : []
              return h(
                R.Fragment || 'div',
                { key: rel.tag || rel.version || idx },
                idx > 0 ? h(Divider) : null,
                h(
                  'div',
                  {
                    role: 'button',
                    tabIndex: 0,
                    className: 'dsh-tk-about-release-head',
                    'aria-expanded': isExpanded,
                    onClick: () => toggleRelease(idx),
                    onKeyDown: (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggleRelease(idx)
                      }
                    },
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '12px 16px',
                      cursor: 'pointer',
                      userSelect: 'none',
                    },
                  },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', minWidth: 0 } },
                    h(
                      'span',
                      {
                        style: {
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          fontSize: 13.5,
                          fontWeight: 700,
                        },
                      },
                      rel.version,
                    ),
                    idx === 0 ? pillBadge(t('about.badgeLatest'), 'latest') : null,
                    isCurrent ? pillBadge(t('about.badgeCurrent'), 'current') : null,
                    renderPrereleaseBadge(rel),
                    rel.date
                      ? h(
                        'span',
                        {
                          style: {
                            fontSize: 12,
                            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                          },
                        },
                        rel.date,
                      )
                      : null,
                  ),
                  h(
                    'div',
                    { style: { display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 } },
                    rel.url
                      ? h(
                        'a',
                        {
                          href: rel.url,
                          target: '_blank',
                          rel: 'noopener noreferrer',
                          title: t('about.viewOnGithub'),
                          onClick: (e) => e.stopPropagation(),
                          style: {
                            width: 24,
                            height: 24,
                            display: 'grid',
                            placeItems: 'center',
                            borderRadius: 6,
                            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.8))',
                          },
                        },
                        ExternalArrowIcon(R),
                      )
                      : null,
                    h(
                      'svg',
                      {
                        width: 14,
                        height: 14,
                        viewBox: '0 0 16 16',
                        fill: 'none',
                        'aria-hidden': 'true',
                        style: {
                          color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                        },
                      },
                      h('path', {
                        d: 'M4 6l4 4 4-4',
                        stroke: 'currentColor',
                        strokeWidth: 1.6,
                        strokeLinecap: 'round',
                        strokeLinejoin: 'round',
                      }),
                    ),
                  ),
                ),
                h(
                  Collapsible,
                  { open: isExpanded },
                  h(
                    'div',
                    {
                      style: {
                        padding: '0 16px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        fontSize: 12.5,
                        lineHeight: 1.62,
                        color: 'var(--dsw-alias-label-primary, inherit)',
                      },
                    },
                    blocks.length === 0
                      ? h(
                        'div',
                        { style: { color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))', fontSize: 12 } },
                        t('about.emptyNotes'),
                      )
                      : blocks.map((block, bIdx) => {
                        if (block.type === 'heading') {
                          return h(
                            'div',
                            {
                              key: `h-${bIdx}`,
                              style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                marginTop: bIdx === 0 ? 2 : 6,
                                fontSize: 12.5,
                                fontWeight: 600,
                              },
                            },
                            h('span', {
                              style: {
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                flexShrink: 0,
                                backgroundColor: headingDotColor(block.text),
                              },
                            }),
                            block.text,
                          )
                        }
                        if (block.type === 'list') {
                          return h(
                            'ul',
                            {
                              key: `ul-${bIdx}`,
                              style: {
                                margin: 0,
                                paddingLeft: 18,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 5,
                              },
                            },
                            block.items.map((itemText, iIdx) =>
                              h(
                                'li',
                                {
                                  key: `li-${iIdx}`,
                                  style: {
                                    color: 'var(--dsw-alias-label-primary, inherit)',
                                    wordBreak: 'break-word',
                                  },
                                },
                                renderInlineMarkdown(R, itemText),
                              ),
                            ),
                          )
                        }
                        return h(
                          'p',
                          {
                            key: `p-${bIdx}`,
                            style: {
                              margin: 0,
                              color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.92))',
                              wordBreak: 'break-word',
                            },
                          },
                          renderInlineMarkdown(R, block.text),
                        )
                      }),
                  ),
                ),
              )
            }),
          )),

      portalModal,
    )
  }
}
