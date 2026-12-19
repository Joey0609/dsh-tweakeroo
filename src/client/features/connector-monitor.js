import { localPluginRequest, serviceOf } from '../core/services.js'
import { t, useLocaleRevision } from '../core/i18n.js'

const connectorLabels = {
  connected: ['已连接', 'Connected', 'ok'],
  connecting: ['连接中', 'Connecting', 'busy'],
  reconnecting: ['重连中', 'Reconnecting', 'busy'],
  failed: ['连接失败', 'Failed', 'error'],
  'waiting-authorization': ['等待授权', 'Awaiting authorization', 'wait'],
  'waiting-credentials': ['等待凭据', 'Awaiting credentials', 'wait'],
  closed: ['已关闭', 'Closed', 'idle'],
  disabled: ['已停用', 'Disabled', 'idle'],
  unknown: ['状态未知', 'Unknown', 'idle'],
}

export function connectorSummary(value, en) {
  const label = connectorLabels[value?.state] ?? connectorLabels.unknown
  const parts = [label[en ? 1 : 0]]
  if (value?.connectedAt) parts.push(new Date(value.connectedAt).toLocaleString())
  if (value?.toolCount != null) parts.push(`${value.toolCount} ${en ? 'tools' : '个工具'}`)
  if (value?.maxAttempts) parts.push(`${value.attempt}/${value.maxAttempts}`)
  if (value?.error) parts.push(value.error)
  return parts.join(' · ')
}

const connectorCss = `
.tw-mcp {display:inline-flex;align-items:center;gap:3px;margin-inline-end:6px;position:relative;z-index:1;color:var(--dsw-alias-label-secondary)}
.tw-mcp [data-tone]{display:grid;place-items:center;width:18px;height:28px;cursor:help;transition:color .18s}
.tw-mcp [data-tone]::before{content:'';width:8px;height:8px;border-radius:50%;background:currentColor}
.tw-mcp [data-tone=idle]{color:var(--dsw-alias-label-tertiary,#9399a3)}
.tw-mcp [data-tone=ok]{color:var(--dsw-alias-state-success-primary,#15945e)}
.tw-mcp [data-tone=busy],.tw-mcp [data-tone=wait]{color:var(--dsw-alias-state-warning-primary,#c17e12)}
.tw-mcp [data-tone=error],.tw-mcp-log [data-failed=true]{color:var(--dsw-alias-state-error-primary,#df4848)}
.tw-mcp button,.tw-mcp-log button{display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:28px;border:none;background:none;color:inherit;font-size:13px;border-radius:7px;cursor:pointer;transition:background .15s}
.tw-mcp button:hover,.tw-mcp-log button:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}
.tw-mcp-log{position:fixed;inset:0;margin:auto;padding:0;width:min(680px,94vw);max-height:85vh;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:var(--dsw-elevation-prominent)}
.tw-mcp-log::backdrop{background:rgba(0,0,0,.32)}
.tw-mcp-log header{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:12px;font-size:14px}
.tw-mcp-log strong{flex:1;min-width:100px;overflow-wrap:anywhere}
.tw-mcp-log pre{height:min(50vh,360px);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;margin:0;padding:16px;font:13px/1.75 Consolas,monospace;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
@media(prefers-reduced-motion:no-preference){.tw-mcp [data-tone=busy]{animation:tw-mcp-pulse 1s infinite alternate}.tw-mcp-log[open]{animation:tw-mcp-enter .16s ease-out}}
@keyframes tw-mcp-pulse{to{opacity:.45}}@keyframes tw-mcp-enter{from{opacity:0;transform:translateY(5px)}}`

