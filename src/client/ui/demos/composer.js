import { resolveAttachmentBadge } from '../../features/composer/attachment-cards.js'
import { formatFieldPlaceholder, PASTE_REMOVE_PATH } from '../../features/composer/paste-dock.js'
import { LOCALE_EN } from '../../locales/en.js'
import { LOCALE_ZH } from '../../locales/zh.js'
import { demoPointer, setDemoText } from './shared.js'

function composerDemoPart(parent, css, text = '') {
  const node = parent.ownerDocument.createElement('div')
  node.style.cssText = `box-sizing:border-box;${css}`
  node.textContent = text
  parent.appendChild(node)
  return node
}

function composerDemoEase(p, start, end) {
  const t = Math.max(0, Math.min(1, (p - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

export function composerDemoGlyph(parent, size, view, stroke, d) {
  const svg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', `0 0 ${view} ${view}`)
  svg.style.cssText = `display:block;width:${size}px;height:${size}px;fill:none;stroke:currentColor;stroke-width:${stroke};stroke-linecap:round;stroke-linejoin:round`
  const path = parent.ownerDocument.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', d)
  if (stroke === 0) path.setAttribute('fill', 'currentColor')
  svg.appendChild(path)
  parent.appendChild(svg)
}

// DSH 0.3.0-rc.2 ui-primitives/FileTypeIcon.tsx (MIT). Inline geometry keeps
// the offline capture independent of the host's React and icon registries.
function composerDemoFileIcon(tile, sheet, tint) {
  const svg = tile.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 28 28')
  svg.style.color = `var(--dsh-file-type-icon-color,var(--dsw-static-${sheet ? 'green' : 'amber'}-500,${tint}))`
  const path = (d, fill) => {
    const shape = tile.ownerDocument.createElementNS(svg.namespaceURI, 'path')
    shape.setAttribute('d', d)
    shape.setAttribute('fill', fill)
    svg.appendChild(shape)
    return shape
  }
  const white = 'var(--dsw-static-neutral-00,#fff)'
  path('M8.48924 28H19.5108C21.6479 28 22.7165 28 23.5594 27.6509C24.6833 27.1853 25.5762 26.2924 26.0417 25.1685C26.3909 24.3256 26.3909 23.257 26.3909 21.1199V8.79443C26.3909 8.32877 26.3909 8.09593 26.3471 7.87507C26.2887 7.58058 26.173 7.30042 26.0067 7.05048C25.882 6.86303 25.7177 6.69799 25.3893 6.36792L20.0611 1.01354C19.7304 0.681235 19.5651 0.515081 19.3769 0.38885C19.126 0.220541 18.8443 0.103463 18.5481 0.0443412C18.3259 0 18.0915 0 17.6226 0H8.48924C6.35209 0 5.28351 0 4.4406 0.349145C3.31672 0.814671 2.4238 1.70759 1.95828 2.83147C1.60913 3.67438 1.60913 4.74296 1.60913 6.88011V21.1199C1.60913 23.257 1.60913 24.3256 1.95828 25.1685C2.4238 26.2924 3.31672 27.1853 4.4406 27.6509C5.28351 28 6.35209 28 8.48924 28Z', 'currentColor')
  path('M26.3909 7.37445L19.0525 0V3.77445C19.0525 4.89271 19.0525 5.45184 19.2352 5.89289C19.4788 6.48096 19.946 6.94818 20.5341 7.19176C20.9751 7.37445 21.5342 7.37445 22.6525 7.37445H26.3909Z', white).setAttribute('fill-opacity', '.7')
  if (sheet) {
    const grid = path('M14 11.5H11.4C10.5599 11.5 10.1399 11.5 9.81901 11.6635C9.53677 11.8073 9.3073 12.0368 9.16349 12.319C9 12.6399 9 13.0599 9 13.9V16.5M14 11.5H16.6C17.4401 11.5 17.8601 11.5 18.181 11.6635C18.4632 11.8073 18.6927 12.0368 18.8365 12.319C19 12.6399 19 13.0599 19 13.9V16.5M14 11.5V21.5M14 21.5H16.6C17.4401 21.5 17.8601 21.5 18.181 21.3365C18.4632 21.1927 18.6927 20.9632 18.8365 20.681C19 20.3601 19 19.9401 19 19.1V16.5M14 21.5H11.4C10.5599 21.5 10.1399 21.5 9.81901 21.3365C9.53677 21.1927 9.3073 20.9632 9.16349 20.681C9 20.3601 9 19.9401 9 19.1V16.5M19 16.5H9', 'none')
    grid.setAttribute('stroke', white)
    grid.setAttribute('stroke-width', '1.2')
  } else {
    const mark = path('M11.0132 20.5V13.5H14.2132C14.8532 13.5 15.4032 13.6033 15.8632 13.81C16.3299 14.0167 16.6899 14.3167 16.9432 14.71C17.1966 15.0967 17.3232 15.5567 17.3232 16.09C17.3232 16.6167 17.1966 17.0733 16.9432 17.46C16.6899 17.8467 16.3299 18.1467 15.8632 18.36C15.4032 18.5667 14.8532 18.67 14.2132 18.67H12.1132L12.9932 17.81V20.5H11.0132ZM12.9932 18.02L12.1132 17.11H14.0932C14.5066 17.11 14.8132 17.02 15.0132 16.84C15.2199 16.66 15.3232 16.41 15.3232 16.09C15.3232 15.7633 15.2199 15.51 15.0132 15.33C14.8132 15.15 14.5066 15.06 14.0932 15.06H12.1132L12.9932 14.15V18.02Z', white)
    mark.setAttribute('transform', 'translate(14 16) scale(1.22) translate(-14 -16)')
  }
  tile.appendChild(svg)
  return svg
}

// The quick-attach preview uses the same cards at the compact endpoint (t = 1).
export function composerDemoCards(rail, files) {
  return files.map(([name, kb]) => {
    const { bg: tint, ext } = resolveAttachmentBadge(name)
    const card = composerDemoPart(rail, 'position:relative;border-radius:12px;border:1px solid;flex:none')
    const tile = composerDemoPart(card, 'position:absolute;display:grid;place-items:center;border-radius:8px')
    const icon = composerDemoFileIcon(tile, ext === 'CSV', tint)
    const label = composerDemoPart(card, 'position:absolute;white-space:nowrap;color:var(--dsw-alias-label-primary,inherit);font-weight:500', name)
    const size = composerDemoPart(card, 'position:absolute;white-space:nowrap;color:var(--dsw-alias-label-tertiary,inherit)', `${ext} ${kb}KB`)
    return (t) => {
      card.style.width = `${88 + 84 * t}px`
      card.style.height = `${112 - 56 * t}px`
      card.style.background = t < 0.5 ? 'var(--dsw-specific-input-major,var(--dsw-alias-surface-2,rgba(127,127,127,.08)))' : 'var(--dsw-alias-surface-2,rgba(127,127,127,.08))'
      card.style.borderColor = t < 0.5 ? 'var(--dsw-alias-border-l2,rgba(127,127,127,.22))' : 'var(--dsw-alias-border-l1,rgba(127,127,127,.14))'
      tile.style.left = `${21 - 9 * t}px`
      tile.style.top = `${10 + 3 * t}px`
      tile.style.width = `${44 - 16 * t}px`
      tile.style.height = `${52 - 24 * t}px`
      icon.style.width = icon.style.height = `${26 + 2 * t}px`
      tile.style.background = `color-mix(in srgb,color-mix(in srgb,${tint} 14%,var(--dsw-specific-input-major,#fff)) ${100 * (1 - t)}%,transparent)`
      tile.style.border = t === 1 ? 'none' : `1px solid color-mix(in srgb,${tint} ${28 * (1 - t)}%,transparent)`
      for (const line of [label, size]) {
        // Crossfade the label between layouts so it never passes through the tile.
        line.style.opacity = 1 - composerDemoEase(t, 0, 0.17) + composerDemoEase(t, 0.78, 1)
        line.style.left = t < 0.5 ? '43px' : '50px'
        line.style.transform = t < 0.5 ? 'translateX(-50%)' : 'none'
      }
      label.style.top = `${67 - 57 * t}px`
      label.style.fontSize = `${11.5 + 1.5 * t}px`
      label.style.lineHeight = `${15 + 3 * t}px`
      size.style.top = `${84 - 56 * t}px`
      size.style.fontSize = `${11 + 0.5 * t}px`
      size.style.lineHeight = `${13 + 2 * t}px`
    }
  })
}

function composerDemoRail(stage, en) {
  const files = [[en ? 'Report.ppt' : '报告.ppt', 84], [en ? 'Sales.csv' : '销售.csv', 15]]
  const draft = composerDemoPart(stage, 'position:absolute;top:68px;left:2px;right:2px;height:44px;padding:0 13px;display:flex;align-items:center;gap:8px;white-space:nowrap;border-radius:14px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:var(--dsw-specific-input-major,transparent);font-size:14px')
  composerDemoPart(draft, '', en ? 'Compare' : '帮我对比')
  const refs = composerDemoPart(draft, 'display:flex;gap:8px;font-weight:500;color:var(--dsw-alias-state-business-primary,var(--ds-accent-primary,#4d6bfe))')
  for (const [name] of files) composerDemoPart(refs, '', `@${name}`)
  // Keep the same draft and filenames while moving the references above the text.
  const rail = composerDemoPart(stage, 'position:absolute;inset:6px 0 auto;display:flex;align-items:center;justify-content:center;gap:12px;transform-origin:50% 100%')
  const cards = composerDemoCards(rail, files)
  return (p) => {
    const lift = composerDemoEase(p, .20, .32)
    const fade = composerDemoEase(p, .20, .28)
    const reveal = composerDemoEase(p, .25, .34)
    const compact = composerDemoEase(p, .62, .74)
    refs.style.opacity = String(1 - fade)
    refs.style.transform = `translateY(${-48 * fade}px)`
    draft.style.transform = `translateY(${lift * (62 - 28 * compact)}px)`
    rail.style.opacity = String(reveal)
    rail.style.transform = `translateY(${28 * compact + 10 * (1 - reveal)}px) scale(${.88 + .12 * reveal})`
    cards.forEach(draw => draw(compact))
  }
}

function composerDemoPaste(stage, en) {
  const locale = en ? LOCALE_EN : LOCALE_ZH
  const title = en ? 'Release notes' : '版本更新记录'
  const suffix = ' v2.1'
  const body = en
    ? '\nSearch now includes archived drafts.\nPin a folder to the sidebar.\nExport tables as CSV.\nRestore closed tabs.'
    : '\n搜索结果包含已归档的草稿。\n支持将文件夹置顶到侧边栏。\n表格可以导出为 CSV 文件。\n恢复最近关闭的标签页。'
  const prompt = en ? 'Summarize the changes: ' : '请总结这些改动：'
  const draft = composerDemoPart(stage, 'position:absolute;left:40px;right:24px;top:26px;font-size:14px;line-height:22px;white-space:pre-wrap;overflow:hidden;height:132px', prompt)
  const paste = composerDemoPart(draft, 'display:inline', `\n${title}${body}`)
  const marker = composerDemoPart(draft, 'display:inline', formatFieldPlaceholder(1))
  // Only the inline placeholder is a fixed protocol token.
  const card = composerDemoPart(stage, 'position:absolute;top:42px;left:40px;display:inline-flex;align-items:center;gap:10px;min-width:176px;max-width:248px;padding:8px 28px 8px 8px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,rgba(128,128,128,.08)));border:1px solid var(--dsw-alias-border-l2,var(--ds-border-subtle,rgba(128,128,128,.22)));color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))')
  const icon = composerDemoPart(card, 'width:36px;height:36px;border-radius:8px;flex:none;display:grid;place-items:center;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1));color:var(--dsw-alias-text-secondary,currentColor)')
  composerDemoGlyph(icon, 18, 20, 1.6, 'M6.5 3.5H5a2 2 0 0 0-2 2v1.5M13.5 3.5H15a2 2 0 0 1 2 2v1.5M6.5 16.5H5a2 2 0 0 1-2-2V13M13.5 16.5H15a2 2 0 0 0 2-2V13M7.5 8h5M7.5 12h3.5')
  const info = composerDemoPart(card, 'display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;white-space:nowrap')
  const heading = composerDemoPart(info, 'font-size:13px;font-weight:500;line-height:18px', title)
  composerDemoPart(info, 'font-size:11.5px;line-height:16px;color:var(--dsw-alias-text-secondary,rgba(128,128,128,.85))', `${locale['paste.fieldName'].replace('{n}', '1')} · ${locale['paste.subtitle']}`)
  const remove = composerDemoPart(card, 'position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:5px;display:grid;place-items:center;background:rgba(115,115,125,.72);color:#fff')
  composerDemoGlyph(remove, 12, 12, 0, PASTE_REMOVE_PATH)

  // Crop the preview to its editor and footer. No real textarea, buttons or overlay.
  const panel = composerDemoPart(stage, 'position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;gap:10px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,var(--dsw-specific-input-major)));color:var(--dsw-alias-label-primary,var(--ds-text-primary,inherit))')
  const editor = composerDemoPart(panel, 'flex:1;overflow:hidden;padding:10px;border-radius:8px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22))', title)
  const edit = composerDemoPart(editor, 'display:inline;border-right:1px solid currentColor')
  composerDemoPart(editor, 'display:inline', body)
  const footer = composerDemoPart(panel, 'display:flex;align-items:center;gap:8px;white-space:nowrap;font-size:12px;line-height:16px')
  composerDemoPart(footer, 'flex:1;overflow:hidden;text-overflow:ellipsis;opacity:.7;font-size:11.5px', '/home/demo/.dsh/tweakeroo/paste/paste-20260513-093000-1abc.txt')
  composerDemoPart(footer, 'padding:5px 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))', locale['paste.expand'])
  composerDemoPart(footer, 'padding:5px 12px;border-radius:7px;background:var(--ds-accent-primary,#2563eb);color:#fff;font-weight:500', locale['paste.save'])
  const pointer = demoPointer(stage)
  return (p) => {
    const dock = composerDemoEase(p, 0.13, 0.22)
    const preview = composerDemoEase(p, 0.34, 0.39) - composerDemoEase(p, 0.67, 0.73)
    draft.style.transform = `translateY(${84 * dock}px)`
    paste.style.display = p < 0.17 ? 'inline' : 'none'
    paste.style.opacity = 1 - composerDemoEase(p, 0.12, 0.17)
    marker.style.display = p < 0.17 ? 'none' : 'inline'
    draft.style.opacity = 1 - preview
    card.style.opacity = dock * (1 - preview)
    card.style.transform = `translateY(${8 * (1 - dock)}px)`
    panel.style.opacity = preview
    const typed = suffix.slice(0, Math.floor(suffix.length * composerDemoEase(p, 0.42, 0.56)))
    if (edit.textContent !== typed) edit.textContent = typed
    const saved = p < 0.67 ? title : title + suffix
    if (heading.textContent !== saved) heading.textContent = saved
    const enter = composerDemoEase(p, 0.2, 0.31)
    const save = composerDemoEase(p, 0.53, 0.64)
    const press = Math.max(0, 1 - Math.min(Math.abs(p - 0.33), Math.abs(p - 0.66)) / 0.035)
    pointer(266 - 117 * enter + (en ? 165 : 154) * save, 126 - 58 * enter + 82 * save, press,
      enter - composerDemoEase(p, 0.36, 0.41) + save - composerDemoEase(p, 0.68, 0.73))
  }
}

function composerDemoModelGroups(stage, en) {
  const card = composerDemoPart(
    stage,
    'position:absolute;left:54px;right:54px;top:10px;bottom:10px;padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,rgba(128,128,128,.06)));display:flex;flex-direction:column;gap:3px;overflow:hidden',
  )
  const favWrap = composerDemoPart(card, 'display:flex;flex-direction:column;gap:2px;padding-bottom:4px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16))')
  const favHead = composerDemoPart(favWrap, 'display:flex;align-items:center;gap:5px;padding:2px 6px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)')
  composerDemoPart(favHead, 'color:#f59e0b;font-size:11px', '★')
  composerDemoPart(favHead, 'flex:1', en ? 'Favorites' : '收藏')
  const favCount = composerDemoPart(favHead, 'font-size:10px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12));color:var(--dsw-alias-label-tertiary,inherit)', '1')
  const favRow = composerDemoPart(favWrap, 'display:flex;align-items:center;gap:5px;padding:3px 6px 3px 16px;border-radius:6px;font-size:11.5px;border-left:1.5px solid rgba(245,158,11,.45);margin-left:8px', 'DeepSeek-V4-Pro')
  composerDemoPart(favRow, 'margin-left:auto;color:#f59e0b;font-size:11px', '★')

  const g1 = composerDemoPart(card, 'display:flex;flex-direction:column;gap:2px')
  const g1Head = composerDemoPart(g1, 'display:flex;align-items:center;gap:5px;padding:3px 6px;border-radius:6px;font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary,inherit)')
  const g1Caret = composerDemoPart(g1Head, 'display:inline-block;font-size:10px', '▸')
  composerDemoPart(g1Head, 'flex:1', en ? 'DeepSeek Account' : 'DeepSeek 账号')
  composerDemoPart(g1Head, 'font-size:10px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12));color:var(--dsw-alias-label-tertiary,inherit)', '2')
  const g1Items = composerDemoPart(g1, 'display:flex;flex-direction:column;gap:1px;padding-left:14px;border-left:1.5px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));margin-left:8px;overflow:hidden')
  const g1Row = composerDemoPart(g1Items, 'display:flex;align-items:center;padding:2px 6px;border-radius:5px;font-size:11.5px', 'DeepSeek-V4.1-Flash')
  const g1Star = composerDemoPart(g1Row, 'margin-left:auto;font-size:11px', '☆')

  const g2 = composerDemoPart(card, 'display:flex;flex-direction:column;gap:2px')
  const g2Head = composerDemoPart(g2, 'display:flex;align-items:center;gap:5px;padding:3px 6px;border-radius:6px;font-size:11px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)')
  composerDemoPart(g2Head, 'display:inline-block;font-size:10px;transform:rotate(90deg)', '▸')
  composerDemoPart(g2Head, 'flex:1', 'Antigravity (agy CLI)')
  composerDemoPart(g2Head, 'width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#4d6bfe)')
  composerDemoPart(g2Head, 'font-size:10px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12));color:var(--dsw-alias-label-tertiary,inherit)', '3')
  const g2Row = composerDemoPart(g2, 'display:flex;align-items:center;padding:2px 6px 2px 14px;margin-left:8px;border-left:1.5px solid var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:5px;font-size:11.5px;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1))', 'Gemini Neon')
  composerDemoPart(g2Row, 'margin-left:auto;font-size:11px', '✓')

  const pointer = demoPointer(stage)
  return (p) => {
    const open = composerDemoEase(p, 0.24, 0.36)
    const starred = p >= 0.64
    g1Caret.style.transform = `rotate(${90 * open}deg)`
    g1Items.style.maxHeight = `${Math.round(28 * open)}px`
    g1Items.style.opacity = String(open)
    setDemoText(g1Star, starred ? '★' : '☆')
    g1Star.style.color = starred ? '#f59e0b' : 'var(--dsw-alias-label-tertiary,inherit)'
    setDemoText(favCount, starred ? '2' : '1')
    favWrap.style.opacity = starred ? '1' : '0.92'
    const moveToHead = composerDemoEase(p, 0.08, 0.22)
    const moveToStar = composerDemoEase(p, 0.44, 0.58)
    const x = 230 - 95 * moveToHead + 138 * moveToStar
    const y = 135 - 52 * moveToHead + 22 * moveToStar
    const press = Math.max(0, 1 - Math.min(Math.abs(p - 0.24), Math.abs(p - 0.62)) / 0.04)
    pointer(x, y, press, moveToHead - composerDemoEase(p, 0.76, 0.86))
  }
}

function composerDemoEasterEggs(stage) {
  const doc = stage.ownerDocument
  const box = composerDemoPart(stage, 'position:absolute;left:22px;right:22px;top:64px;height:52px;padding:0 16px;display:flex;align-items:center;border-radius:14px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:var(--dsw-specific-input-major,transparent);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:17px;font-weight:500;letter-spacing:.02em')
  const word = 'swarm it'
  const chars = [...word].map((ch) => composerDemoPart(box, `display:inline-block;${ch === ' ' ? 'width:9px;' : ''}opacity:0`, ch))
  const caret = composerDemoPart(box, 'width:2px;height:20px;margin-left:1px;border-radius:1px;background:var(--dsw-alias-state-business-primary,#4d6bfe)')
  const nonSpaces = [0, 1, 2, 3, 4, 6, 7]
  const pointers = nonSpaces.map((ci, idx) => {
    const wrap = composerDemoPart(stage, 'position:absolute;width:13px;height:15px;opacity:0')
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 14 16')
    svg.style.cssText = 'display:block;width:13px;height:15px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.25))'
    const path = doc.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', 'M1.5 1.2L1.8 13.4L5.2 10.3L7.5 14.8L9.6 13.7L7.3 9.2L12.1 8.8L1.5 1.2Z')
    path.setAttribute('fill', ci < 5 ? '#2563eb' : '#4d6bfe')
    path.setAttribute('stroke', '#ffffff')
    path.setAttribute('stroke-width', '1.2')
    svg.appendChild(path)
    wrap.appendChild(svg)
    const tx = 44 + ci * 11
    const ty = 92
    const angle = ((idx / nonSpaces.length) * Math.PI * 1.3) - Math.PI * 0.8
    return { wrap, tx, ty, dx: Math.cos(angle) * 28, dy: Math.sin(angle) * 24 - 12, idx }
  })
  return (p) => {
    const typed = Math.min(word.length, Math.floor(composerDemoEase(p, 0.04, 0.36) * (word.length + 0.01)))
    chars.forEach((el, i) => {
      el.style.opacity = i < typed ? '1' : '0'
    })
    caret.style.opacity = p < 0.9 ? '1' : '0.35'
    for (const pt of pointers) {
      const start = 0.38 + pt.idx * 0.025
      const arrive = composerDemoEase(p, start, start + 0.14)
      const leave = composerDemoEase(p, start + 0.24, start + 0.38)
      const press = Math.max(0, 1 - Math.abs(p - (start + 0.17)) / 0.04)
      const x = pt.tx + pt.dx * (1 - arrive) - pt.dx * 0.2 * leave
      const y = pt.ty + pt.dy * (1 - arrive) - 14 * leave + press * 2
      pt.wrap.style.left = `${x}px`
      pt.wrap.style.top = `${y}px`
      pt.wrap.style.opacity = String(Math.max(0, arrive - leave))
      pt.wrap.style.transform = `scale(${0.75 + 0.25 * arrive - 0.12 * press})`
    }
  }
}

export function createComposerScene(root, id, en) {
  const stage = composerDemoPart(root, 'position:absolute;inset:0;pointer-events:none;user-select:none')
  stage.setAttribute('aria-hidden', 'true')
  const seek = id === 'paste-dock'
    ? composerDemoPaste(stage, en)
    : (id === 'model-groups'
      ? composerDemoModelGroups(stage, en)
      : (id === 'easter-eggs' ? composerDemoEasterEggs(stage) : composerDemoRail(stage, en)))
  seek(0)
  return { seek, destroy: () => stage.remove() }
}
