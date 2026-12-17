import { QUICK_ATTACH_ICON_PATH } from '../../features/composer/quick-attach.js'
import { composerDemoCards, composerDemoGlyph } from './composer.js'
import { demoPointer } from './shared.js'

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
  const scenes = {
    'quick-attach': attach, 'time-context': time, 'session-search': search, 'followup-suggestions': suggestions,
    'selection-followup': selection, instructions, 'archive-cleaner': archive,
  }
  return { seek: scenes[id]() }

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
}
