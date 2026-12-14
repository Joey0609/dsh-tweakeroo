// Tab 4: About DSH — refined brand header, version/platform/repo info,
// interactive Update Check & version picker modal, and clean Markdown release notes.

import { t, useLocaleRevision } from '../i18n.js'
import { apiGet, apiPost } from '../services.js'

export const ABOUT_DSH_API = '/plugins/tweakeroo/about-dsh'
const ABOUT_STYLE_ID = 'dsh-tweakeroo-about-dsh-style'

function ensureAboutStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(ABOUT_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = ABOUT_STYLE_ID
  style.textContent = [
    '@keyframes dsh-tk-about-spin { to { transform: rotate(360deg); } }',
    '@keyframes dsh-tk-about-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }',
    '@keyframes dsh-tk-about-modal-in { from { opacity: 0; transform: translateY(8px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }',
    '.dsh-tk-about-spin { animation: dsh-tk-about-spin 0.8s linear infinite; }',
    '.dsh-tk-about-shimmer {',
    '  border-radius: 6px;',
    '  background: linear-gradient(90deg, rgba(128,128,128,0.08) 25%, rgba(128,128,128,0.16) 50%, rgba(128,128,128,0.08) 75%);',
    '  background-size: 200% 100%;',
    '  animation: dsh-tk-about-shimmer 1.3s ease-in-out infinite;',
    '}',
    '.dsh-tk-about-release-head { transition: background-color 130ms ease; }',
    '.dsh-tk-about-release-head:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.06)) !important; }',
    '.dsh-tk-about-ver-row { transition: background-color 120ms ease, border-color 120ms ease; }',
    '.dsh-tk-about-ver-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08)) !important; }',
    '.dsh-tk-about-link { transition: opacity 120ms ease; text-decoration: none; }',
    '.dsh-tk-about-link:hover { opacity: 0.78; text-decoration: underline; }',
  ].join('\n')
  document.head.appendChild(style)
}

export function extractLocalizedReleaseBody(rawBody, isEn = false) {
  if (typeof rawBody !== 'string' || !rawBody.trim()) return ''
  let text = rawBody.replace(/\r\n/g, '\n').trim()
  // Strip bilingual anchor navigation header like "[中文](#cn-...) | [English](#en-...)"
  text = text.replace(/^\s*\[[^\]]*中文[^\]]*\]\(#[^)]+\)\s*\|\s*\[[^\]]*English[^\]]*\]\(#[^)]+\)\s*\n+/i, '')

  const enAnchorMatch = text.match(/\n(?:---\s*\n+)?<h[23]\s+id=["']en-[^"']*["'][^>]*>/i)
  if (enAnchorMatch && typeof enAnchorMatch.index === 'number') {
    const splitIdx = enAnchorMatch.index
    if (isEn) {
      text = text.slice(splitIdx).replace(/^\s*---\s*\n+/, '').trim()
    } else {
      text = text.slice(0, splitIdx).replace(/\n+---\s*$/, '').trim()
    }
  }
  return text
}

export function parseReleaseMarkdown(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return []
  const lines = rawText.replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let currentList = null

  const flushList = () => {
    if (currentList && currentList.items.length > 0) {
      blocks.push(currentList)
    }
    currentList = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line === '---' || line === '***') {
      flushList()
      continue
    }
    // HTML headings like <h3 id="cn-v0.3.0-rc.1">新增功能</h3>
    const htmlHeading = line.match(/^<h([2-4])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>$/i)
    if (htmlHeading) {
      flushList()
      const title = htmlHeading[2].replace(/<[^>]+>/g, '').trim()
      if (title) blocks.push({ type: 'heading', text: title })
      continue
    }
    // Markdown headings
    const mdHeading = line.match(/^#{2,4}\s+(.+)$/)
    if (mdHeading) {
      flushList()
      blocks.push({ type: 'heading', text: mdHeading[1].trim() })
      continue
    }
    // Bullet list items
    const bullet = line.match(/^[-*•]\s+(.+)$/)
    if (bullet) {
      if (!currentList) currentList = { type: 'list', items: [] }
      currentList.items.push(bullet[1].trim())
      continue
    }
    // Plain paragraph (skip raw HTML tags or GitHub full changelog footer if noisy)
    flushList()
    const cleaned = line.replace(/<[^>]+>/g, '').trim()
    if (cleaned) blocks.push({ type: 'paragraph', text: cleaned })
  }
  flushList()
  return blocks
}

