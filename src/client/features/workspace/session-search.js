import { localPluginRequest, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'
import { currentRowSessionId } from './sort.js'
import { createSearchJump } from './search-jump.js'

const HISTORY_FIELD = '[data-sidebar-workspace-header] input[type="text"][maxlength]'
const HISTORY_CSS = `
[data-sidebar-list-area][data-twk-history-active] > :not([data-twk-history]) {display:none!important}
[data-twk-history] {min-width:0;width:100%;box-sizing:border-box;padding:0 4px 10px;font-size:13px;line-height:1.45;color:var(--dsw-alias-label-primary,inherit);--hover:var(--dsw-alias-interactive-bg-hover,#8882);--accent:var(--ds-accent-primary,#4d6bfe)}
[data-twk-history] button {display:block;background:none;border:0;margin:0;box-sizing:border-box;border-radius:8px;cursor:pointer;font:inherit;color:inherit;text-align:start;padding:6px 8px;min-height:30px;min-width:0;max-width:100%}
[data-twk-history] button:enabled:hover {background:var(--hover)}
[data-twk-history] button:focus-visible {outline:2px solid var(--accent);outline-offset:-2px}
[data-twk-history] button:disabled {opacity:.72;cursor:default}
[data-twk-history] nav {display:flex;gap:2px;flex-wrap:wrap;padding:4px 0 7px}
[data-twk-history] nav button {font-size:12px;padding:4px 7px;border-radius:12px}
[data-twk-history] button[aria-pressed=true] {background:color-mix(in srgb,var(--accent) 13%,transparent);color:var(--dsw-alias-label-primary,inherit);font-weight:600}
[data-twk-history] section {padding:4px 0;border-top:1px solid var(--dsw-alias-border-l2,#8882)}
[data-twk-history] header {display:flex;align-items:center;gap:2px}
[data-twk-history] header button:first-child {flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;font-weight:550}
[data-twk-history] header button[aria-expanded] {font-size:12px;white-space:nowrap;flex-shrink:0}
[data-twk-history] [data-hit] {width:100%;overflow-wrap:anywhere}
[data-twk-history] [data-hit] span {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;white-space:normal}
[data-twk-history] small,[data-twk-history] [role=status] {font-size:12px;color:var(--dsw-alias-label-secondary,inherit)}
[data-twk-history] small {margin-inline-end:7px}
[data-twk-history] [role=status]:not(:empty) {padding:8px}
[data-twk-history] mark {background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--accent)) 25%,transparent);color:inherit;border-radius:3px}
@keyframes twk-history-in {from{opacity:0;transform:translateY(3px)}}
@media(prefers-reduced-motion:no-preference){[data-twk-history] section {animation:twk-history-in 140ms ease-out} [data-twk-history] button {transition:background-color 120ms ease}}
@media(pointer:coarse){[data-twk-history] button{min-height:44px}}
`

export async function requestSessionSearch(body, signal, onProgress) {
  const payload = onProgress ? { ...body, streamFormat: 'ndjson' } : body
  const data = await localPluginRequest('/plugins/tweakeroo/session-search', payload, t('demo.locale') === 'en', signal, onProgress)
  if (!data.ok) throw new Error(data.error || t('history.error'))
  return data
}

function sameSearchOptions(a, b) {
  if (a === b) return true
  if (!a || !b) return false
  return a.enabled === b.enabled && a.includeUser === b.includeUser &&
    a.includeAssistant === b.includeAssistant && a.includeTools === b.includeTools &&
    a.includeArchived === b.includeArchived && a.highlight === b.highlight &&
    a.currentWorkspace === b.currentWorkspace
}

export function historyFailureKey(error) {
  if (error?.status === 401) return 'auth'
  if (error?.status === 403) return 'localOnly'
  return error?.status === 404 || error?.status === 405 ? 'notLoaded' : 'error'
}

export function historyQuery(ctx, options, query, mode) {
  const { includeUser, includeAssistant, includeTools, includeArchived } = options
  const body = { action: 'search', query, mode, includeUser, includeAssistant, includeTools, includeArchived }
  if (options.currentWorkspace) {
    const current = currentRowSessionId(serviceOf(ctx, 'sessions')?.list?.getSnapshot?.())
    const rows = serviceOf(ctx, 'workspaces')?.list?.getSnapshot?.()?.items
    body.workspaceId = current && rows?.find(row => row.sessionIds?.includes(current))?.workspaceId
    if (!body.workspaceId) return null
  }
  return body
}

// No HTML interpolation: snippets are arbitrary user or model output.
function appendHistoryText(parent, text, query) {
  if (!query) { parent.append(text); return }
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  let from = 0
  for (const match of text.matchAll(pattern)) {
    const mark = parent.ownerDocument.createElement('mark')
    mark.textContent = match[0]
    parent.append(text.slice(from, match.index), mark)
    from = match.index + match[0].length
  }
  parent.append(text.slice(from))
}

// Mount only after the Host confirms that the legacy search endpoint exists.
export function bindSessionSearch(ctx, store, availability, options) {
  let dispose
  function syncAvailability() {
    if (availability.getSnapshot()) {
      dispose ??= installSessionSearch(ctx, store, options)
    } else {
      dispose?.()
      dispose = undefined
    }
  }
  const unsubscribe = availability.subscribe(syncAvailability)
  syncAvailability()
  return () => { unsubscribe(); dispose?.() }
}

export function installSessionSearch(ctx, store, {
  doc = globalThis.document, request = requestSessionSearch, createJump = createSearchJump, delay = 180,
  page = doc?.defaultView?.location,
} = {}) {
  if (!doc?.head || !doc.addEventListener || !store?.subscribe) return () => {}
  let options, enabled = false, focus, style, jump
  const win = doc.defaultView
  // Desktop proxies dsh-app://app requests to its own Host. Do not allow an HTTP host named app.
  const desktop = page?.protocol === 'dsh-app:' && page.host === 'app'
  const loopback = (page?.protocol === 'http:' || page?.protocol === 'https:') &&
    ['localhost', '127.0.0.1', '[::1]'].includes(page.hostname)
  if (!desktop && !loopback) return () => {}
  const label = key => t('history.' + key)
  function node(tag, text) {
    const el = doc.createElement(tag)
    if (text) el.textContent = text
    return el
  }
  function button(text, click) {
    const el = node('button', text)
    el.type = 'button'
    el.addEventListener('click', click)
    return el
  }
  function end() {
    focus?.dispose()
    focus = null
  }
  function attach(input) {
    if (!input?.matches?.(HISTORY_FIELD) || focus?.input === input) return
    const header = input.closest('[data-sidebar-workspace-header]')
    end()
    let area, query = '', mode = 'all', timer, active, composing = false, scope
    const panel = node('div'), nav = node('nav'), list = node('div'), status = node('div')
    panel.setAttribute('data-twk-history', '')
    panel.setAttribute('aria-label', label('name'))
    status.setAttribute('role', 'status')
    panel.append(nav, list, status)
    const filters = ['all', 'title', 'user', 'assistant', 'image']
    if (options.includeTools) filters.push('tool')
    for (const key of filters) {
      const chip = button(label(key), () => {
        mode = key
        search(true)
        // Native outside-click detection blurs the input in the same event.
        queueMicrotask(() => { if (focus?.input === input) input.focus({ preventScroll: true }) })
      })
      chip.dataset.mode = key
      nav.append(chip)
    }
    const dismiss = () => {
      // DSH owns the controlled value, input focus, native clear button and Escape handler.
      input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      if (focus?.input === input) end()
    }
    function go(group, hit) {
      if (group.archived) return
      const token = active
      const target = { ...hit, sessionId: group.sessionId, query, highlight: options.highlight }
      Promise.resolve().then(() => jump.open(target)).then(opened => {
        if (opened === false) throw new Error('Navigation unavailable')
        if (token === active) dismiss()
      }).catch(() => { if (token === active) status.textContent = label('jumpError') })
    }
    function renderGroup(group, expanded = false) {
      const block = node('section'), head = node('header')
      const hits = group.hits.filter(hit => hit.role !== 'title')
      const title = button('', () => go(group, hits[0] || { role: 'title' }))
      title.title = group.title || label('untitled')
      title.disabled = group.archived
      appendHistoryText(title, title.title, options.highlight && query)
      head.append(title)
      if (group.archived) head.append(node('small', label('archived')))
      block.append(head)
      if (hits.length > 1 || group.hasMore) {
        const toggle = button(`${expanded ? '▴' : '▾'} ${group.total}`, () => {
          const replacement = renderGroup(group, !expanded)
          block.replaceWith(replacement)
          replacement.querySelector('[aria-expanded]')?.focus({ preventScroll: true })
        })
        toggle.setAttribute('aria-label', t('history.matches', { n: group.total }))
        toggle.setAttribute('aria-expanded', String(expanded))
        head.append(toggle)
      }
      for (const hit of expanded ? hits : hits.slice(0, 1)) {
        const line = button('', () => go(group, hit))
        line.setAttribute('data-hit', '')
        line.disabled = group.archived
        const snippet = node('span')
        snippet.append(node('small', label(hit.hasImage ? 'image' : hit.role)))
        appendHistoryText(snippet, hit.snippet, options.highlight && query)
        line.append(snippet)
        block.append(line)
      }
      if (expanded && group.hasMore) {
        const more = button(label('more'), () => load({ sessionId: group.sessionId, hitOffset: group.nextHitOffset }, more, page => {
          const next = page.groups[0]
          if (!next) { more.remove(); return }
          const replacement = renderGroup({ ...next, hits: group.hits.concat(next.hits) }, true)
          block.replaceWith(replacement)
          replacement.querySelectorAll('[data-hit]')[hits.length]?.focus({ preventScroll: true })
        }))
        block.append(more)
      }
      return block
    }
    function appendPage(page) {
      for (const group of page.groups) list.append(renderGroup(group))
      if (page.hasMore) {
        const more = button(label('more'), () => load({ offset: page.nextOffset }, more, next => {
          more.remove()
          appendPage(next)
        }))
        list.append(more)
      }
      if (!list.childElementCount && !page.partial) status.textContent = label('empty')
    }
    async function load(extra, trigger, apply) {
      const token = active
      if (trigger) trigger.disabled = true
      try {
        if (!trigger) scope = historyQuery(ctx, options, query, mode)
        if (!scope) { status.textContent = label('noWorkspace'); return }
        let streamed = 0
        const stream = !extra?.sessionId
        const onProgress = stream ? progress => {
          if (token !== active || !progress?.group) return
          if (streamed === 0 && trigger) trigger.remove()
          streamed++
          list.append(renderGroup(progress.group))
        } : undefined
        const page = await request({ ...scope, ...extra }, token.signal, onProgress)
        if (token !== active) return
        status.textContent = page.partial ? label('partial') : ''
        apply(streamed > 0 ? { ...page, groups: [] } : page)
      } catch (error) {
        if (token !== active) return
        // Native search has no workspace restriction or role filters.
        const fallback = !trigger && !options.currentWorkspace && mode === 'all'
        status.textContent = label(historyFailureKey(error)) + (fallback ? ' · ' + label('native') : '')
        if (fallback) area.removeAttribute('data-twk-history-active')
      } finally { if (trigger) trigger.disabled = false }
    }
    function cancel() {
      clearTimeout(timer)
      active?.abort()
      active = null
    }
    function search(immediate = false) {
      cancel()
      query = input.value.replace(/\s+/gu, ' ').trim()
      list.replaceChildren()
      if (!area || !query || composing) {
        panel.remove()
        area?.removeAttribute('data-twk-history-active')
        return
      }
      for (const chip of nav.children) chip.setAttribute('aria-pressed', String(chip.dataset.mode === mode))
      active = new AbortController()
      status.textContent = label('busy')
      if (!panel.isConnected) area.prepend(panel)
      area.setAttribute('data-twk-history-active', '')
      area.scrollTop = 0
      timer = setTimeout(() => load({}, null, appendPage), immediate ? 0 : delay)
    }
    const edit = event => { composing = event.isComposing === true; search() }
    const keydown = event => {
      if (composing || event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        if (event.target !== input) dismiss()
        else end()
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) || !query) return
      const rows = [...list.querySelectorAll('button:enabled')]
      if (!rows.length) return
      if (event.key === 'Enter') {
        if (event.target === input) { event.preventDefault(); rows[0].click() }
        return
      }
      event.preventDefault()
      const i = rows.indexOf(event.target)
      const next = event.key === 'ArrowDown' ? Math.min(i + 1, rows.length - 1) : i - 1
      ;(rows[next] || input).focus()
    }
    const outside = event => {
      if (!header.contains(event.target) && !area?.contains(event.target) && query) dismiss()
    }
    // React can replace the list in two commits. Keep the input, filter and IME state alive.
    const listObserver = new win.MutationObserver(() => {
      if (active && panel.parentNode !== area) area.prepend(panel)
    })
    function bindList() {
      if (area?.isConnected) return
      listObserver.disconnect()
      area?.removeAttribute('data-twk-history-active')
      area = header.parentElement?.querySelector(':scope > [data-sidebar-list-area]')
      if (area) listObserver.observe(area, { childList: true })
      search()
    }
    const observer = new win.MutationObserver(() => {
      if (!input.isConnected || input.tabIndex < 0) { end(); return }
      bindList()
    })
    observer.observe(input, { attributes: true, attributeFilter: ['tabindex'] })
    // Only watch ancestor edges. Streaming tokens in the conversation never trigger this observer.
    for (let owner = input.parentElement; owner; owner = owner.parentElement) observer.observe(owner, { childList: true })
    input.addEventListener('input', edit)
    input.addEventListener('compositionend', edit)
    input.addEventListener('keydown', keydown)
    panel.addEventListener('keydown', keydown)
    doc.addEventListener('pointerdown', outside, true)
    focus = { input, dispose() {
      cancel()
      observer.disconnect()
      listObserver.disconnect()
      input.removeEventListener('input', edit)
      input.removeEventListener('compositionend', edit)
      input.removeEventListener('keydown', keydown)
      panel.removeEventListener('keydown', keydown)
      doc.removeEventListener('pointerdown', outside, true)
      panel.remove()
      area?.removeAttribute('data-twk-history-active')
    } }
    bindList()
  }
  const discover = event => attach(event.target)
  function disable() {
    if (!enabled) return
    enabled = false
    doc.removeEventListener('focusin', discover, true)
    doc.removeEventListener('input', discover, true)
    end()
    jump.dispose()
    style.remove()
  }
  function sync() {
    const next = store.getSnapshot()?.sessionSearch
    if (sameSearchOptions(next, options)) return
    options = next
    const input = focus?.input || doc.activeElement
    disable()
    if (!options?.enabled || !win?.MutationObserver) return
    enabled = true
    style = node('style', HISTORY_CSS)
    doc.head.append(style)
    jump = createJump(ctx)
    doc.addEventListener('focusin', discover, true)
    doc.addEventListener('input', discover, true)
    attach(input)
  }
  const unsub = store.subscribe(sync)
  sync()
  return () => { unsub?.(); disable() }
}
