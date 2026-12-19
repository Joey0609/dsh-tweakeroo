import { serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

const findConversation = '[data-conversation-content][data-conversation-session]:not([data-conversation-variant="embedded"])'
const findCss = `
::highlight(tw-find-all){background:#ffe28c;color:#342500}
::highlight(tw-find-current){background:#ffad42;color:#261500}
.tw-find{position:fixed;z-index:1050;display:flex;align-items:center;gap:3px;box-sizing:border-box;padding:5px 6px 5px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,Canvas));color:var(--dsw-alias-label-primary,CanvasText);box-shadow:var(--dsw-elevation-prominent,0 4px 18px #0002);font:13px/1.5 system-ui}
.tw-find input{flex:1;min-width:0;background:none;border:0;outline:none;font:inherit;color:inherit;padding:3px 0}
.tw-find:focus-within{border-color:var(--dsw-alias-border-l3,Highlight)}
.tw-find output{font-variant-numeric:tabular-nums;font-size:12px;padding-inline:5px;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.tw-find output[data-empty=true]{color:var(--dsw-alias-state-error-primary,#cd4242)}
.tw-find button{display:grid;place-items:center;background:none;border:none;border-radius:7px;width:28px;height:28px;padding:0;cursor:pointer;color:inherit;transition:background .15s}
.tw-find button:disabled{opacity:.35;cursor:default}
.tw-find button:enabled:hover{background:var(--dsw-alias-interactive-bg-hover,#8882)}
@media(prefers-reduced-motion:no-preference){.tw-find{animation:tw-find-in .15s ease-out}}
@keyframes tw-find-in{from{opacity:0;transform:translateY(-5px)}}`

export function sessionFindShortcut(event) {
  return !event.defaultPrevented && !event.isComposing && !event.shiftKey && !event.altKey &&
    (event.ctrlKey === true || event.metaKey === true) && (event.code === 'KeyF' || event.key?.toLowerCase() === 'f')
}

// Search rendered text across inline Markdown boundaries, never across two messages.
export function sessionFindMatches(parts, query) {
  if (!query || !parts.length) return []
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  const text = parts.map(node => node.data).join('')
  const hits = []
  let cursor = 0, base = 0
  for (const match of text.matchAll(pattern)) {
    while (base + parts[cursor].data.length <= match.index) base += parts[cursor++].data.length
    const start = parts[cursor], from = match.index - base
    const end = match.index + match[0].length
    while (base + parts[cursor].data.length < end) base += parts[cursor++].data.length
    hits.push({ start, from, end: parts[cursor], to: end - base })
  }
  return hits
}

function collectSessionRanges(root, query) {
  const doc = root.ownerDocument, ranges = []
  if (!query) return ranges
  const EXCLUDE = 'script,style,textarea,button,[hidden],[aria-hidden="true"],[inert]'
  for (const row of root.querySelectorAll('[data-chat-node-key]')) {
    if (row.closest('[data-conversation-content]') !== root || row.closest('[data-turn-process-hidden],[hidden]')) continue
    const walker = doc.createTreeWalker(row, 5, {
      acceptNode(node) {
        if (node.nodeType === 1) {
          if (node === row) return 3
          if (node.hasAttribute('data-chat-node-key') || node.matches?.(EXCLUDE)) return 2
          return 3
        }
        if (!node.data) return 3
        const parent = node.parentElement
        if (parent?.checkVisibility && !parent.checkVisibility({ visibilityProperty: true })) return 3
        return 1
      },
    })
    const parts = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node)
    for (const hit of sessionFindMatches(parts, query)) {
      const range = doc.createRange()
      range.setStart(hit.start, hit.from)
      range.setEnd(hit.end, hit.to)
      ranges.push(range)
    }
  }
  return ranges
}

