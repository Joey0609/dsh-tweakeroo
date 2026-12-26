import { serviceOf } from '../../core/services.js'

/* Sidebar folder mask adapted from https://github.com/moonmoonCL/dsh-workspace-style
 * (198dc67da7e6533d488429197a2877d68b886cdb, client.js). MIT License
 * Copyright (c) 2026 moonmoonCL
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export const workspaceGlyphs = {
  code: ['代码', 'Code', 'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18'],
  chip: ['芯片', 'Chip', 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3'],
  globe: ['地球', 'Globe', 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0h20M12 2q-9 10 0 20 9-10 0-20Z'],
  book: ['书本', 'Book', 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15'],
  star: ['星标', 'Star', 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z'],
  box: ['立方体', 'Cube', 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10'],
  terminal: ['终端', 'Terminal', 'M2 4h20v16H2zM6 9l3 3-3 3m6 0h5'],
  database: ['数据库', 'Database', 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0'],
  monitor: ['显示器', 'Monitor', 'M2 3h20v13H2zM12 16v5m-5 0h10'],
  phone: ['手机', 'Phone', 'M6 2h12v20H6zM11 18h2'],
  cloud: ['云端', 'Cloud', 'M7 19a5 5 0 1 1 0-10 6 6 0 0 1 12 2 4 4 0 0 1-1 8z'],
  branch: ['分支', 'Branch', 'M6 8v8m0 0q0-5 6-5t6-3M3 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
  bolt: ['闪电', 'Bolt', 'M14 2 4 14h7l-1 8 10-13h-7z'],
  wifi: ['无线', 'Wi-Fi', 'M2 8Q12-1 22 8M5 12q7-7 14 0M8 16q4-4 8 0M12 20h.1'],
  robot: ['机器人', 'Robot', 'M4 7h16v13H4zM12 7V3m-1 0h2M8 12v1m8-1v1m-6 4h4M2 11v5m20-5v5'],
  layers: ['图层', 'Layers', 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'],
  music: ['音乐', 'Music', 'M9 17V5l12-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0'],
  image: ['图片', 'Image', 'M3 3h18v18H3zM3 17l5-5 4 4 4-6 5 7M8 7h.1'],
  video: ['视频', 'Video', 'M2 6h13v12H2zM15 10l7-4v12l-7-4z'],
  pen: ['写作', 'Pencil', 'M3 16 16 3l5 5-13 13H3zM13 6l5 5'],
  flask: ['实验', 'Lab', 'M8 2h8M10 2v7L3 20q0 1 2 1h14q2 0 2-1L14 9V2M7 14h10'],
  shield: ['盾牌', 'Shield', 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6'],
  chart: ['图表', 'Chart', 'M3 3v18h18M8 16v-5m5 5V5m5 11V8'],
  home: ['主页', 'Home', 'M2 11 12 2l10 9M5 9v12h5v-7h4v7h5V9'],
}

// One preset row and one row of reusable slots. Workspaces keep icon values,
// not slot references: replacing a favorite never changes another workspace.
export const workspaceEmojiChoices = [
  '🗂️', '💼', '📚', '📝', '📊', '🎨', '💡', '🎯',
]
export const workspaceEmojiSlotCount = 8
export const workspaceEmojiAddPath = 'M4 12h16M12 4v16'
// Match one complete emoji sequence, including flags, skin tones and ZWJ families.
const workspaceEmojiPattern = (() => {
  try { return new RegExp('^\\p{RGI_Emoji}$', 'v') } catch {
    return /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u
  }
})()
function isWorkspaceEmoji(value) {
  return typeof value === 'string' && value.length <= 48 && workspaceEmojiPattern.test(value)
}

export function normalizeWorkspaceEmojiSlots(raw) {
  const slots = []
  if (!Array.isArray(raw)) return slots
  for (const value of raw.slice(0, workspaceEmojiSlotCount)) {
    const valid = isWorkspaceEmoji(value) && !workspaceEmojiChoices.includes(value) && !slots.includes(value)
    slots.push(valid ? value : '')
  }
  // Preserve interior gaps so clearing one cell never moves the others.
  while (slots.at(-1) === '') slots.pop()
  return slots
}

export function normalizeWorkspaceAppearanceMap(raw) {
  const map = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return map
  for (const [id, item] of Object.entries(raw)) {
    if (!id || id !== id.trim() || id.length > 512 || /[\x00-\x1f\x7f]/.test(id) || id === 'prototype' || Object.hasOwn(Object.prototype, id)) continue
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const { color, icon } = item
    const value = {}
    if (typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color)) value.color = color.toLowerCase()
    if (typeof icon === 'string' && (Object.hasOwn(workspaceGlyphs, icon) || isWorkspaceEmoji(icon))) value.icon = icon
    if (value.icon || value.color) map[id] = value
  }
  return map
}

function workspacePathMask(path) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center/contain no-repeat`
}

// Scope the rules to row keys, not live DOM nodes. Virtualized rows can be reused
// or remounted without observers, React mutations or retained element references.
export function workspaceAppearanceCss(settings) {
  const rules = []
  const group = '[style*="--dsh-workspace-indent"]'
  for (const [id, { color, icon }] of Object.entries(normalizeWorkspaceAppearanceMap(settings.workspaceAppearanceMap))) {
    const key = id.replace(/["\\]/g, '\\$&')
    const row = `[data-row-key="workspace:${key}"]`
    const folder = `${row} > span:first-child`
    // Paint one continuous surface. Leave native selection and hover on the rows.
    if (settings.workspaceColors === true && color) {
      rules.push(`${group}:has(> ${row}, > :not([role="group"]) ${row}){background-color:${color}1f;border-radius:var(--dsw-radius-md,8px)}`)
    }
    if (settings.workspaceIcons === true && icon) {
      if (!Object.hasOwn(workspaceGlyphs, icon)) {
        rules.push(`${folder} > svg {display:none!important}
          ${folder}::before {content:${JSON.stringify(icon)};display:grid;place-items:center;width:16px;height:16px;font:15px/1 "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif}`)
        continue
      }
      const mask = workspacePathMask(workspaceGlyphs[icon][2])
      rules.push(`@supports (mask-image:linear-gradient(black,black)) {
        ${folder} > svg {display:none!important}
        ${folder}::before {content:"";display:block;width:16px;height:16px;background:currentColor;mask:${mask}}
      }`)
    }
  }
  return rules.join('\n')
}

export const workspaceSwatches = [
  ['#5082ef','晴空蓝','Sky blue'], ['#8265de','鸢尾紫','Iris'], ['#d65a9a','蔷薇粉','Rose'],
  ['#eb6460','珊瑚红','Coral'], ['#eb923e','杏橙','Apricot'], ['#54ac70','竹青绿','Leaf'], ['#20aba6','松石青','Turquoise'],
  ['#199bd4','湖蓝','Lake blue'],
  ['#4053b8','靛蓝','Indigo'], ['#ad58ce','兰紫','Orchid'], ['#b93962','莓果红','Berry'],
  ['#e5b420','蜂蜜黄','Honey'], ['#92b63b','青柠绿','Lime'],
  ['#18846b','松绿','Pine'], ['#768499','雾灰蓝','Slate'],
]
const workspacePickerCss = `
.tw-ws-picker{color:var(--dsw-alias-label-primary,CanvasText);background:var(--dsw-alias-background-primary,Canvas);border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:16px;box-shadow:0 14px 55px #0003;padding:18px;width:min(280px,calc(100vw - 60px));font:inherit;font-size:14px}
.tw-ws-picker::backdrop{background:#0004}
.tw-ws-picker header,.tw-ws-picker section{display:flex;align-items:center;justify-content:space-between;gap:6px}
.tw-ws-picker section{margin-top:10px;font-size:13px}
.tw-ws-picker button,.tw-ws-picker input{cursor:pointer;box-sizing:border-box;min-height:34px;font:inherit;color:inherit;border:0;border-radius:8px;background:transparent;padding:4px 8px}
.tw-ws-picker button:hover,.tw-ws-picker input:hover{background:color-mix(in srgb,currentColor 9%,transparent)}
.tw-ws-picker button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
.tw-ws-picker button:focus-visible,.tw-ws-picker input:focus-visible{outline:2px solid currentColor;outline-offset:1px}
.tw-ws-picker div{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:2px}
.tw-ws-picker div>*{width:100%;height:44px;min-width:0}
.tw-ws-picker{max-height:80dvh;overflow-y:auto;overscroll-behavior:contain}
.tw-ws-picker div:is([data-icons],[data-emoji]) button{display:grid;place-items:center;padding:0;height:36px}
.tw-ws-picker div[data-emoji]{margin-top:2px}
.tw-ws-picker div[data-emoji] button{font-size:19px}
.tw-ws-picker [data-custom-emoji]{position:relative}
.tw-ws-picker button[data-custom-emoji]:not(:hover):empty{background:color-mix(in srgb,currentColor 6%,transparent)}
.tw-ws-picker [data-custom-emoji]:empty::after{content:'';position:absolute;inset:0;margin:auto;width:21px;height:21px;background:currentColor;mask:${workspacePathMask(workspaceEmojiAddPath)}}
.tw-ws-picker button[data-custom-emoji][aria-expanded=true]{background:color-mix(in srgb,currentColor 12%,transparent)}
.tw-ws-picker [data-custom-emoji][aria-expanded=true]::after{transform:rotate(45deg)}
.tw-ws-picker section[hidden]{display:none}
.tw-ws-picker .tw-ws-emoji-edit{flex-wrap:wrap}
.tw-ws-picker .tw-ws-emoji-edit small{width:100%;font-size:12px}
.tw-ws-picker .tw-ws-emoji-edit small:empty{display:none}
.tw-ws-picker input[type=text]{cursor:text;min-width:0;flex:1;background:color-mix(in srgb,currentColor 6%,transparent)}
.tw-ws-picker input[aria-invalid=true]{outline:2px solid var(--dsw-alias-state-error-primary,#d95448)}
.tw-ws-picker i{display:block;margin:auto;width:21px;height:21px;border-radius:50%;background:currentColor}
.tw-ws-picker [data-field=color],.tw-ws-picker .tw-ws-palette{display:grid;place-items:center;position:relative;padding:0;border-radius:12px}
.tw-ws-picker [data-field=color] i,.tw-ws-picker .tw-ws-palette i{border-radius:50%;width:21px;height:21px;box-shadow:inset 0 0 0 1px #0001}
.tw-ws-picker [data-field=color][aria-pressed=true]{box-shadow:none}
.tw-ws-picker [data-field=color][aria-pressed=true] i,.tw-ws-picker .tw-ws-palette[data-selected=true] i{outline:2px solid currentColor;outline-offset:3px}
.tw-ws-picker .tw-ws-palette i{background:conic-gradient(#ef6268,#f5b341,#91cc65,#25bdab,#52a0fa,#9766ec,#e85bac,#ef6268);display:grid;place-items:center}
.tw-ws-picker .tw-ws-palette i::after{content:'';width:10px;height:10px;background:var(--dsw-alias-background-primary,Canvas);border-radius:50%}
.tw-ws-picker .tw-ws-palette input{position:absolute;inset:0;width:100%;height:100%;opacity:0;padding:0}
.tw-ws-picker .tw-ws-palette:focus-within{outline:2px solid currentColor}
@media(prefers-reduced-motion:no-preference){.tw-ws-picker [data-field=color] i,.tw-ws-picker .tw-ws-palette i{transition:transform .14s ease}.tw-ws-picker [data-field=color]:hover i,.tw-ws-picker .tw-ws-palette:hover i{transform:scale(1.1)}}
@media(prefers-reduced-motion:no-preference){.tw-ws-picker[open],.tw-ws-picker .tw-ws-emoji-edit{animation:tw-ws-enter 140ms ease-out}.tw-ws-picker button{transition:background-color 120ms ease}.tw-ws-picker [data-custom-emoji]::after{transition:transform 140ms ease}@keyframes tw-ws-enter{from{opacity:0;transform:translateY(5px)}}}`

const workspacePaletteKey = 'tweakeroo.workspace-appearance'
function WorkspacePaletteIcon() {
  const h = React.createElement
  return h('svg', { width: '1em', height: '1em', viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
    h('path', { d: 'M12 2.5a9.5 9.5 0 1 0 0 19c1.9 0 2.9-1.7 1.8-3.2-1.3-1.9-.3-3.8 2-3.8h2.1c2.4 0 3.6-1.5 3.6-3.7C21.5 6.2 17.1 2.5 12 2.5Z', stroke: 'currentColor', strokeWidth: 1.7 }),
    ...[[7,13],[8.5,8.5],[13,6.8],[17,9.5]].map(([cx,cy]) => h('circle', { key: cx, cx, cy, r: 1.35, fill: 'currentColor' })))
}

export function installWorkspaceAppearance(ctx, settingsStore) {
  if (typeof document === 'undefined' || !document.head || !document.body) return () => {}
  const locale = serviceOf(ctx, 'locale')
  const slots = serviceOf(ctx, 'slots')
  const releaseIcon = slots?.inject?.('contextMenu.icon', () => slots.register({ name: 'contextMenu.icon', key: workspacePaletteKey }, WorkspacePaletteIcon))
  let style, dialog, unregister, editingId, dismissEmoji, last, disposed = false
  function text(zh, en) {
    const snap = locale?.getSnapshot?.()
    return /^en/i.test(snap?.locale ?? snap?.active ?? snap?.language ?? document.documentElement?.lang ?? '') ? en : zh
  }
  const title = () => text('工作区外观', 'Workspace appearance')
  const enabled = s => s.workspaceColors === true || s.workspaceIcons === true
  function close() {
    dismissEmoji = null
    editingId = null
    dialog?.remove()
    dialog = null
  }
  // An old preset or a removed favorite stays assigned without occupying a slot.
  function unlistedEmoji() {
    const icon = last.workspaceAppearanceMap?.[editingId]?.icon
    return isWorkspaceEmoji(icon) && !workspaceEmojiChoices.includes(icon) && !last.workspaceEmojiSlots?.includes(icon) ? icon : ''
  }
  function updateSelection() {
    const value = last.workspaceAppearanceMap?.[editingId]
    for (const btn of dialog.querySelectorAll('[data-field]')) {
      btn.setAttribute('aria-pressed', String(value?.[btn.dataset.field] === btn.dataset.value))
    }
    const slots = last.workspaceEmojiSlots || []
    for (const btn of dialog.querySelectorAll('[data-custom-emoji]')) {
      const index = Number(btn.dataset.customEmoji)
      const emoji = slots[index] || ''
      const selected = !!emoji && value?.icon === emoji
      btn.textContent = emoji
      btn.setAttribute('aria-pressed', String(selected))
      const label = `${text('自定义 Emoji', 'Custom emoji')} ${index + 1}`
      btn.title = selected ? `${text('编辑', 'Edit')} ${label}` : label
      btn.setAttribute('aria-label', emoji ? `${btn.title} · ${emoji}` : btn.title)
    }
    const extra = dialog.querySelector('[data-current-emoji]')
    if (extra) extra.textContent = unlistedEmoji() ? ` ${value.icon}` : ''
    const custom = dialog.querySelector('input[type=color]')
    if (custom) {
      custom.value = value?.color || workspaceSwatches[0][0]
      custom.parentElement.dataset.selected = String(!!value?.color && !workspaceSwatches.some(([hex]) => hex === value.color))
      custom.parentElement.style.color = custom.value
    }
  }
  function open(id) {
    close()
    if (disposed || !enabled(last)) return
    editingId = id
    function set(field, value, slots) {
      if (field === 'icon') dismissEmoji?.(false)
      const map = normalizeWorkspaceAppearanceMap(settingsStore.getSnapshot().workspaceAppearanceMap)
      map[id] = { ...map[id], [field]: value }
      settingsStore.setWorkspaceAppearance(map, slots)
    }
    function add(parent, tag, label = '') {
      const el = document.createElement(tag)
      el.textContent = label
      parent.appendChild(el)
      return el
    }
    function button(parent, label, run) {
      const btn = add(parent, 'button', label)
      btn.type = 'button'
      btn.onclick = run
      return btn
    }
    function group(label, field) {
      const section = add(dialog, 'section')
      const heading = add(section, 'strong', label)
      if (field === 'icon') add(heading, 'span').dataset.currentEmoji = ''
      const reset = button(section, text('恢复默认', 'Reset'), () => set(field, undefined))
      reset.setAttribute('aria-label', `${reset.textContent} · ${label}`)
      const grid = add(dialog, 'div')
      grid.setAttribute('role', 'group')
      grid.setAttribute('aria-label', label)
      return grid
    }
    function option(grid, field, value, label) {
      const btn = button(grid, '', () => set(field, value))
      btn.dataset.field = field
      btn.dataset.value = value
      btn.title = label
      btn.setAttribute('aria-label', label)
      const mark = add(btn, 'i')
      mark.setAttribute('aria-hidden', 'true')
      return mark
    }
    dialog = add(document.body, 'dialog')
    dialog.className = 'tw-ws-picker'
    dialog.setAttribute('aria-label', title())
    const header = add(dialog, 'header')
    add(header, 'strong', title())
    const done = button(header, text('完成', 'Done'), close)
    if (last.workspaceIcons) {
      const grid = group(text('图标', 'Icon'), 'icon')
      grid.dataset.icons = ''
      for (const [key, [zh, en, path]] of Object.entries(workspaceGlyphs)) {
        const mark = option(grid, 'icon', key, text(zh, en))
        mark.style.borderRadius = '0'
        mark.style.mask = workspacePathMask(path)
      }
      const emojiGrid = add(dialog, 'div')
      emojiGrid.dataset.emoji = ''
      emojiGrid.setAttribute('role', 'group')
      emojiGrid.setAttribute('aria-label', 'Emoji')
      for (const emoji of workspaceEmojiChoices) {
        const btn = button(emojiGrid, emoji, () => set('icon', emoji))
        btn.dataset.field = 'icon'
        btn.dataset.value = emoji
      }
      const row = add(dialog, 'section')
      row.id = row.className = 'tw-ws-emoji-edit'
      row.hidden = true
      const input = add(row, 'input')
      input.type = 'text'
      input.autocomplete = 'off'
      input.placeholder = text('自定义 Emoji', 'Custom emoji')
      const edits = []
      let active
      function toggleEditor(edit) {
        if (active === edit) return dismissEmoji()
        dismissEmoji?.(false)
        const current = last.workspaceAppearanceMap?.[id]?.icon
        if (edit.textContent && edit.textContent !== current) return set('icon', edit.textContent)
        active = edit
        edit.setAttribute('aria-expanded', 'true')
        row.hidden = false
        clearSlot.hidden = !edit.textContent
        input.setAttribute('aria-label', edit.title)
        input.value = edit.textContent || unlistedEmoji()
        input.focus()
        input.select()
        dismissEmoji = (restoreFocus = true) => {
          active = null
          dismissEmoji = null
          row.hidden = true
          edit.setAttribute('aria-expanded', 'false')
          input.value = ''
          clearError()
          if (restoreFocus) edit.focus()
        }
      }
      for (let i = 0; i < workspaceEmojiSlotCount; i++) {
        const edit = button(emojiGrid, '', () => toggleEditor(edit))
        edit.dataset.customEmoji = String(i)
        edit.setAttribute('aria-controls', row.id)
        edit.setAttribute('aria-expanded', 'false')
        edits.push(edit)
      }
      function saveSlot(value) {
        const slots = [...(last.workspaceEmojiSlots || [])]
        slots[Number(active.dataset.customEmoji)] = value || ''
        set('icon', value, slots)
      }
      const clearSlot = button(row, text('清空', 'Clear'), () => {
        const edit = active
        saveSlot(undefined)
        edit.focus()
      })
      const applyEmoji = () => {
        const value = input.value.trim()
        if (!isWorkspaceEmoji(value)) {
          input.setAttribute('aria-invalid', 'true')
          error.textContent = text('请输入一个 Emoji', 'Enter one emoji')
          input.focus()
          return false
        }
        const preset = workspaceEmojiChoices.indexOf(value)
        const existing = edits.find(btn => btn.textContent === value)
        const selected = preset >= 0 ? emojiGrid.children[preset] : existing || active
        if (preset >= 0 || existing) set('icon', value)
        else saveSlot(value)
        selected.focus()
        return true
      }
      button(row, text('应用', 'Apply'), applyEmoji)
      done.onclick = () => {
        const pending = row.hidden ? '' : input.value.trim()
        if (pending && pending !== active.textContent && !applyEmoji()) return
        close()
      }
      const error = add(row, 'small')
      error.id = 'tw-ws-emoji-error'
      error.setAttribute('role', 'alert')
      input.setAttribute('aria-describedby', error.id)
      function clearError() { error.textContent = ''; input.setAttribute('aria-invalid', 'false') }
      input.oninput = clearError
      input.onkeydown = event => {
        if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); applyEmoji() }
      }
    }
    if (last.workspaceColors) {
      const grid = group(text('背景颜色', 'Background color'), 'color')
      for (const [color, zh, en] of workspaceSwatches) option(grid, 'color', color, text(zh, en)).style.color = color
      const wheel = add(grid, 'label')
      wheel.className = 'tw-ws-palette'
      add(wheel, 'i').setAttribute('aria-hidden', 'true')
      const custom = add(wheel, 'input')
      custom.type = 'color'
      custom.title = text('自定义背景颜色', 'Custom background color')
      custom.setAttribute('aria-label', custom.title)
      custom.onchange = () => set('color', custom.value)
    }
    dialog.oncancel = event => {
      if (!dismissEmoji) return close()
      event.preventDefault()
      dismissEmoji()
    }
    dialog.onclick = e => {
      if (e.target !== dialog) return
      const b = dialog.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close()
    }
    updateSelection()
    dialog.showModal()
  }
  // Older shells may not expose the context menu registry. Keep their regular
  // row click and right-click behavior intact; Alt+click opens only this picker.
  function shortcut(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return
    if (event.target?.closest?.('button,a,input')) return
    const row = event.target?.closest?.('[data-row-key^="workspace:"]')
    const id = row?.getAttribute('data-row-key')?.slice('workspace:'.length)
    if (!id) return
    event.preventDefault()
    event.stopPropagation()
    open(id)
  }
  function clear() {
    close()
    document.removeEventListener?.('click', shortcut, true)
    style?.remove()
    style = null
    if (typeof unregister === 'function') unregister()
    unregister = null
  }
  function sync() {
    const next = settingsStore.getSnapshot()
    const flagsChanged = last?.workspaceColors !== next.workspaceColors || last?.workspaceIcons !== next.workspaceIcons
    const appearanceChanged = flagsChanged || last?.workspaceAppearanceMap !== next.workspaceAppearanceMap
    if (!appearanceChanged && last?.workspaceEmojiSlots === next.workspaceEmojiSlots) return
    // Do not let a stale editor replace a favorite updated by another window.
    if (dismissEmoji && (last.workspaceAppearanceMap?.[editingId]?.icon !== next.workspaceAppearanceMap?.[editingId]?.icon ||
        JSON.stringify(last.workspaceEmojiSlots) !== JSON.stringify(next.workspaceEmojiSlots))) dismissEmoji()
    last = next
    if (!enabled(next)) return clear()
    if (flagsChanged) close()
    if (!style) {
      style = document.createElement('style')
      document.head.appendChild(style)
      document.addEventListener?.('click', shortcut, true)
      try {
        const register = sub => sub.contextMenus.register({
          id: 'tweakeroo.workspace-appearance', target: 'workspace', order: 150,
          resolve: ({ workspaceId }) => !workspaceId || disposed || !enabled(last) ? [] : [{
            id: 'tweakeroo-appearance', label: title(), icon: { key: workspacePaletteKey }, run: () => open(workspaceId),
          }],
        })
        // The workspace package can provide contextMenus after client setup.
        if (typeof ctx.inject === 'function') unregister = ctx.inject(['contextMenus'], register)
        else {
          const contextMenus = serviceOf(ctx, 'contextMenus')
          if (contextMenus?.register) unregister = register({ contextMenus })
        }
      } catch (error) { console.warn('[dsh-tweakeroo] workspace appearance menu:', error) }
    }
    if (appearanceChanged) style.textContent = workspacePickerCss + '\n' + workspaceAppearanceCss(next)
    if (dialog) updateSelection()
  }
  const unsubscribe = settingsStore.subscribe(sync)
  sync()
  return () => {
    if (disposed) return
    disposed = true
    unsubscribe()
    clear()
    releaseIcon?.()
  }
}
