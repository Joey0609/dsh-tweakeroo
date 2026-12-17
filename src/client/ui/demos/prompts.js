import { buildMergedPresetList, PresetGlyph, StarGlyph } from '../../features/prompts/presets-engine.js'
import { SparkleIcon } from '../../features/prompts/polish-engine.js'
import { LOCALE_EN } from '../../locales/en.js'
import { LOCALE_ZH } from '../../locales/zh.js'
import { demoPointer } from './shared.js'

// Render the engines' own SVG glyphs without mounting a toolbar or a React root.
const promptDemoSvg = {
  createElement(tag, { style, ...attrs }, ...children) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key.replace(/^stroke([A-Z])/, (_, c) => `stroke-${c.toLowerCase()}`), value)
    }
    if (style) Object.assign(el.style, style)
    el.append(...children)
    return el
  },
}

function promptDemoNode(parent, css, ...children) {
  const el = document.createElement('div')
  el.style.cssText = `box-sizing:border-box;${css}`
  el.append(...children)
  parent.append(el)
  return el
}

function promptDemoProgress(p, start, duration) {
  return Math.min(1, Math.max(0, (p - start) / duration))
}

function promptDemoPresets(stage, en, labels) {
  // Custom templates keep both the list excerpts and inserted bodies in the selected language.
  const customPresets = [
    { name: en ? 'Meeting notes' : '会议纪要', body: en ? 'Summarize decisions and list action items.' : '总结会议决策，列出待办事项与负责人。' },
    { name: en ? 'Code review' : '代码审查', body: en
      ? 'Review the current changes.\n1. List issues by severity.\n2. Cite the file and line for each issue.\n3. Suggest a fix and a regression test.'
      : '请审查当前改动。\n1. 按严重程度列出问题。\n2. 标明每个问题所在的文件和行号。\n3. 给出修复建议和回归测试用例。' },
  ]
  const items = buildMergedPresetList({ customPresets, showBuiltins: false }, en)
  const add = promptDemoNode
  const accent = 'var(--dsw-alias-state-business-primary,#2563eb)'
  const muted = 'var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))'
  const draft = add(stage, 'position:absolute;left:18px;right:18px;top:10px;white-space:pre-wrap;font-size:14px;line-height:1.5', en ? 'Focus on the login form.' : '重点关注登录表单。')
  const inserted = add(draft, '', `\n${items[1].body}`)
  add(inserted, 'display:inline-block;height:1.1em;vertical-align:text-bottom;border-left:1px solid currentColor')
  const trigger = add(stage, 'position:absolute;left:18px;bottom:3px;width:32px;height:32px;display:grid;place-items:center;border-radius:999px', PresetGlyph(promptDemoSvg))
  // Crop at the list divider: the search field and filters sit above this viewport.
  const menu = add(stage, 'position:absolute;bottom:39px;left:6px;right:6px;border-radius:14px;overflow:hidden;background:var(--dsw-alias-menu-group-header-fill,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,Canvas)));backdrop-filter:var(--dsw-menu-backdrop-filter,blur(20px) saturate(1.4));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2));box-shadow:var(--dsw-elevation-prominent,0 14px 36px rgba(0,0,0,.16),0 2px 8px rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,inherit);transform-origin:bottom left')
  const list = add(menu, 'padding:6px;display:grid;gap:2px')
  const rows = items.map(item => {
    const row = add(list, 'display:flex;align-items:center;gap:8px;padding:7px 8px 7px 10px;border-radius:9px;min-width:0')
    const info = add(row, 'min-width:0;flex:1;display:grid;gap:2px')
    const name = add(info, 'display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;line-height:17px', item.displayName)
    add(name, `font-size:11px;font-weight:400;line-height:14px;padding:1px 5px;border-radius:999px;background:color-mix(in srgb,${accent} 14%,transparent);color:${accent}`, labels['presets.cat.mine'])
    add(info, `min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:16px;color:${muted}`, item.body.replace(/\s+/g, ' '))
    const actions = add(row, 'display:flex;align-items:center;gap:2px;line-height:28px;text-align:center')
    add(actions, 'display:grid;place-items:center;width:32px;height:32px;color:var(--dsw-alias-label-caption,rgba(128,128,128,.72))', StarGlyph(promptDemoSvg, false))
    add(actions, 'width:28px;font-size:13px;color:var(--dsw-alias-label-secondary,inherit)', '✎')
    add(actions, 'width:28px;font-size:15px;color:var(--dsw-alias-state-error-primary,#dc2626)', '×')
    return row
  })
  const footer = add(menu, `display:flex;align-items:center;gap:8px;padding:7px 10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));font-size:11px;line-height:14px;color:${muted}`)
  add(footer, 'margin-right:auto;padding:2px 7px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2))', labels['presets.mode.append'])
  add(footer, 'padding:2px 7px', labels['presets.showBuiltins'])
  add(footer, '', labels['presets.count'].replace('{n}', items.length))
  return (p, pointer) => {
    const opened = p >= .19 && p < .55
    const reveal = 1 - (1 - promptDemoProgress(p, .19, .044)) ** 3
    const visible = reveal * (1 - promptDemoProgress(p, .55, .028) ** 2)
    menu.style.opacity = String(visible)
    menu.style.transform = `translateY(${8 * (1 - visible)}px) scale(${.95 + .05 * visible})`
    inserted.style.display = p >= .55 ? 'block' : 'none'
    trigger.style.background = opened ? 'var(--dsw-alias-interactive-bg-hover-solid,rgba(128,128,128,.22))' : 'var(--dsw-specific-selector,rgba(128,128,128,.12))'
    trigger.style.color = opened ? accent : 'var(--dsw-alias-label-primary,inherit)'
    trigger.style.boxShadow = opened ? `0 0 0 2px color-mix(in srgb,${accent} 22%,transparent)` : 'none'
    rows[1].style.background = p >= .38 ? 'var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1))' : 'transparent'
    const approach = (1 - promptDemoProgress(p, .02, .15)) ** 2
    const pick = 1 - (1 - promptDemoProgress(p, .26, .21)) ** 2
    pointer(34 + 108 * approach + 78 * pick, 161 - 71 * approach - 91 * pick,
      Math.max(0, 1 - Math.min(Math.abs(p - .19), Math.abs(p - .55)) / .035), 1 - promptDemoProgress(p, .57, .055))
  }
}