// No row slot is published. Limit the DOM adapter to the mounted Connectors list.
function mountConnectorMonitor(root, en) {
  const doc = root.ownerDocument
  const text = (zh, english) => en ? english : zh
  function add(parent, tag, content) {
    const node = doc.createElement(tag)
    if (content) node.textContent = content
    parent.append(node)
    return node
  }
  function button(parent, title, click) {
    const node = add(parent, 'button', title)
    node.type = 'button'
    node.onclick = click
    return node
  }
  function terminalIcon(parent) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.innerHTML = '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M7 9l3 3-3 3m6 0h4"/>'
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': true })) svg.setAttribute(key, value)
    parent.replaceChildren(svg)
  }
  const style = add(doc.head, 'style', connectorCss)
  const controls = new Map()
  let dialog, timer, request, stopped = false, servers = {}, failure = ''
  const logTitle = text('运行日志', 'Runtime logs')
  function open(name) {
    const box = add(doc.body, 'dialog')
    box.className = 'tw-mcp-log'
    box.setAttribute('aria-label', `${name} · ${logTitle}`)
    const header = add(box, 'header')
    add(header, 'strong', `${name} · ${logTitle}`)
    const resume = text('继续滚动', 'Resume'), pause = text('暂停滚动', 'Pause scroll')
    const follow = button(header, pause, () => {
      view.follow = !view.follow
      follow.textContent = view.follow ? pause : resume
      if (view.follow) pre.scrollTop = pre.scrollHeight
    })
    const copy = button(header, text('复制', 'Copy'), async () => {
      try {
        await doc.defaultView.navigator.clipboard.writeText(pre.textContent)
        copy.textContent = text('已复制', 'Copied')
      } catch { copy.textContent = text('复制失败', 'Copy failed') }
      setTimeout(() => { copy.textContent = text('复制', 'Copy') }, 1400)
    })
    const clear = button(header, text('清空', 'Clear'), () => poll(true))
    button(header, text('关闭', 'Close'), () => box.close())
    copy.disabled = clear.disabled = true
    const pre = add(box, 'pre', text('加载中…', 'Loading…'))
    pre.tabIndex = 0
    const view = dialog = { name, box, pre, copy, clear, follow: true }
    box.onclick = event => {
      if (event.target !== box) return
      const rect = box.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) box.close()
    }
    box.onclose = () => { box.remove(); if (dialog === view) dialog = null }
    box.showModal()
    poll()
  }
  function renderLog(view, lines) {
    const { pre, copy, clear } = view
    copy.disabled = clear.disabled = !lines.length
    const rows = lines.map(item => {
      const failed = item.failed || item.state === 'failed' || !!item.error
      const detail = item.tool ? `${item.tool} · ${failed ? text('调用失败', 'Failed') : text('调用成功', 'Succeeded')}` : connectorSummary(item, en)
      return { failed, line: `[${new Date(item.time).toLocaleTimeString()}] ${failed ? 'ERROR' : 'INFO '}  ${detail}\n` }
    })
    const empty = failure || text('暂无日志', 'No logs')
    if (pre.textContent === (rows.map(row => row.line).join('') || empty)) return
    const top = pre.scrollTop
    pre.replaceChildren()
    if (!rows.length) pre.textContent = empty
    for (const { failed, line } of rows) add(pre, 'span', line).dataset.failed = String(failed)
    pre.scrollTop = view.follow ? pre.scrollHeight : top
  }
  function refresh() {
    for (const [row, entry] of controls) {
      if (!root.contains(row) || !row.contains(entry.node) || entry.name !== (row.dataset.customServer ?? row.dataset.connector)) {
        entry.node.remove(); controls.delete(row)
      }
    }
    for (const row of root.querySelectorAll('li[data-custom-server],li[data-connector]')) {
      const name = row.dataset.customServer ?? row.dataset.connector
      const actions = row.lastElementChild
      const toggle = actions?.querySelector('[role="switch"],input[type="checkbox"],[aria-checked]')
      if (!name || !actions) continue
      if (row.hasAttribute('data-connector') && !toggle) {
        controls.get(row)?.node.remove(); controls.delete(row); continue
      }
      if (!controls.has(row)) {
        const node = doc.createElement('span')
        node.className = 'tw-mcp'
        const badge = add(node, 'span')
        badge.setAttribute('role', 'img')
        badge.tabIndex = 0
        const show = button(node, '', () => open(name))
        show.title = `${name} · ${logTitle}`
        show.setAttribute('aria-label', show.title)
        terminalIcon(show)
        actions.prepend(node)
        controls.set(row, { name, node, badge })
      }
      const { badge } = controls.get(row)
      const off = toggle?.getAttribute('aria-checked') === 'false' || toggle?.checked === false
      const value = Object.hasOwn(servers, name) ? servers[name] : { state: off ? 'disabled' : 'unknown' }
      const label = connectorLabels[value.state] ?? connectorLabels.unknown
      const title = failure || connectorSummary(value, en)
      if (badge.title !== title) {
        badge.title = title
        badge.setAttribute('aria-label', title)
        badge.dataset.tone = label[2]
      }
    }
  }
  async function poll(clear = false) {
    if (stopped) return
    clearTimeout(timer)
    if (doc.hidden && !clear && !dialog) return
    request?.abort()
    const current = request = new AbortController()
    const view = dialog
    try {
      const data = await localPluginRequest('/plugins/tweakeroo/connector-monitor', { name: view?.name, clear }, en, current.signal)
      if (current.signal.aborted) return
      if (!data.ok || !data.enabled) throw new Error(data.error || text('监控尚未启用', 'Monitor inactive'))
      servers = data.servers
      failure = ''
      if (view && dialog === view) renderLog(view, data.lines)
    } catch (error) {
      if (current.signal.aborted) return
      failure = error.message
      servers = {}
      if (view && dialog === view) renderLog(view, [])
    }
    refresh()
    if (!doc.hidden || dialog) {
      timer = setTimeout(poll, failure ? 4000 : (dialog ? 1000 : 3000))
    }
  }
  const onVisibility = () => {
    if (!stopped && !doc.hidden) poll()
  }
  doc.addEventListener?.('visibilitychange', onVisibility)
  const observer = new MutationObserver(refresh)
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-custom-server', 'data-connector', 'aria-checked'] })
  refresh()
  poll()
  return () => {
    stopped = true
    doc.removeEventListener?.('visibilitychange', onVisibility)
    observer.disconnect()
    request?.abort()
    clearTimeout(timer)
    dialog?.box.remove()
    style.remove()
    for (const entry of controls.values()) entry.node.remove()
  }
}

export function connectorAvailability(ctx) {
  const slots = serviceOf(ctx, 'slots')
  const key = 'connectors.actions'
  return {
    getSnapshot: () => !!slots?.spec?.(key),
    subscribe: notify => slots?.subscribe?.(key, notify) ?? (() => {}),
  }
}

export function installConnectorMonitor(ctx, store) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register) return () => {}
  function ConnectorAnchor() {
    const ref = React.useRef(null)
    const locale = useLocaleRevision(React)
    React.useEffect(() => {
      const root = ref.current?.closest('[data-connectors]')
      if (root) return mountConnectorMonitor(root, t('demo.locale') === 'en')
    }, [locale])
    return React.createElement('span', { hidden: true, ref })
  }
  const name = 'connectors.actions'
  const register = () => slots.register({ name, id: 'tweakeroo-connector-monitor' }, ConnectorAnchor)
  let release
  function sync() {
    if (!store.getSnapshot().connectorMonitor) { release?.(); release = undefined }
    else if (!release) release = slots.inject ? slots.inject(name, register) : register()
  }
  const unsubscribe = store.subscribe(sync)
  sync()
  return () => { unsubscribe(); release?.() }
}