export function installSessionFind(ctx, store, doc = globalThis.document) {
  const win = doc?.defaultView
  if (!win?.CSS?.highlights || !win.Highlight || !doc.head) return () => {}
  let current, enabled = false
  function show(root) {
    const sessionId = root.dataset.conversationSession
    const previous = doc.activeElement
    const en = t('demo.locale') === 'en'
    const label = (zh, english) => en ? english : zh
    const style = doc.createElement('style')
    style.textContent = findCss
    doc.head.append(style)
    const bar = doc.createElement('div')
    bar.className = 'tw-find'
    bar.setAttribute('role', 'search')
    const input = doc.createElement('input')
    input.placeholder = label('在此会话中查找', 'Find in conversation')
    input.setAttribute('aria-label', input.placeholder)
    input.spellcheck = false
    input.autocomplete = 'off'
    input.maxLength = 256
    const count = doc.createElement('output')
    count.setAttribute('aria-live', 'polite')
    bar.append(input, count)
    function button(title, path, action) {
      const node = doc.createElement('button')
      node.type = 'button'
      node.title = title
      node.setAttribute('aria-label', title)
      node.innerHTML = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
      node.onclick = action
      bar.append(node)
      return node
    }
    const up = button(label('上一个', 'Previous') + ' (Shift+Enter)', 'M3 10l5-5 5 5', () => move(-1))
    const down = button(label('下一个', 'Next') + ' (Enter)', 'M3 6l5 5 5-5', () => move(1))
    button(label('关闭', 'Close') + ' (Esc)', 'M4 4l8 8M4 12l8-8', () => close(true))
    doc.body.append(bar)
    const registry = win.CSS.highlights
    const all = new win.Highlight(), active = new win.Highlight()
    active.priority = 1
    registry.set('tw-find-all', all)
    registry.set('tw-find-current', active)
    let hits = [], index = 0, query = '', timer, editTimer, loading = false, partial = false, closed = false
    const session = serviceOf(ctx, 'sessions')?.binding?.(sessionId)?.session
    function position() {
      if (!root.isConnected || root.dataset.conversationSession !== sessionId || !root.getClientRects().length) return close(false)
      const rect = root.getBoundingClientRect()
      const width = Math.min(360, rect.width - 24, win.innerWidth - 24)
      bar.style.width = `${width}px`
      bar.style.left = `${Math.max(12, Math.min(rect.right, win.innerWidth) - width - 12)}px`
      bar.style.top = `${Math.max(8, rect.top + 8)}px`
    }
    function paint(scroll) {
      active.clear()
      up.disabled = down.disabled = !hits.length
      count.dataset.empty = String(!!query && !hits.length && !loading)
      count.textContent = !query ? '' : `${hits.length ? index + 1 : 0}/${hits.length}${loading ? ' …' : partial ? ' *' : ''}`
      count.title = partial ? label('部分历史未加载', 'Some history could not be loaded') : ''
      const range = hits[index]
      if (!range) return
      active.add(range)
      if (!scroll) return
      const parent = range.startContainer.parentElement
      parent?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      for (let el = parent; el && root.contains(el); el = el.parentElement) {
        const rect = range.getBoundingClientRect(), viewport = el.getBoundingClientRect()
        const css = win.getComputedStyle(el)
        if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(css.overflowY)) el.scrollTop += rect.top - viewport.top + (rect.height - el.clientHeight) / 2
        if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(css.overflowX)) el.scrollLeft += rect.left - viewport.left + (rect.width - el.clientWidth) / 2
      }
    }
    function scan(reset) {
      clearTimeout(timer); timer = undefined
      if (closed) return
      const before = hits[index]
      query = input.value
      hits = collectSessionRanges(root, query)
      const retained = !reset && before ? hits.findIndex(r => r.startContainer === before.startContainer && r.startOffset === before.startOffset) : -1
      index = retained >= 0 ? retained : 0
      all.clear()
      for (const range of hits) all.add(range)
      paint(reset || (!before && hits.length))
    }
    async function edit() {
      clearTimeout(editTimer); editTimer = undefined
      scan(true)
      // Only page back after a non-empty query, through the active session's own binding.
      if (!query || loading || !session?.loadThrough || !session.getSnapshot?.().hasMore) return
      loading = true; paint(false)
      try {
        await session.loadThrough(0)
        partial = !!session.getSnapshot().hasMore
      } catch { partial = true }
      finally { loading = false; if (!closed && input.value === query) scan(false) }
    }
    function move(step) {
      input.focus({ preventScroll: true })
      if (input.value !== query) { void edit(); if (step > 0) return }
      if (timer) scan(false)
      if (!hits.length) return
      index = (index + step + hits.length) % hits.length
      paint(true)
    }
    const changes = new win.MutationObserver(() => {
      if (root.dataset.conversationSession !== sessionId) return close(false)
      if (query && !timer && !editTimer && input.value === query) timer = setTimeout(() => scan(false), 180)
    })
    changes.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-conversation-session', 'data-turn-process-hidden', 'hidden', 'aria-hidden'] })
    const resize = new win.ResizeObserver(position)
    resize.observe(root)
    win.addEventListener('resize', position)
    input.oninput = event => {
      clearTimeout(timer); timer = undefined
      clearTimeout(editTimer); editTimer = undefined
      if (!event.isComposing) editTimer = setTimeout(edit, 100)
    }
    input.oncompositionend = () => { clearTimeout(editTimer); editTimer = setTimeout(edit, 100) }
    function close(restore) {
      if (closed) return
      closed = true
      clearTimeout(timer)
      clearTimeout(editTimer)
      changes.disconnect(); resize.disconnect()
      win.removeEventListener('resize', position)
      registry.delete('tw-find-all'); registry.delete('tw-find-current')
      bar.remove(); style.remove(); current = null
      if (restore && previous?.isConnected) previous.focus({ preventScroll: true })
    }
    current = { bar, root, input, close, move }
    position()
    const selection = win.getSelection?.()
    if (selection && root.contains(selection.anchorNode) && !selection.isCollapsed) input.value = selection.toString().slice(0, 256)
    input.focus(); input.select()
    if (input.value) void edit()
  }
  function keydown(event) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
    const target = event.target
    const inBar = current?.bar.contains(target)
    if (!inBar && target?.closest?.('[data-sidebar-right-tab],[data-document-preview],.xterm,[role="dialog"],dialog,[data-conversation-variant="embedded"]')) return
    if (sessionFindShortcut(event)) {
      const root = target?.closest?.(findConversation) ?? [...doc.querySelectorAll(findConversation)].find(el => el.getClientRects().length && !el.closest('[hidden],[inert]'))
      if (!root || (!inBar && target !== doc.body && !root.contains(target) && target?.closest?.('input,textarea,[contenteditable="true"]'))) return
      event.preventDefault(); event.stopPropagation()
      if (current?.root !== root) { current?.close(false); show(root) }
      else { current.input.focus(); current.input.select() }
    } else if (current && event.key === 'Escape' && (inBar || current.root.contains(target) || target === doc.body)) {
      event.preventDefault(); event.stopPropagation(); current.close(inBar)
    } else if (inBar && target === current.input && event.key === 'Enter') {
      event.preventDefault(); event.stopPropagation(); current.move(event.shiftKey ? -1 : 1)
    }
  }
  function disable() {
    doc.removeEventListener('keydown', keydown, true)
    current?.close(false)
    enabled = false
  }
  function sync() {
    const next = store.getSnapshot().sessionFind === true
    if (next === enabled) return
    if (!next) return disable()
    enabled = true
    doc.addEventListener('keydown', keydown, true)
  }
  const unsubscribe = store.subscribe(sync)
  sync()
  return () => { unsubscribe(); disable() }
}
