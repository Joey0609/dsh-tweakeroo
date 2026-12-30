import { QUICK_ATTACH_ICON_PATH } from '../../features/composer/quick-attach.js'
import {
  workspaceSwatches, workspaceGlyphs, workspaceEmojiChoices, workspaceEmojiSlotCount,
  workspaceEmojiAddPath, workspaceEmojiAddInk, workspaceEmojiAddFrame,
} from '../../features/workspace/appearance.js'
import { composerTogglePath } from '../../features/composer/composer-tools.js'
import { contextComposition, contextReading, contextUsagePercent } from '../../features/composer/context-meter.js'
import { METER_LAYER_PATH, METER_PALETTE, meterAmount, meterTotal, meterTrack } from '../../features/composer/context-panel.js'
import { stashArchivePath, stashTrashPath } from '../../features/composer/prompt-stash.js'
import { LOCALE_EN } from '../../locales/en.js'
import { LOCALE_ZH } from '../../locales/zh.js'
import { composerDemoCards, composerDemoGlyph } from './composer.js'
import { demoPointer, setDemoText } from './shared.js'

// Miniatures use only fixed sample data. Playback never mounts the live feature,
// opens a picker, reads a draft, calls a model or touches the filesystem.
export function createGeneralScene(stage, id, en) {
  const accent = 'var(--ds-accent-primary,#4d6bfe)'
  const tint = `color-mix(in srgb,${accent} 15%,transparent)`
  const muted = 'color:var(--dsw-alias-label-secondary,inherit);font-size:12px;'
  const surface = 'background:var(--dsw-alias-bg-layer-2,Canvas);'
  const box = 'border:1px solid var(--dsw-alias-border-l2,#8884);border-radius:12px;'
  const popup = `${surface}${box}box-shadow:0 5px 20px #0002;`
  const primary = `color:white;background:var(--dsw-static-deepseek-500,#3162da);border-radius:8px;`
  const center = 'display:grid;place-items:center;'
  const pointer = demoPointer(stage)
  const root = add(stage, 'position:absolute;inset:0;white-space:nowrap;')
  const contextHeight = 288
  let stageWidth = 360
  const scenes = {
    'workspace-colors': appearancePreview, 'workspace-icons': appearancePreview,
    'prompt-stash': draftPreview, 'composer-fullscreen': draftPreview,
    'message-timestamp': timingPreview,
    'enter-newline': enterNewline,
    'cache-hit': cacheHit,
    'archive-delete': archiveDeletePreview,
    'full-access': fullAccessPreview,
    'connector-monitor': connectorMonitor,
    'session-find': sessionFind,
    'context-panel': contextPreview,
    'quick-attach': attach, 'time-context': time, 'session-search': search, 'followup-suggestions': suggestions,
    'selection-followup': selection, instructions, 'archive-cleaner': archive, 'smart-list': smartList,
    'taskbar-badge': taskbarBadge,
  }
  const scene = scenes[id]
  const seek = scene()
  seek(0)
  if (scene === contextPreview) return { seek, height: contextHeight, duration: 4400, still: .6, resize(width) { stageWidth = width } }
  if (scene === appearancePreview || scene === draftPreview) {
    return { seek, duration: 4400, still: scene === appearancePreview ? .9 : .6 }
  }
  return { seek }

  function add(parent, css, text = '') {
    const node = stage.ownerDocument.createElement('div')
    node.style.cssText = `box-sizing:border-box;${css}`
    node.textContent = text
    parent.appendChild(node)
    return node
  }
  function at(parent, x, y, css, text) {
    return add(parent, `position:absolute;left:${x}px;top:${y}px;${css}`, text)
  }
  function ease(p, a, b) {
    const t = Math.max(0, Math.min(1, (p - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  function reveal(node, amount) {
    node.style.opacity = String(amount)
    node.style.transform = `translateY(${(1 - amount) * 7}px)`
  }
  function press(p, when) {
    return ease(p, when - .05, when) - ease(p, when, when + .08)
  }
  function tabs(x, y, width, labels) {
    const bar = at(root, x, y, 'display:flex;padding:3px;background:#8882;border-radius:9px;font-size:12px')
    const cell = `${center}width:${width}px;height:25px;`
    const pill = at(bar, 3, 3, `${cell}${surface}border-radius:6px;box-shadow:0 1px 3px #0002`)
    for (const label of labels) add(bar, `${cell}position:relative`, label)
    return index => { pill.style.transform = `translateX(${index * width}px)` }
  }

  function appearancePreview() {
    const colors = id === 'workspace-colors'
    const folder = 'M2 7V5h7l3 3h9v3M2 7v12h17l3-8H5L2 19'
    const list = at(root, 32, 8, 'width:296px')
    const group = add(list, 'border-radius:9px;overflow:hidden')
    const row = 'display:flex;align-items:center;gap:7px;height:32px;padding:0 11px;border-radius:8px;'
    const title = add(group, row)
    const mark = add(title, `${center}width:16px;height:20px;font-size:15px`)
    const plain = add(mark, `grid-area:1/1;${muted}`)
    composerDemoGlyph(plain, 16, 24, 1.6, folder)
    const emoji = !colors && add(mark, 'grid-area:1/1', workspaceEmojiChoices[1])
    add(title, '', 'Projects')
    const sessions = en ? ['Review sidebar changes', 'Update the README'] : ['检查侧边栏改动', '更新 README 文档']
    sessions.forEach((text, i) => {
      const line = add(group, `${row}padding-left:34px;margin-top:2px;${i ? '' : 'background:var(--dsw-alias-interactive-bg-hover,#8882)'}`)
      add(line, '', text)
      add(line, `margin-left:auto;${muted}`, (en ? ['2m','2d'] : ['2 分钟','2 天'])[i])
    })
    add(group, `${row}${muted}padding-left:34px;height:27px`, en ? 'Show 31 more sessions' : '展开其余 31 个会话')
    const next = add(list, `${row}margin-top:3px`)
    composerDemoGlyph(add(next, muted), 16, 24, 1.6, folder)
    add(next, '', 'Firmware')
    const alt = at(root, 158, 13, `${popup}font-size:11px;padding:1px 7px;border-radius:5px`, 'Alt')
    const overlay = add(root, 'position:absolute;inset:0;background:#0003')
    const panelTop = colors ? 27 : 25
    const panel = at(overlay, 52, panelTop, `${popup}width:256px;padding:6px 11px;font-size:12px`)
    const header = 'display:flex;align-items:center;justify-content:space-between;height:20px;'
    const head = add(panel, header)
    add(head, 'font-weight:600', en ? 'Workspace appearance' : '工作区外观')
    const done = add(head, '', en ? 'Done' : '完成')
    const section = add(panel, header)
    add(section, 'font-weight:600', colors ? (en ? 'Background color' : '背景颜色') : (en ? 'Icon' : '图标'))
    add(section, muted, en ? 'Reset' : '恢复默认')
    const grid = add(panel, `display:grid;grid-template-columns:repeat(8,1fr);grid-auto-rows:${colors ? 33 : 25}px;place-items:center;`)
    let chosen
    if (colors) {
      for (const [color] of workspaceSwatches) {
        const swatch = add(grid, `width:18px;height:18px;border-radius:50%;background:${color};color:${color};outline-offset:2px`)
        if (color === workspaceSwatches[1][0]) chosen = swatch
      }
      const wheel = add(grid, `${center}width:18px;height:18px;border-radius:50%;background:conic-gradient(#ef6268,#f5b341,#91cc65,#25bdab,#52a0fa,#9766ec,#e85bac,#ef6268)`)
      add(wheel, `${surface}width:8px;height:8px;border-radius:50%`)
    } else {
      for (const [, , path] of Object.values(workspaceGlyphs).slice(0, 8)) composerDemoGlyph(grid, 15, 24, 2, path)
      const tile = `${center}width:24px;height:22px;border-radius:5px;font-size:15px;`
      workspaceEmojiChoices.forEach((value, index) => {
        const cell = add(grid, tile, value)
        if (index === 1) chosen = cell
      })
      // Scale the 22px frame and 18px glyph with the preview's 15px (vs 19px) emoji.
      const emptySlot = `${center}width:17px;height:17px;color:${workspaceEmojiAddInk};${workspaceEmojiAddFrame}`
      for (let i = 0; i < workspaceEmojiSlotCount; i++) {
        composerDemoGlyph(add(grid, emptySlot), 14, 24, 2, workspaceEmojiAddPath)
      }
    }
    return p => {
      const show = ease(p,.16,.23) - ease(p,.67,.74)
      const chosenAmount = ease(p,.43,.48)
      const pick = ease(p,.25,.42), finish = ease(p,.5,.65)
      const y = panelTop + (colors ? 64 : 84)
      alt.style.opacity = String(ease(p,.01,.09) - ease(p,.16,.2))
      overlay.style.opacity = String(show)
      panel.style.transform = `scale(${.96 + show * .04})`
      chosen.style.outline = p >= .43 ? '1.5px solid currentColor' : 'none'
      done.style.color = p > .6 ? accent : ''
      if (colors) group.style.background = `color-mix(in srgb,${workspaceSwatches[1][0]} ${12 * chosenAmount}%,transparent)`
      else { emoji.style.opacity = String(chosenAmount); plain.style.opacity = String(1 - chosenAmount) }
      pointer(128 - 34 * ease(p,0,.14) + 14 * pick + 175 * finish, 25 + (y-25)*pick + (panelTop+16-y)*finish,
        press(p,.16)+press(p,.43)+press(p,.67), ease(p,0,.06)-ease(p,.68,.76))
    }
  }

  function draftPreview() {
    const text = en ? 'Review changes and run tests' : '检查改动并运行测试'
    const stash = id === 'prompt-stash'
    const field = add(root, `position:absolute;z-index:1;left:9px;bottom:8px;width:342px;height:78px;${popup}border-radius:19px;overflow:hidden`)
    const editor = add(field, 'position:absolute;inset:10px 40px 39px 14px;overflow:hidden;line-height:19px;white-space:pre-line')
    const line = add(editor, '', text)
    const toolbar = add(field, 'position:absolute;display:flex;align-items:center;gap:8px;bottom:7px;left:12px;right:9px;height:26px;font-size:12px')
    composerDemoGlyph(toolbar, 16, 24, 1.8, 'M4 12h16M12 4v16')
    const permission = add(toolbar, 'display:flex;align-items:center;gap:4px', en ? 'Full access' : '完全权限')
    composerDemoGlyph(permission, 12, 24, 2, 'M5 9l7 7 7-7')
    const pill = stash && add(toolbar, 'display:flex;align-items:center;gap:4px;padding:4px 9px;border-radius:16px;background:var(--dsw-specific-selector,#8882)')
    const model = add(toolbar, 'display:flex;align-items:center;gap:4px;margin-left:auto;font-size:11px', 'V4-Flash Max')
    composerDemoGlyph(model, 12, 24, 2, 'M5 9l7 7 7-7')
    const send = add(toolbar, `${center}width:24px;height:24px;border-radius:50%;color:white;background:${accent}`)
    composerDemoGlyph(send, 16, 24, 2, 'M12 20V4M5 11l7-7 7 7')
    if (stash) {
      composerDemoGlyph(pill, 15, 24, 1.6, stashArchivePath)
      const action = add(pill, '')
      const saved = at(root, 24, 26, `${box}background:var(--dsw-specific-menu,Canvas);width:312px;height:76px;border-radius:12px 12px 0 0;font-size:12px`)
      const row = 'display:flex;align-items:center;gap:7px;padding:0 10px;'
      const heading = add(saved, `${row}height:32px;border-bottom:1px solid var(--dsw-alias-border-l1,#8883)`)
      composerDemoGlyph(heading, 16, 24, 1.6, stashArchivePath)
      add(heading, 'font-weight:600', en ? '1 stashed prompt' : '已暂存 1 条提示词')
      add(heading, `margin-left:auto;${muted}`, en ? 'Clear' : '清空')
      composerDemoGlyph(heading, 14, 24, 1.6, 'M6 15l6-6 6 6')
      const entry = add(saved, `${row}height:34px;padding-left:6px`)
      add(entry, `width:2px;height:16px;border-radius:2px;background:${accent}`)
      add(entry, `${muted}min-width:48px`, en ? 'Just now' : '刚刚')
      add(entry, 'flex:1', text)
      composerDemoGlyph(entry, 15, 24, 1.6, stashTrashPath)
      let last
      return p => {
        const held = p >= .22 && p < .76
        const a = ease(p,.22,.29)-ease(p,.76,.83)
        if (held !== last) {
          last = held
          action.textContent = held ? (en ? 'Restore' : '恢复') : (en ? 'Stash' : '暂存')
          line.textContent = held ? (en ? 'Message' : '输入消息') : text
          line.style.opacity = held ? '.48' : '1'
          send.style.background = held ? '#8886' : accent
        }
        saved.style.transform = `translateY(${(1-a)*78}px)`
        saved.style.opacity = String(a)
        const x = en ? 156 : 141
        pointer(x+62*(1-ease(p,.02,.2))+55*(ease(p,.29,.42)-ease(p,.61,.75)),151-25*(1-ease(p,.02,.2))-24*(ease(p,.29,.42)-ease(p,.61,.75)),
          press(p,.22)+press(p,.76),ease(p,0,.08)-ease(p,.77,.88))
      }
    }
    add(editor, '', en ? '1. Check the diff\n2. Run the test suite\n3. Summarize failures' : '1. 核对修改内容\n2. 运行完整测试\n3. 汇总失败原因')
    const control = at(field, 305, 5, `${center}${muted}height:28px;width:28px;border-radius:50%`)
    const grip = at(field, 153, 5, 'width:36px;height:4px;border-radius:4px')
    const marks = [false,true].map(expanded => {
      const mark = add(control, 'grid-area:1/1')
      composerDemoGlyph(mark,16,16,1.5,composerTogglePath(expanded))
      return mark
    })
    return p => {
      const a = ease(p,.17,.23)-ease(p,.81,.87)
      const grab = ease(p,.28,.41)
      const height = 70 + a*(60 + 27*ease(p,.42,.57) - 72*ease(p,.67,.81))
      field.style.height = `${height}px`
      grip.style.opacity = String(a)
      grip.style.background = p >= .4 && p < .81 ? accent : '#8887'
      marks[0].style.opacity = String(1-a)
      marks[1].style.opacity = String(a)
      const approach = ease(p,0,.16)
      control.style.background = approach > .92 && grab < .1 ? '#8882' : 'transparent'
      pointer(262+66*approach-148*grab, 172-height+39-20*approach-12*grab,
        press(p,.17)+ease(p,.4,.43)-ease(p,.81,.84),ease(p,0,.08)-ease(p,.82,.9))
    }
  }

  function timingPreview() {
    at(root, 142, 22, `background:${tint};border-radius:14px;padding:10px 16px;width:190px`, en ? 'Run the test suite' : '运行全部测试')
    // Keep both labels laid out at the same right edge throughout the loop.
    const clock = `${muted}width:194px;text-align:right;font-variant-numeric:tabular-nums`
    const brief = at(root, 130, 70, clock, '22:06')
    const full = at(root, 130, 70, clock, '2026-10-12 22:06:18')
    const answer = at(root, 26, 100, 'font-weight:500', en ? 'All tests passed' : '测试全部通过')
    return p => {
      const tap = press(p, .23) + press(p, .76)
      const expanded = p >= .23 && p < .82
      const a = ease(p, .23, .31) - ease(p, .76, .82)
      pointer(314, 84, tap, ease(p, 0, .15) - ease(p, .8, .9))
      brief.style.opacity = expanded ? '0' : String(1 - .4 * tap)
      full.style.opacity = expanded ? String(1 - .4 * tap) : '0'
      full.style.clipPath = `inset(0 0 0 ${155 * (1 - a)}px)`
      reveal(answer, ease(p, .24, .48))
    }
  }

  function enterNewline() {
    const draft = at(root, 20, 20, `${box}width:320px;padding:12px 16px;font-size:14px;line-height:25px`)
    add(draft, '', en ? 'Check the changes' : '检查改动')
    const next = add(draft, 'min-height:25px')
    const key = at(root, 180, 120, `${box}${surface}padding:5px 12px;font-size:12px;border-radius:7px`)
    const text = en ? 'Then run tests' : '再运行测试'
    return p => {
      const sent = ease(p, .72, .85)
      const down = press(p, .18) + press(p, .72)
      setDemoText(next, text.slice(0, Math.floor(text.length * ease(p, .24, .55))) + (p >= .18 && p < .72 ? '▏' : ''))
      setDemoText(key, p < .58 ? 'Enter' : 'Shift + Enter')
      key.style.transform = `translateX(-50%) scale(${1 - .08 * down})`
      draft.style.transform = `translateY(${-8 * sent}px)`
      draft.style.background = sent > .5 ? tint : 'var(--dsw-alias-bg-layer-2,Canvas)'
      key.style.opacity = String(1 - sent)
    }
  }

  function cacheHit() {
    const pill = at(root, 40, 57, `${surface}${box}${center}width:280px;height:66px;display:flex;justify-content:center;gap:12px`)
    add(pill, muted, en ? 'Cache hit' : '缓存命中')
    const value = add(pill, 'font-size:19px;font-weight:600;font-variant-numeric:tabular-nums')
    return p => {
      const progress = ease(p, .28, .48)
      setDemoText(value, progress < .5 ? '96%' : '96.35%')
      value.style.transform = `scale(${1 + .08 * Math.sin(progress * Math.PI)})`
      value.style.color = progress < .5 ? 'inherit' : accent
    }
  }

  function sessionFind() {
    const term = en ? 'cache' : '缓存'
    const bar = at(root, 110, 12, `${popup}display:flex;align-items:center;gap:10px;padding:8px 10px;width:238px`)
    composerDemoGlyph(bar, 16, 16, 1.5, 'M11 6.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M10 10l4 4')
    const query = add(bar, `flex:1;border-left:2px solid ${accent};padding-left:4px`)
    const count = add(bar, `${muted}font-variant-numeric:tabular-nums`)
    composerDemoGlyph(bar, 16, 16, 1.5, 'M3 10l5-5 5 5')
    const down = add(bar, `${center}width:22px;height:22px;border-radius:5px`)
    composerDemoGlyph(down, 16, 16, 1.5, 'M3 6l5 5 5-5')
    composerDemoGlyph(bar, 16, 16, 1.5, 'M4 4l8 8M12 4l-8 8')
    const lines = en ? [['How do I clear the ', '?'], ['Open the ', ' settings.']] : [['如何清除', '？'], ['打开', '设置。']]
    const hits = lines.map(([before, after], i) => {
      const row = at(root, i ? 20 : 336, 66 + i * 52, `display:flex;white-space:pre;padding:9px 12px;${i ? '' : `${box}background:${tint};transform:translateX(-100%);`}`)
      add(row, '', before)
      const hit = add(row, 'border-radius:3px', term)
      add(row, '', after)
      return hit
    })
    return p => {
      reveal(bar, ease(p, 0, .14))
      const ready = p >= .34
      const index = p < .64 ? 0 : 1
      setDemoText(query, term.slice(0, Math.floor(ease(p, .14, .34) * term.length)))
      setDemoText(count, ready ? `${index + 1}/2` : '0/0')
      hits.forEach((hit, i) => {
        hit.style.background = !ready ? 'transparent' : i === index ? accent : 'color-mix(in srgb,orange 35%,transparent)'
        hit.style.color = ready && i === index ? 'white' : 'inherit'
      })
      const move = ease(p, .36, .64)
      down.style.background = move === 1 ? tint : 'transparent'
      pointer(210 + 90 * move, 90 - 58 * move, press(p, .64), 1 - ease(p, .7, .84))
    }
  }

  function connectorMonitor() {
    const row = at(root, 18, 18, `${surface}${box}width:324px;height:52px;display:flex;align-items:center;padding:0 12px;gap:8px`)
    add(row, 'flex:1;font-weight:600', 'LCEDA-MCP')
    const dot = add(row, 'width:8px;height:8px;border-radius:50%;background:currentColor')
    const terminal = add(row, `${center}${box}width:30px;height:28px;border-radius:7px`)
    composerDemoGlyph(terminal, 16, 16, 1.5, 'M1 2h14v12H1z M4 6l2 2-2 2M8 10h4')
    const logs = at(root, 18, 80, `${popup}width:324px;padding:12px 14px;font:12px/24px monospace`)
    add(logs, muted, en ? '10:24:01  Connecting…' : '10:24:01  正在连接…')
    add(logs, '', en ? '10:24:02  Connected · 12 tools' : '10:24:02  已连接 · 12 个工具')
    return p => {
      const connected = p >= .24
      dot.style.color = connected ? 'var(--ds-success,#16965a)' : 'var(--dsw-alias-state-warning-primary,#c17e12)'
      const move = ease(p, .24, .5)
      pointer(220 + 96 * move, 110 - 65 * move, press(p, .5), 1 - ease(p, .56, .7))
      terminal.style.background = move === 1 ? tint : 'transparent'
      reveal(logs, ease(p, .5, .64))
    }
  }

  function smartList() {
    const draft = at(root, 20, 18, `${box}width:320px;padding:12px 16px;font-size:14px;line-height:25px;white-space:pre`)
    const first = add(draft, 'width:max-content', en ? '1. Review changes' : '1. 检查改动')
    const second = add(draft, 'width:max-content')
    const third = add(draft, `width:max-content;color:${accent}`, '3. ')
    const key = at(root, 180, 132, `${box}${surface}padding:4px 12px;font-size:12px;border-radius:7px`, en ? 'New line' : '换行')
    const text = en ? 'Run tests' : '运行测试'
    return p => {
      const down = press(p, .20) + press(p, .72)
      key.style.transform = `translateX(-50%) scale(${1 - .08 * down})`
      key.style.background = down > .2 ? tint : 'var(--dsw-alias-bg-layer-2,Canvas)'
      const line = '2. ' + text.slice(0, Math.floor(text.length * ease(p, .33, .61)))
      if (second.textContent !== line) second.textContent = line
      reveal(second, ease(p, .20, .26))
      reveal(third, ease(p, .72, .78))
      const active = p < .20 ? first : p < .72 ? second : third
      for (const row of [first, second, third]) row.style.borderRight = row === active ? `2px solid ${accent}` : ''
    }
  }

  function attach() {
    const name = en ? 'Sales.csv' : '销售数据.csv'
    const composer = at(root, 12, 14, `${box}width:336px;height:156px;border-radius:18px;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between`)
    const rail = add(composer, 'display:flex')
    const [drawCard] = composerDemoCards(rail, [[name, 24]])
    drawCard(1)
    add(composer, 'line-height:20px', en ? 'Summarize the sales trends.' : '总结一下销售趋势。')
    const toolbar = add(composer, 'display:flex;align-items:center;gap:8px')
    const fill = 'var(--dsw-specific-selector,rgba(128,128,128,.12))'
    const circle = `${center}flex:none;width:32px;height:32px;line-height:0;border-radius:50%;corner-shape:round;background:${fill};`
    const plus = add(toolbar, circle)
    const clip = add(toolbar, circle)
    composerDemoGlyph(plus, 16, 16, 1.5, 'M8 2.5v11M2.5 8h11')
    composerDemoGlyph(clip, 16, 16, 1.5, QUICK_ATTACH_ICON_PATH)
    const picker = at(root, 52, 10, `${popup}width:248px;padding:10px`)
    add(picker, `${muted}margin:0 6px 6px`, en ? 'Documents' : '文档')
    const file = add(picker, 'border-radius:6px;padding:6px 10px', name)
    add(picker, `${muted}padding:6px 10px`, en ? 'Notes.md' : '笔记.md')
    return p => {
      const enter = ease(p, 0, .2), pick = ease(p, .3, .53)
      pointer(196 - 115 * enter + 63 * pick, 112 + 31 * enter - 83 * pick, press(p, .21) + press(p, .55), 1 - ease(p, .64, .76))
      clip.style.background = p > .12 && p < .6 ? tint : fill
      file.style.background = p > .46 ? tint : ''
      reveal(picker, ease(p, .2, .3) - ease(p, .56, .65))
      reveal(rail, ease(p, .61, .75))
    }
  }

  function contextPreview() {
    const labels = en ? LOCALE_EN : LOCALE_ZH
    const format = new Intl.NumberFormat(labels['demo.locale']).format
    const reading = contextReading({ projectedTokens: 78464, contextWindow: 128000 })
    const percent = contextUsagePercent(reading)
    const composition = contextComposition(reading, { systemTokens: 6200, toolsTokens: 12400, messageTokens: 59864 },
      { user: 4700, injected: 9400, skills: 2400, assistant: 15700, results: 27664 })

    const bounds = 'position:absolute;inset-inline:clamp(3px,50% - 145px,16px);'
    const composer = add(root, `${surface}${box}${bounds}bottom:38px;height:158px;padding:14px`)
    add(composer, muted, en ? 'Message' : '输入消息')
    const toolbar = add(composer, `position:absolute;inset:auto 12px 10px;display:flex;align-items:center;gap:10px;${muted}`)
    composerDemoGlyph(toolbar, 16, 24, 1.8, 'M4 12h16M12 4v16')
    add(toolbar, 'margin-left:auto', 'V4-Flash Max')
    composerDemoGlyph(toolbar, 12, 24, 2, 'M5 9l7 7 7-7')
    const send = add(toolbar, `${center}width:26px;height:26px;border-radius:50%;background:var(--dsw-specific-selector,#8882)`)
    composerDemoGlyph(send, 16, 24, 2, 'M12 20V4M5 11l7-7 7 7')
    const dock = add(root, `${muted}position:absolute;right:28px;bottom:7px;display:flex;align-items:center;justify-content:center;gap:5px;width:60px;height:21px;border-radius:7px`)
    add(dock, `width:13px;height:13px;border-radius:50%;background:conic-gradient(currentColor ${percent}%,#8883 0);mask:radial-gradient(circle closest-side,transparent 68%,black 72%)`)
    add(dock, '', `${Math.round(percent)}%`)

    const panel = add(root, `${popup}${bounds}top:6px;padding:12px clamp(5px,50% - 130px,12px);font-variant-numeric:tabular-nums;--tw-free:color-mix(in srgb,currentColor 14%,transparent)`)
    const title = add(panel, 'display:flex;align-items:center;gap:5px;height:26px;padding-bottom:7px;font-size:clamp(11px,3.25vw,12px);line-height:18px;font-weight:500;border-bottom:1px solid var(--dsw-alias-border-l2,#8883)')
    composerDemoGlyph(title, 14, 16, 1.3, METER_LAYER_PATH)
    add(title, '', labels['meter.usage'].replace('{percent}', percent))
    add(title, 'margin-left:auto', meterTotal(reading, format))
    const track = add(panel, `position:relative;overflow:hidden;height:8px;margin:8px 0;border-radius:3px;background:var(--tw-free) ${meterTrack(composition, reading)}`)
    const warn = 'var(--dsw-alias-state-warn-primary,#d97706)'
    add(track, `position:absolute;inset:0 0 0 87.5%;border-left:2px solid ${warn};background:repeating-linear-gradient(45deg,color-mix(in srgb,${warn} 24%,transparent) 0 4px,transparent 4px 8px)`)
    const grid = add(panel, `${muted}display:grid;grid-template-columns:8px 1fr auto auto;gap:4px 6px;grid-auto-rows:18px;align-items:center;line-height:18px`)
    function row({ key, share, tokens }) {
      add(grid, `width:8px;height:8px;border-radius:2px;background:${METER_PALETTE[key]}`)
      add(grid, '', labels[`meter.${key}`])
      add(grid, 'text-align:right', `${share}%`)
      add(grid, 'text-align:right;margin-left:12px', meterAmount(tokens, format))
    }
    composition.rows.forEach(row)
    row({ key: 'free', share: Math.round(reading.free / reading.capacity * 1000) / 10, tokens: reading.free })

    let holding = false
    return p => {
      const move = ease(p, .02, .17), tap = press(p, .17) + press(p, .88)
      const open = ease(p, .17, .23) - ease(p, .88, .94)
      const cursor = ease(p, 0, .05) - ease(p, .2, .27) + ease(p, .8, .86) - ease(p, .9, .97)
      const still = open === 1 && cursor === 0
      if (still && holding) return
      holding = still
      pointer(stageWidth - 139 + 86 * move, contextHeight - 101 + 78 * move, tap, cursor)
      dock.style.background = p > .14 && p < .94 ? tint : ''
      dock.style.transform = `scale(${1 - .06 * tap})`
      composer.style.opacity = String(Math.max(0, 1 - 3 * open))
      reveal(panel, open)
    }
  }

  function time() {
    const slide = tabs(57, 10, 80, en ? ['Default', 'Compact', 'Remove'] : ['默认', '简化', '移除'])
    const panel = at(root, 12, 54, `${box}width:336px;height:116px;background:#8881`)
    at(panel, 12, 9, `${muted}font-family:monospace`, 'time-context')
    const full = at(panel, 12, 36, 'line-height:22px;white-space:pre-line', en
      ? 'Current date: 2026-06-01\nTime zone: UTC\nDay of week: Monday' : '当前日期：2026-06-01\n时区：UTC\n星期一')
    const compact = at(panel, 12, 55, 'font:12px monospace', 'Current date: 2026-06-01 UTC Monday')
    const removed = at(panel, 12, 52, `${center}width:310px;${muted}`, en ? 'No date included' : '未注入时间信息')
    return p => {
      const first = ease(p, .28, .4), last = ease(p, .64, .76)
      slide(first + last)
      pointer(100 + 80 * (ease(p, .08, .28) + ease(p, .46, .64)), 28, press(p, .28) + press(p, .64), 1 - ease(p, .71, .85))
      reveal(full, 1 - first); reveal(compact, first - last); reveal(removed, last)
    }
  }

  function search() {
    const query = en ? 'palette' : '配色'
    const field = at(root, 12, 10, `${box}width:336px;padding:7px 12px;display:flex;gap:9px;align-items:center`)
    const lens = add(field, 'position:relative;width:12px;height:12px;border:1.5px solid currentColor;border-radius:50%;opacity:.7')
    at(lens, 8, 10, 'width:6px;height:1.5px;transform:rotate(45deg);background:currentColor')
    const input = add(field, `min-height:19px;border-right:1px solid ${accent}`)
    const rows = [en ? 'Design review' : '设计评审', en ? 'UI mockups' : '界面草图'].map((title, i) => {
      const row = at(root, 12, 54 + i * 59, 'width:336px;padding:6px 12px;border-radius:9px', title)
      const snippet = add(row, `display:flex;white-space:pre;margin-top:3px;${muted}`)
      add(snippet, '', i ? 'UI-' : en ? 'Try a warmer ' : '试试更暖的')
      add(snippet, 'background:#fbbf2455;border-radius:3px', query)
      add(snippet, '', i ? '.png' : en ? ' for the page.' : '方案。')
      return row
    })
    return p => {
      const text = query.slice(0, Math.ceil(query.length * ease(p, .05, .33)))
      if (input.textContent !== text) input.textContent = text
      reveal(rows[0], ease(p, .29, .44)); reveal(rows[1], ease(p, .4, .55))
      const move = ease(p, .46, .72)
      rows[1].style.background = move > .75 ? tint : ''
      pointer(140 + 44 * move, 30 + 102 * move, 0, 1 - ease(p, .76, .9))
    }
  }

  function suggestions() {
    const question = en ? 'Show an example' : '给我一个示例'
    at(root, 12, 14, 'font-size:14px', en ? 'Caching avoids repeated requests.' : '使用缓存可以减少重复请求。')
    const chips = at(root, 12, 54, 'display:flex;gap:8px;align-items:center')
    const chip = `${box}padding:7px 12px;`
    const first = add(chips, chip, question)
    const second = add(chips, chip, en ? 'When does it expire?' : '缓存何时过期？')
    add(chips, 'font-size:17px', '↻')
    const composer = at(root, 10, 103, `${box}width:340px;height:66px;border-radius:16px`)
    const draft = at(composer, 14, 13, `border-right:1.5px solid ${accent};padding-right:2px`, question)
    const arrow = at(composer, 296, 23, `${center}${primary}width:32px;height:32px;border-radius:50%;font-size:18px`, '↑')
    return p => {
      const move = ease(p, .23, .49), insert = ease(p, .49, .62)
      reveal(first, ease(p, .05, .18)); reveal(second, ease(p, .12, .25))
      first.style.background = p > .39 && p < .64 ? tint : ''
      reveal(draft, insert); arrow.style.opacity = String(.3 + .7 * insert)
      pointer(232 - 158 * move, 122 - 50 * move, press(p, .49), 1 - ease(p, .56, .72))
    }
  }

  function selection() {
    const line = at(root, 14, 18, 'display:flex;gap:5px;font-size:14px')
    const term = add(line, 'position:relative;font-weight:600', 'TTL')
    const highlight = at(term, 0, 0, `inset:0;background:color-mix(in srgb,${accent} 24%,transparent);transform-origin:left`)
    add(line, '', en ? 'controls cache expiry.' : '决定缓存的有效期。')
    const ask = at(root, 14, 47, `${primary}padding:5px 12px`, en ? 'Follow up' : '追问')
    const panel = at(root, 14, 46, `${popup}width:332px;height:122px;padding:10px 14px`)
    add(panel, `${muted}padding-left:8px;border-left:2px solid ${accent}`, 'TTL')
    const query = at(panel, 12, 37, `padding:5px 10px;background:${tint};border-radius:8px`, en ? 'What does it mean?' : '这个缩写是什么意思？')
    const send = at(panel, 256, 37, `${primary}padding:5px 10px`, en ? 'Send' : '发送')
    const answer = at(panel, 14, 80, '', en ? 'Time to live — how long a cache entry lasts.' : 'Time to Live，指缓存条目的存活时间。')
    return p => {
      const select = ease(p, .03, .17), open = ease(p, .32, .44), submit = ease(p, .48, .69)
      highlight.style.transform = `scaleX(${select})`
      reveal(ask, ease(p, .15, .22) - open); reveal(panel, open)
      reveal(query, ease(p, .42, .54)); reveal(answer, ease(p, .71, .83))
      send.style.opacity = String(1 - ease(p, .69, .76))
      pointer(14 + 28 * select + 254 * submit, 28 + 33 * ease(p, .18, .3) + 36 * submit, press(p, .32) + press(p, .69), 1 - ease(p, .7, .83))
    }
  }

  function instructions() {
    const slide = tabs(8, 8, 68, en ? ['Edit', 'Preview'] : ['编辑', '预览'])
    const cancel = at(root, 200, 9, `${center}${box}width:72px;height:29px;border-radius:8px`, en ? 'Cancel' : '取消')
    const save = at(root, 278, 9, `${center}${primary}width:72px;height:29px`, en ? 'Save' : '保存')
    const done = at(root, 278, 9, `${center}width:72px;height:29px;border-radius:8px;background:#16a34a22`, en ? 'Saved' : '已保存')
    at(root, 12, 46, muted, '~/.agents/AGENTS.md')
    const next = en ? 'Use bullet points.' : '使用项目符号。'
    const pane = `${box}height:96px;padding:10px;background:#8881;`
    const edit = at(root, 8, 71, `${pane}width:344px;font-family:monospace`, en ? '# Replies' : '# 回答格式')
    const text = add(edit, `margin-top:10px;width:max-content;border-right:1px solid ${accent}`)
    const preview = at(root, 8, 71, `${pane}width:344px;${surface}`)
    add(preview, 'font-size:17px;font-weight:600', en ? 'Replies' : '回答格式')
    add(preview, 'margin-top:6px', next)
    return p => {
      const show = ease(p, .4, .51), move = ease(p, .52, .72), saved = ease(p, .73, .83)
      const content = next.slice(0, Math.round(next.length * ease(p, .02, .27)))
      if (text.textContent !== content) text.textContent = content
      slide(show); reveal(edit, 1 - show); reveal(preview, show)
      cancel.style.opacity = content && !saved ? '1' : '.5'
      save.style.opacity = String(1 - saved)
      reveal(done, saved)
      pointer(120 - 7 * ease(p, .22, .4) + 201 * move, 108 - 85 * ease(p, .22, .4), press(p, .4) + press(p, .73), 1 - saved)
    }
  }

  function fullAccessPreview() {
    const labels = en ? ['Read Only', 'Workspace Write', 'Full access'] : ['仅可查看', '工作区内修改', '完全权限']
    const menu = at(root, 86, 12, `${popup}width:188px;padding:5px;`)
    const rows = labels.map(label => add(menu, 'padding:5px 12px;border-radius:7px;', label))
    const current = at(root, 86, 125, `${box}${center}width:188px;height:36px;`)
    return p => {
      setDemoText(current, labels[p < .55 ? 1 : 2] + '  ▾')
      rows[2].style.background = p > .35 ? tint : ''
      pointer(222, 147 - 58 * ease(p, .15, .45), press(p, .53), 1 - ease(p, .56, .7))
      reveal(menu, ease(p, .05, .2) - ease(p, .55, .65))
    }
  }

  function archiveDeletePreview() {
    const row = at(root, 6, 3, `${muted}width:285px;height:26px;line-height:26px;padding-left:22px;background:#8882;border-radius:8px`, en ? 'Sample conversation' : '示例会话')
    at(row, 233, -3, 'font-size:16px', '…')
    function icon(parent, path) {
      const svg = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.style.cssText = 'width:13px;height:13px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round'
      const shape = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path')
      shape.setAttribute('d', path)
      svg.appendChild(shape)
      parent.appendChild(svg)
    }
    const archiveIcon = 'M3 4h18v5H3zM5 9v11h14V9M10 13h4'
    icon(at(row, 262, 6, 'line-height:1'), archiveIcon)
    for (let i = 0; i < 5; i++) at(root, 28, 40 + 27 * i, `height:8px;width:${[140, 94, 124, 82, 117][i]}px;background:#8882;border-radius:4px`)
    const menu = at(root, 128, 28, `${popup}width:218px;padding:4px 8px;overflow:hidden;font-size:12px`)
    function entry(label, path, shortcut = '') {
      const line = add(menu, 'display:flex;align-items:center;gap:6px;height:21px;padding:0 4px')
      icon(line, path)
      add(line, '', label)
      if (shortcut) add(line, `${muted}font-size:11px;margin-left:auto`, shortcut)
      return line
    }
    const divider = () => add(menu, 'height:1px;margin:2px 4px;background:#8884')
    entry(en ? 'Rename' : '重命名', 'M12 5H5v14h14v-7M10 14l1-4 8-8 3 3-8 8z', 'Ctrl + Alt + G')
    entry(en ? 'Fork session' : '分叉会话', 'M6 4v16M6 12h5q7 0 7-7m-3 2 3-4 3 4', 'Ctrl + Alt + F')
    divider()
    entry(en ? 'Copy Session ID' : '复制 Session ID', 'M8 8h12v12H8zM4 16V4h12')
    entry(en ? 'Open in app' : '在应用中打开', 'M5 19 19 5M6 5h13v13', '❯')
    divider()
    entry(en ? 'Unarchive' : '取消归档', archiveIcon)
    const item = entry(en ? 'Delete permanently' : '永久删除', 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7')
    item.style.color = 'var(--dsw-alias-text-error,#d04444)'
    return p => {
      const show = ease(p, .32, .58)
      menu.style.height = `${125 + 21 * show}px`
      item.style.opacity = String(show)
      item.style.transform = `translateY(${(show - 1) * 7}px)`
    }
  }

  function archive() {
    const panel = at(root, 12, 10, `${box}width:336px;height:160px`)
    at(panel, 14, 12, 'font-weight:600', en ? 'Archived' : '已归档会话')
    at(panel, 196, 12, `${muted}width:124px;text-align:right`, en ? 'Grace period · 3d' : '宽限期 · 3 天')
    const track = at(panel, 14, 41, `height:3px;width:306px;background:${accent};border-radius:4px;transform-origin:left`)
    const row = 'display:flex;align-items:center;justify-content:space-between;width:306px;padding:9px 10px;border-radius:8px;'
    const expired = at(panel, 14, 54, `${row}background:#d977061c`, en ? 'Old draft · 7d' : '旧版草稿 · 7 天前')
    add(expired, muted, en ? 'Expired' : '已过期')
    const recent = at(panel, 14, 101, `${row}background:#8881`, en ? 'Weekly report · 1d' : '本周报告 · 1 天前')
    add(recent, muted, en ? 'Protected' : '保护中')
    const result = at(panel, 24, 112, muted, en ? '1 archive removed · 2.4 MB freed' : '已清理 1 个归档 · 释放 2.4 MB')
    return p => {
      const scan = ease(p, .03, .4), clean = ease(p, .42, .58)
      track.style.transform = `scaleX(${scan})`; track.style.opacity = String(1 - clean)
      expired.style.opacity = String(1 - clean); expired.style.transform = `translateX(${-30 * clean}px)`
      recent.style.transform = `translateY(${-47 * ease(p, .52, .68)}px)`
      reveal(result, ease(p, .66, .78))
    }
  }

  function taskbarBadge() {
    const whalePath = 'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398Z'
    const feeds = [
      { y: 14, dot: '#16a34a', label: en ? 'Session A · Reply finished' : '会话 A · 本轮回复已完成' },
      { y: 50, dot: '#d97706', label: en ? 'Session B · Approval needed' : '会话 B · 等待权限批准' },
    ].map(({ y, dot, label }) => {
      const card = at(root, 42, y, `${surface}${box}width:276px;height:30px;padding:0 12px;border-radius:9px;display:flex;align-items:center;gap:8px;font-size:12px`)
      add(card, `width:7px;height:7px;border-radius:50%;background:${dot};flex:none`)
      add(card, 'overflow:hidden;text-overflow:ellipsis', label)
      return card
    })

    // Miniature Windows 11 taskbar strip along the bottom of the stage.
    const bar = at(root, 18, 102, `${surface}${box}width:324px;height:66px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:22px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,Canvas) 82%,rgba(128,128,128,.16))`)

    // Left neighbor: Windows Start icon
    const winBtn = add(bar, 'display:grid;grid-template-columns:10px 10px;gap:2px;opacity:.72')
    for (let i = 0; i < 4; i++) add(winBtn, 'width:10px;height:10px;border-radius:1.5px;background:#3894ee')

    // Center focal button: DeepSeek Harness taskbar tile
    const appBtn = add(bar, `${center}position:relative;width:54px;height:52px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3,Canvas) 80%,rgba(128,128,128,.14));border:1px solid var(--dsw-alias-border-l2,#8883)`)
    const tile = add(appBtn, `${center}width:36px;height:36px;border-radius:9px;background:#ffffff;box-shadow:0 1px 4px rgba(0,0,0,.14);margin-top:-3px`)
    const svg = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 50 50')
    svg.style.cssText = 'width:26px;height:26px;display:block;color:#18181b'
    const shape = stage.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path')
    shape.setAttribute('d', whalePath)
    shape.setAttribute('fill', 'currentColor')
    svg.appendChild(shape)
    tile.appendChild(svg)

    // Running indicator pill under the icon
    at(appBtn, 20, 44, 'width:14px;height:3px;border-radius:99px;background:var(--dsw-alias-label-tertiary,#888)')

    // Expanding pop ripple behind the badge
    const pulse = at(appBtn, 32, 0, 'width:22px;height:22px;border-radius:50%;border:2px solid #1c1d22;opacity:0;transform-origin:center')

    // Top-right unread count badge (dark charcoal + crisp 1.5px light border + centered white digit)
    const badge = at(appBtn, 32, 0, `${center}width:22px;height:22px;border-radius:50%;background:#1c1d22;color:#ffffff;border:1.5px solid rgba(255,255,255,.88);box-shadow:0 2px 6px rgba(0,0,0,.28);font-size:12px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;transform-origin:center`, '1')

    // Right neighbor: Folder icon
    add(bar, 'width:24px;height:18px;border-radius:4px;background:#f5bd41;opacity:.75')

    function springPop(t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      return 1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 2.2)
    }

    return p => {
      const firstIn = ease(p, .12, .24)
      const secondIn = ease(p, .50, .62)
      reveal(feeds[0], firstIn)
      reveal(feeds[1], secondIn)

      const pop1 = Math.max(0, Math.min(1, (p - .14) / .24))
      const pop2 = Math.max(0, Math.min(1, (p - .52) / .22))

      if (p < .14) {
        badge.style.opacity = '0'
        badge.style.transform = 'scale(0.3)'
        setDemoText(badge, '1')
        pulse.style.opacity = '0'
        pulse.style.transform = 'scale(0.8)'
        return
      }

      const showSecond = p >= .52
      const nextText = showSecond ? '2' : '1'
      if (badge.textContent !== nextText) badge.textContent = nextText

      const scale = showSecond
        ? (1 + 0.24 * Math.sin(Math.min(1, pop2) * Math.PI) * Math.exp(-2.2 * pop2))
        : springPop(pop1)
      badge.style.opacity = String(Math.min(1, pop1 * 3.5))
      badge.style.transform = `scale(${scale.toFixed(3)})`

      const wave = showSecond ? pop2 : pop1
      const waveAlpha = wave > 0 && wave < 0.85 ? (1 - wave / 0.85) * 0.45 : 0
      pulse.style.opacity = waveAlpha.toFixed(3)
      pulse.style.transform = `scale(${(0.95 + wave * 0.85).toFixed(3)})`
    }
  }
}