function promptDemoPolish(stage, en, labels) {
  const add = promptDemoNode
  const draft = en ? 'Help me test the login page' : '帮我测一下登录页'
  const result = en ? 'Goal: Test the login page.\nCases: Valid, wrong and blank passwords.\nOutput: Steps and expected results.' : '目标：测试登录页。\n场景：正确、错误和空白的账号密码。\n输出：逐项列出操作步骤和预期结果。'
  const primary = 'var(--dsw-alias-label-primary,inherit)'
  const secondary = 'var(--dsw-alias-label-secondary,inherit)'
  const composer = add(stage, 'position:absolute;inset:0')
  add(composer, 'position:absolute;top:47px;left:18px;font-size:14px;line-height:1.55', draft)
  const button = add(composer, `position:absolute;left:18px;top:104px;display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));color:${secondary};font-size:12px;font-weight:500;line-height:1`, SparkleIcon(promptDemoSvg), labels['polish.btnLabel'])
  // Frame the sheet above the composer; keep the original draft untouched behind it.
  const sheet = add(stage, `position:absolute;left:5px;right:5px;top:50%;border-radius:12px;border:1px solid rgba(99,102,241,.32);background:var(--dsw-alias-menu-group-header-fill,var(--dsw-alias-bg-layer-2,Canvas));box-shadow:var(--dsw-elevation-prominent,0 8px 28px rgba(15,23,42,.16));overflow:hidden;color:${primary};transform-origin:bottom center;font-size:12px;line-height:14px`)
  add(sheet, 'height:2px;background:linear-gradient(90deg,#3b82f6,#6366f1,#06b6d4)')
  const header = add(sheet, 'display:flex;align-items:center;gap:5px;padding:8px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.16))')
  add(header, 'display:flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;color:#6366f1;text-wrap:balance', SparkleIcon(promptDemoSvg), labels['polish.sheetTitle'])
  const tabs = add(header, 'display:flex;align-items:center;gap:2px;padding:2px;border-radius:7px;background:rgba(128,128,128,.10);white-space:nowrap')
  for (const style of ['concise', 'structured', 'engineering']) {
    const active = style === 'structured'
    add(tabs, `padding:2px 5px;border-radius:5px;font-size:11.5px;color:${active ? primary : secondary};${active ? 'font-weight:600;background:var(--dsw-alias-button-elevated-fill,var(--dsw-alias-bg-layer-3,Canvas));box-shadow:0 1px 2px rgba(0,0,0,.08)' : ''}`, labels[`polish.style.${style}`])
  }
  add(header, 'margin-left:auto;opacity:.65;font-size:15px', '×')
  const loading = add(sheet, 'padding:14px 12px;display:flex;flex-direction:column;gap:8px')
  const bars = [92, 76].map(width => add(loading, `width:${width}%;height:12px;border-radius:6px;background:linear-gradient(90deg,rgba(99,102,241,.08) 25%,rgba(99,102,241,.20) 50%,rgba(99,102,241,.08) 75%);background-size:200% 100%`))
  const status = add(loading, 'display:flex;align-items:center;justify-content:space-between;margin-top:4px')
  add(status, 'opacity:.72', labels['polish.loading'])
  add(status, 'padding:3px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))', labels['polish.cancel'])
  const preview = add(sheet, '')
  add(preview, 'padding:10px 12px;white-space:pre-wrap;font-size:13px;line-height:1.55', result)
  const footer = add(preview, 'display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.14));background:rgba(128,128,128,.04);white-space:nowrap')
  for (const key of ['regenerate', 'copy']) add(footer, 'padding:4px 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26))', labels[`polish.${key}`])
  add(footer, 'font-size:11px;opacity:.6;margin-left:4px', `${draft.length} → ${result.length}`)
  add(footer, 'margin-left:auto;padding:5px 13px;border-radius:7px;background:linear-gradient(135deg,#3b82f6,#6366f1);color:#fff;font-weight:600', labels['polish.apply'])
  return (p, pointer) => {
    const approach = (1 - promptDemoProgress(p, .09, .19)) ** 2
    const hover = p > .21 && p < .32
    button.style.background = hover ? 'rgba(99,102,241,.12)' : 'transparent'
    button.style.borderColor = hover ? 'rgba(99,102,241,.45)' : 'var(--dsw-alias-border-l2,rgba(128,128,128,.24))'
    button.style.color = hover ? primary : secondary
    pointer(47 + 145 * approach, 117 - 57 * approach, Math.max(0, 1 - Math.abs(p - .29) / .03), 1 - promptDemoProgress(p, .30, .03))
    const open = 1 - (1 - promptDemoProgress(p, .32, .032)) ** 3
    composer.style.opacity = String(1 - open)
    sheet.style.opacity = String(open)
    sheet.style.transform = `translateY(calc(-50% + ${6 * (1 - open)}px)) scale(${.985 + .015 * open})`
    loading.style.display = p < .58 ? 'flex' : 'none'
    preview.style.display = p < .58 ? 'none' : 'block'
    const shimmer = Math.cos(Math.PI * promptDemoProgress(p, .32, .26)) * 200
    for (const bar of bars) bar.style.backgroundPosition = `${shimmer}% 0`
  }
}

export function createPromptsScene(root, id, en) {
  const stage = promptDemoNode(root, 'position:absolute;inset:0;pointer-events:none;user-select:none;text-align:left;white-space:normal;font-weight:400')
  stage.setAttribute('aria-hidden', 'true')
  const setup = id === 'prompt-presets' ? promptDemoPresets : promptDemoPolish
  const draw = setup(stage, en, en ? LOCALE_EN : LOCALE_ZH)
  const pointer = demoPointer(root)
  const seek = p => draw(p, pointer)
  seek(0)
  return { seek, destroy() { root.replaceChildren() } }
}
