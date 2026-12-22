import { demoPointer } from './shared.js'
import { WORKSPACE_PIN_BOX, WORKSPACE_PIN_IDLE, WORKSPACE_PIN_HOVER, workspacePinSvg } from '../../features/workspace/pin-ui.js'
import { tempWorkspaceCloseSvg } from '../../features/workspace/temp-workspace.js'
import { applyPinnedWorkspaceOrder, sortWorkspacesByRecency } from '../../features/workspace/sort.js'
import { LOCALE_EN } from '../../locales/en.js'
import { LOCALE_ZH } from '../../locales/zh.js'

// DSH ui-workspace Rows, WorkspacePicker and ui-conversation WorkspaceChip.
// Keep the preview out of the live row/menu selectors used by the enhancers.
export function createWorkspaceScene(root, id, en) {
  const document = root.ownerDocument
  const hover = 'var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.14))'
  const muted = 'var(--dsw-alias-label-tertiary,currentColor)'
  const flex = 'display:flex;align-items:center;box-sizing:border-box;'
  const radius = 'border-radius:var(--dsw-radius-md,8px);'
  const stage = add(root, 'position:absolute;inset:0;pointer-events:none;white-space:nowrap;font-size:14px;line-height:20px;font-weight:400;color:var(--dsw-alias-label-primary,inherit);')
  const seek = id === 'temp-workspace' ? picker() : sidebar(id === 'folder-pin')
  const pointer = demoPointer(root)
  seek(0)
  return { seek, destroy() { root.replaceChildren() } }

  function add(parent, css, text = '') {
    const el = document.createElement('div')
    el.style.cssText = css
    el.textContent = text
    parent.appendChild(el)
    return el
  }

  function ease(p, from, to) {
    const v = Math.min(1, Math.max(0, (p - from) / (to - from)))
    return v * v * (3 - 2 * v)
  }

  // Use the theme sprite when mounted; standalone playback has no icon sheet.
  function icon(parent, name, path, size = 16) {
    const el = add(parent, `display:flex;color:inherit;width:${size}px;height:${size}px;`)
    const symbol = `dsw-icon-${name}-regular`
    el.innerHTML = document.getElementById?.(symbol)
      ? `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#${symbol}"/></svg>`
      : `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
    return el
  }

  function folder(parent, open, size) {
    const outline = 'M1.5 12V4Q1.5 2.5 3 2.5H6L8 4.5H13Q14.5 4.5 14.5 6'
    return icon(parent, open ? 'folder-open' : 'folder-close', outline + (open
      ? 'M1.5 12L3.5 7.5H15L13 13H2Q1.5 13 1.5 12Z'
      : 'V12Q14.5 13 13 13H3Q1.5 13 1.5 12Z'), size)
  }

  function sidebar(pin) {
    const running = id === 'sort-running'
    stage.style.background = 'var(--dsw-specific-sidebar-fill,transparent)'
    const names = pin ? ['atlas-web', 'lumen-api', 'paper-kit', 'orbit-notes', 'mint-ui'] : ['atlas-web', 'orbit-notes']
    const items = names.map(workspaceId => ({ workspaceId, sessionIds: [workspaceId] }))
    const target = pin ? 3 : 1
    const ordered = pin ? applyPinnedWorkspaceOrder(items, [names[target]]) : sortWorkspacesByRecency(items, {
      byId: { 'atlas-web': { updatedAt: 1 }, 'orbit-notes': { updatedAt: running ? 0 : 2, running } },
    }, [], { orderBy: 'updated' }, { workspaceRecentSort: true, workspaceRunningFirst: running })
    const height = pin ? 32 : 64
    const top = (180 - items.length * height) / 2
    const row = flex + radius + 'height:32px;padding:0 8px 0 12px;gap:var(--dsh-sidebar-label-gap,8px);'
    const groups = items.map((item, i) => {
      const group = add(stage, `position:absolute;left:10px;right:10px;top:${top + i * height}px;background:var(--dsw-specific-sidebar-fill,transparent);`)
      const header = add(group, row)
      const glyph = folder(header, !pin)
      glyph.style.color = !pin && i === target ? 'var(--dsw-alias-state-business-primary,#2563eb)' : muted
      add(header, 'flex:1;', item.workspaceId)
      const delta = (ordered.indexOf(item) - i) * height
      return { group, header, glyph, delta }
    })
    const { header, glyph, group } = groups[target]
    group.style.zIndex = '1'
    let update
    if (pin) {
      const arrow = icon(header, 'triangle-right-fill', 'M6 4L11 8L6 12Z')
      arrow.style.cssText += `order:-1;color:${muted};fill:currentColor;`
      // All three action centers are 28px apart, independent of the sidebar label gap.
      const actions = add(header, `display:grid;grid-template-columns:repeat(2,16px);place-items:center;gap:12px;margin-inline-end:calc(12px - var(--dsh-sidebar-label-gap,8px));color:${WORKSPACE_PIN_IDLE};`)
      icon(actions, 'ellipsis-outline', 'M3 8h.5M7.75 8h.5M12.5 8h.5', 16)
      icon(actions, 'new-chat-outline', 'M8 2H3Q2 2 2 3V13Q2 14 3 14H13Q14 14 14 13V8M6 10L6.5 8L13 1.5L14.5 3L8 9.5Z', 14)
      const outline = workspacePinSvg(false, document)
      const filled = workspacePinSvg(true, document)
      const buttons = groups.map(entry => {
        const pinButton = add(entry.header, WORKSPACE_PIN_BOX)
        pinButton.style.color = WORKSPACE_PIN_IDLE
        pinButton.style.opacity = '0'
        pinButton.innerHTML = outline
        return pinButton
      })
      const button = buttons[target]
      let wasPinned = false
      update = p => {
        const move = ease(p, .06, .31)
        const x = 208 + 126 * move
        const y = 157 - 35 * move
        const over = y < top + (target + 1) * height && p < .43
        const pinned = p >= .39
        button.style.opacity = over || pinned ? '1' : '0'
        if (pinned !== wasPinned) {
          button.innerHTML = pinned ? filled : outline
          wasPinned = pinned
        }
        glyph.style.display = over ? 'none' : 'flex'
        arrow.style.display = over ? 'flex' : 'none'
        actions.style.display = over ? 'grid' : 'none'
        header.style.background = over ? hover : 'transparent'
        button.style.color = over && x >= 334 - 12 ? WORKSPACE_PIN_HOVER : WORKSPACE_PIN_IDLE
        // Right inset 8px + half the 16px slot, independent of the hover actions.
        pointer(x, y, Math.max(0, 1 - Math.abs(p - .39) / .045), 1 - ease(p, .39, .43))
      }
    } else {
      const titles = en ? ['Refine navigation', 'Sync offline notes'] : ['调整导航布局', '同步离线笔记']
      const times = groups.map((entry, i) => {
        const session = add(entry.group, row)
        if (i === target) session.style.background = hover
        add(session, 'width:16px;')
        add(session, 'flex:1;', titles[i])
        return add(session, `font-size:11px;line-height:16px;color:${muted};`, en ? '5m' : '5 分钟前')
      })
      update = p => {
        const text = p < .34 ? (en ? '1h' : '1 小时前')
          : running ? (p < .78 ? (en ? 'Running' : '运行中') : (en ? 'Done' : '已完成'))
          : (en ? 'Just now' : '刚刚')
        if (times[target].textContent !== text) times[target].textContent = text
        pointer(0, 0, 0, 0)
      }
    }
    return p => {
      update(p)
      const move = ease(p, .43, .56) - (running ? ease(p, .8, .94) : 0)
      for (const entry of groups) {
        entry.group.style.transform = `translateY(${entry.delta * move}px)`
        if (entry.group !== group && entry.delta) entry.group.style.opacity = String(1 - .92 * Math.sin(move * Math.PI))
      }
    }
  }

  function picker() {
    const label = (en ? LOCALE_EN : LOCALE_ZH)['tempWs.menuItem']
    const chip = add(stage, flex + 'position:absolute;top:10px;left:60px;gap:4px;height:28px;padding:0 8px;font-size:13px;font-weight:500;border-radius:var(--dsw-radius-sm,6px);')
    const closed = folder(chip, false)
    const opened = folder(chip, true)
    const title = add(chip, '')
    icon(chip, 'chevron-down-outline', 'M4 6L8 10L12 6', 12).style.color = 'var(--dsw-alias-label-caption,currentColor)'
    const menu = add(stage, 'position:absolute;left:60px;top:42px;width:232px;padding:4px;box-sizing:border-box;font-size:13px;border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-menu-surface-fill,var(--ds-surface,Canvas));box-shadow:var(--dsw-elevation-prominent,0 2px 12px #0002);')
    const item = flex + radius + 'height:34px;padding:6px 8px;gap:6px;'
    const project = add(menu, item)
    folder(project, false, 14)
    add(project, '', 'atlas-web')
    add(menu, 'height:1px;margin:4px 8px;background:var(--dsw-alias-border-l1,rgba(128,128,128,.2));')
    const create = add(menu, item)
    icon(create, 'plus-outline', 'M3 8H13M8 3V13', 14)
    add(create, '', en ? 'Add workspace...' : '添加工作区...')
    const temp = add(menu, item + 'gap:8px;')
    add(temp, 'display:flex;opacity:.85;').innerHTML = tempWorkspaceCloseSvg()
    add(temp, '', label)
    return p => {
      const selected = p >= .54
      const show = ease(p, .14, .19) - ease(p, .49, .54)
      const move = ease(p, .2, .4)
      const text = selected ? label : (en ? 'Choose workspace' : '选择工作区')
      if (title.textContent !== text) title.textContent = text
      closed.style.display = selected ? 'none' : 'flex'
      opened.style.display = selected ? 'flex' : 'none'
      chip.style.background = show > 0 ? hover : 'transparent'
      chip.style.transform = `translateY(${62 * ease(p, .54, .66)}px)`
      menu.style.opacity = String(show)
      menu.style.transform = `translateY(${(show - 1) * 5}px)`
      temp.style.background = move > .85 ? hover : 'transparent'
      const press = Math.max(0, 1 - Math.min(Math.abs(p - .14), Math.abs(p - .49)) / .04)
      pointer(134 + 51 * move, 25 + 115 * move, press, 1 - ease(p, .5, .55))
    }
  }
}
