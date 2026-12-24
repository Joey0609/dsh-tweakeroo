// Markdown parser, inline renderer, styles & SVG icons for About DSH tab.

export const ABOUT_DSH_API = '/plugins/tweakeroo/about-dsh'
const ABOUT_STYLE_ID = 'dsh-tweakeroo-about-dsh-style'

export function ensureAboutStyles() {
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

export function renderInlineMarkdown(R, text) {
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

export function DeepSeekWhaleLogo(R) {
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

/**
 * Fetch recent DSH releases directly from the GitHub API when the Host route fails.
 */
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

export function RefreshIcon(R, spinning) {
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

export function DownloadIcon(R) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 14,
      height: 14,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M8 2.5v7.25m0 0L5.25 7M8 9.75L10.75 7M2.75 11.25v1.25a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-1.25',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

export function ExternalArrowIcon(R) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 14,
      height: 14,
      viewBox: '0 0 16 16',
      fill: 'currentColor',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      fillRule: 'evenodd',
      clipRule: 'evenodd',
      d: 'M8 0.2a8 8 0 0 0-2.53 15.59c0.4 0.07 0.55-0.17 0.55-0.38 0-0.19-0.01-0.82-0.01-1.49-2.01 0.37-2.53-0.49-2.69-0.94-0.09-0.23-0.48-0.94-0.82-1.13-0.28-0.15-0.68-0.52-0.01-0.53 0.63-0.01 1.08 0.58 1.23 0.82 0.72 1.21 1.87 0.87 2.33 0.66 0.07-0.52 0.28-0.87 0.51-1.07-1.78-0.2-3.64-0.89-3.64-3.95 0-0.87 0.31-1.59 0.82-2.15-0.08-0.2-0.36-1.02 0.08-2.12 0 0 0.67-0.21 2.2 0.82a7.42 7.42 0 0 1 4 0c1.53-1.04 2.2-0.82 2.2-0.82 0.44 1.1 0.16 1.92 0.08 2.12 0.51 0.56 0.82 1.27 0.82 2.15 0 3.07-1.87 3.75-3.65 3.95 0.29 0.25 0.54 0.73 0.54 1.48 0 1.07-0.01 1.93-0.01 2.2 0 0.21 0.15 0.46 0.55 0.38A8.01 8.01 0 0 0 8 0.2z',
    }),
  )
}

export function headingDotColor(title) {
  const s = String(title || '').toLowerCase()
  if (s.includes('新增') || s.includes('feature') || s.includes('new')) return '#10b981'
  if (s.includes('修复') || s.includes('fix') || s.includes('bug')) return '#f59e0b'
  if (s.includes('优化') || s.includes('improv') || s.includes('enhanc') || s.includes('体验')) return '#4d6bfe'
  return '#8b5cf6'
}