function renderInlineMarkdown(R, text) {
  const h = R.createElement
  if (!text) return null
  // Separate trailing GitHub @author attributions like " @user1, @user2" for subtle styling.
  let mainText = text
  let authors = ''
  const authorMatch = text.match(/\s+((?:@[A-Za-z0-9_-]+(?:,\s*)?)+)$/)
  if (authorMatch && authorMatch[1]) {
    mainText = text.slice(0, authorMatch.index).trimEnd()
    authors = authorMatch[1].trim()
  }

  const tokens = []
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g
  let lastIdx = 0
  let match
  let keyIdx = 0

  while ((match = tokenRe.exec(mainText)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(mainText.slice(lastIdx, match.index))
    }
    const raw = match[0]
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        h(
          'code',
          {
            key: `c-${keyIdx++}`,
            style: {
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: '0.9em',
              padding: '1px 5px',
              margin: '0 1px',
              borderRadius: 5,
              backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))',
              border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
              color: 'var(--dsw-alias-label-primary, inherit)',
            },
          },
          raw.slice(1, -1),
        ),
      )
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        h('strong', { key: `b-${keyIdx++}`, style: { fontWeight: 600 } }, raw.slice(2, -2)),
      )
    } else if (raw.startsWith('[')) {
      const lm = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
      if (lm) {
        tokens.push(
          h(
            'a',
            {
              key: `a-${keyIdx++}`,
              href: lm[2],
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'dsh-tk-about-link',
              style: { color: 'var(--dsw-alias-state-business-primary, #2563eb)' },
            },
            lm[1],
          ),
        )
      } else {
        tokens.push(raw)
      }
    }
    lastIdx = tokenRe.lastIndex
  }
  if (lastIdx < mainText.length) {
    tokens.push(mainText.slice(lastIdx))
  }
  if (authors) {
    tokens.push(
      h(
        'span',
        {
          key: 'authors',
          style: {
            marginLeft: 6,
            fontSize: 11,
            color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.75))',
          },
        },
        authors,
      ),
    )
  }
  return tokens
}

// Official DeepSeek whale emblem path (same path as DSH favicon / YannZhou/dsh-about MIT).
const DEEPSEEK_LOGO_PATH =
  'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z'

function DeepSeekWhaleLogo(R) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 28,
      height: 28,
      viewBox: '0 0 50 50',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block' },
    },
    h('path', { d: DEEPSEEK_LOGO_PATH, fill: 'currentColor' }),
  )
}

async function fetchReleasesDirectFallback() {
  if (typeof fetch !== 'function') return []
  try {
    const res = await fetch('https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=10', {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res || !res.ok) return []
    const arr = await res.json()
    if (!Array.isArray(arr)) return []
    return arr
      .filter((r) => r && r.draft !== true && typeof r.tag_name === 'string')
      .slice(0, 10)
      .map((r) => {
        const rawVer = (r.name || r.tag_name || '').trim().replace(/^dsh-/i, '')
        const version = /^\d+\.\d+\.\d+/.test(rawVer) ? `v${rawVer}` : rawVer
        const kind = /-alpha/i.test(version) ? 'alpha' : (/-beta/i.test(version) ? 'beta' : (/-/.test(version) ? 'rc' : 'stable'))
        return {
          tag: r.tag_name,
          version,
          prerelease: r.prerelease === true || kind !== 'stable',
          prereleaseKind: kind,
          date: typeof r.published_at === 'string' ? r.published_at.slice(0, 10) : '',
          url: r.html_url || `https://github.com/deepseek-ai/deepseek-harness/releases/tag/${encodeURIComponent(r.tag_name)}`,
          body: typeof r.body === 'string' ? r.body : '',
        }
      })
  } catch {
    return []
  }
}

function RefreshIcon(R, spinning) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 13,
      height: 13,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      className: spinning ? 'dsh-tk-about-spin' : undefined,
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M13.5 8a5.5 5.5 0 1 1-1.45-3.72M13.5 2.5v2.75H10.75',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

function ExternalArrowIcon(R) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 12,
      height: 12,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M6 3.5h6.5V10M12.25 3.75L4 12',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

function headingDotColor(title) {
  const s = String(title || '').toLowerCase()
  if (s.includes('新增') || s.includes('feature') || s.includes('new')) return '#10b981'
  if (s.includes('修复') || s.includes('fix') || s.includes('bug')) return '#f59e0b'
  if (s.includes('优化') || s.includes('improv') || s.includes('enhanc') || s.includes('体验')) return '#4d6bfe'
  return '#8b5cf6'
}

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
      if (!clean) return
      const cmd = `npm i -g @deepseek-ai/dsh@${clean}`
      try {
        navigator?.clipboard?.writeText?.(cmd)
        setCopiedCmd(true)
        setTimeout(() => setCopiedCmd(false), 1600)
      } catch { /* ignore */ }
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
