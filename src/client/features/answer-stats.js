import { serviceOf } from '../core/services.js'
import { t, useLocaleRevision } from '../core/i18n.js'
import { METER_STYLES, METER_PALETTE } from './composer/context-panel.js'

const validAnswerCount = n => Number.isSafeInteger(n) && n >= 0

// Inspect the first timestamp of each packed run, never expand text or tool
// arguments. Consecutive runs of the same type share a phase.
function answerPhases(stream, start, end) {
  const phases = []
  if (!Array.isArray(stream)) return phases
  for (const run of stream) {
    const raw = run?.type === 'chunk'
    const type = raw ? run.chunk?.type : run?.type
    const time = raw ? run.time : run?.time0
    if (!validAnswerCount(time) || time < start || time > end) continue
    let key
    if (type === 'text-chunks' || type === 'text-delta') key = 'reply'
    if (type === 'reasoning-chunks' || type === 'reasoning-delta') key = 'think'
    if (type === 'tool-call-chunks' || type === 'tool-call-delta') key = 'args'
    if (!key || key === phases.at(-1)?.key) continue
    if (raw && !(run.chunk.text || run.chunk.argumentsDelta || run.chunk.name)) continue
    phases.push({ key, time })
  }
  return phases
}

// Completed turns are contiguous in the loaded session window. Seek by seq so
// mounting a historical footer never traverses all previous turns.
export function answerTiming(turn, entries) {
  const start = turn?.start?.time, end = turn?.end?.time
  if (!validAnswerCount(start) || !validAnswerCount(end) || end <= start) return null
  const total = end - start
  const tools = [], calls = new Map(), spans = [], rates = []
  let first = null, stepStart = null, generated = 0, tokens = 0, complete = true
  let lo = 0, hi = entries?.length ?? 0
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (entries[mid]?.event?.seq < turn.start.seq) lo = mid + 1
    else hi = mid
  }
  const opening = entries?.[lo]?.event
  if (opening?.type !== 'turn/start' || opening.seq !== turn.start.seq || opening.time !== start ||
      !validAnswerCount(turn.start.seq) || !validAnswerCount(turn.end.seq)) {
    return { total, first, parts: {}, tools, rates, speed: null }
  }
  let closed = false
  for (let i = lo; i < entries.length; i++) {
    const event = entries[i]?.event
    if (!event || event.seq > turn.end.seq) break
    if (event.type === 'turn/end') {
      closed = event.seq === turn.end.seq && event.time === end
      break
    }
    const { type, time, data } = event
    if (!validAnswerCount(time) || time < start || time > end || !data) continue
    if (type === 'step/start' || type === 'llm/retry-started') stepStart = time
    if (type === 'tool/call' && data.callId != null) calls.set(data.callId, { time, name: data.name })
    if (type === 'tool/result') {
      const id = data.message?.source?.callId
      const call = calls.get(id)
      if (!call || time < call.time) continue
      calls.delete(id)
      tools.push({ name: call.name, ms: time - call.time })
      spans.push(['tools', call.time, time])
    }
    if (type !== 'assistant/message' && type !== 'assistant/attempt') continue
    const phases = answerPhases(data.stream, stepStart ?? start, time)
    const head = phases[0]?.time
    if (head == null) { complete = false; stepStart = time; continue }
    if (first == null && complete) first = head - start
    if (stepStart != null) spans.push(['wait', stepStart, head])
    for (let p = 0; p < phases.length; p++) {
      spans.push([phases[p].key, phases[p].time, phases[p + 1]?.time ?? time])
    }
    stepStart = time
    const count = data.usage?.outputTokens ?? data.stream.findLast(run => run?.chunk?.type === 'usage')?.chunk.usage?.outputTokens
    if (!validAnswerCount(count) || !count || time <= head) { complete = false; continue }
    generated += time - head
    tokens += count
    rates.push(count * 1000 / (time - head))
  }
  if (!closed) return { total, first:null, parts:{}, tools:[], rates:[], speed:null }
  // The wall-time bar counts parallel calls once. Individual detail rows retain
  // each tool's full duration, including time spent concurrently.
  const parts = {}
  let cursor = start
  for (const [key, from, to] of spans.sort((a,b) => a[1] - b[1])) {
    const duration = to - Math.max(cursor, from)
    if (duration > 0) parts[key] = (parts[key] ?? 0) + duration
    cursor = Math.max(cursor, to)
  }
  const other = total - Object.values(parts).reduce((a,b) => a+b, 0)
  if (other && other !== total) parts.other = other
  return { total, first, parts, tools, rates, speed: complete && generated ? tokens * 1000 / generated : null }
}

const answerCss = `
[data-clock="end"]:has(> span > .tw-answer-seat) { flex-wrap:wrap; height:auto; row-gap:2px; }
[data-clock="end"] > span:has(> .tw-answer-seat), .tw-answer-seat, .tw-answer {display:contents}
.tw-answer-seat ~ :is([data-tweakeroo-time="time"],:last-child) {order:2}
.tw-answer button { order:1; display:inline-flex; align-items:center; gap:4px; min-height:calc(28px + var(--dsh-content-font-delta,0px)); max-width:100%; border:0; padding:4px 6px; background:transparent; border-radius:var(--dsw-radius-sm,6px); color:var(--dsw-alias-label-tertiary); font:inherit; font-variant-numeric:tabular-nums; font-size:max(11px,calc(var(--dsh-content-font-size-secondary,13px) - 1px)); line-height:18px; cursor:pointer; transition:background 140ms; }
.tw-answer button svg {flex:none}
.tw-answer button:hover,.tw-answer button[aria-expanded=true] { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-primary); }
.tw-answer button:focus-visible,.tw-answer-panel summary:focus-visible { outline:2px solid var(--dsw-focus-ring-color,currentColor); }
.tw-answer-panel { position:fixed; z-index:1100; inset:auto; margin:0; width:max-content; min-width:min(300px, calc(100vw - 24px)); max-width:min(440px, calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow:auto; box-sizing:border-box; border:0; padding:16px; border-radius:var(--dsw-radius-lg,14px); background:var(--dsw-specific-menu,Canvas); backdrop-filter:var(--dsw-menu-backdrop-filter); --dsw-elevation-stroke-color:var(--dsw-alias-border-l1); box-shadow:var(--dsw-elevation-prominent,0 6px 24px #0002); }
.tw-answer-panel .tw-meter-track {display:flex}
.tw-answer-line {display:flex; justify-content:space-between; gap:12px; margin-top:7px;}
.tw-answer-line span:last-child {white-space:nowrap}
.tw-answer-panel details {margin-top:10px; padding-top:8px; border-top:.5px solid var(--dsw-alias-border-l2)}
.tw-answer-panel summary {cursor:pointer}
.tw-answer-panel svg[role="img"] {display:block; width:100%; margin:12px 0 4px; color:var(--dsw-alias-state-business-primary,#467df5)}
.tw-answer-panel:focus-visible {outline:2px solid var(--dsw-focus-ring-color,currentColor);outline-offset:2px}
`

function answerDuration(ms) {
  const zh = t('demo.locale').startsWith('zh')
  if (ms < 1000) return `${ms}${zh ? '毫秒' : ' ms'}`
  if (ms < 60000) return `${+(ms / 1000).toFixed(2)}${zh ? '秒' : ' s'}`
  const minutes = Math.floor(ms / 60000), seconds = Math.floor(ms % 60000 / 1000)
  return zh ? `${minutes}分${seconds}秒` : `${minutes}m ${seconds}s`
}
export const ANSWER_TIME_PATH = 'M2.6 12a6.5 6.5 0 1 1 10.8 0Z M8 9.5l3-4 M4 8h.5 M8 4v.5 M12 8h-.5'
function answerIcon(kind) {
  const d = kind === 'time' ? ANSWER_TIME_PATH
    : 'M1.5 12 6 7.5 9 10.5 14.5 4 M10 4h4.5v4.5'
  return React.createElement('svg',{width:14,height:14,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1.3,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},React.createElement('path',{d}))
}
const answerRate = rate => `${+rate.toFixed(1)} tok/s`
const answerLabel = key => t(`answer.${key}`)
const answerChips = { wait:'system', think:'injected', reply:'assistant', args:'skills', tools:'tools', other:'occupied' }

function AnswerDetails({ kind, timing }) {
  const h = React.createElement
  const line = (label, value, key = label) => h('div', { className:'tw-answer-line', key }, h('span', null, label), h('span', null, value))
  const title = text => h('div', { className:'tw-meter-title' }, h('span', {className:'tw-meter-label'}, answerIcon(kind), answerLabel(kind)), h('span', { className:'tw-meter-total' }, text))
  if (kind === 'speed') {
    const { rates, speed } = timing
    const peak = rates.reduce((a,b) => Math.max(a,b),0)
    const pts = rates.map((rate,i) => [rates.length === 1 ? 136 : 4 + 264*i/(rates.length-1), 64 - 58*rate/peak])
    return h(React.Fragment, null, title(answerRate(speed)),
      h('svg', { viewBox:'0 0 272 68', role:'img', 'aria-label':answerLabel('series') },
        h('path',{ d:'M4 6H268 M4 35H268 M4 64H268', stroke:'currentColor', strokeOpacity:.2, strokeDasharray:'3 3' }),
        h('polyline',{ points:pts.join(' '), fill:'none', stroke:'currentColor', strokeLinejoin:'round', strokeWidth:2 }),
        pts.map(([cx,cy],i) => h('circle',{ key:i,cx,cy,r:pts.length > 40 ? 1 : 3,fill:'currentColor' }, h('title',null,`#${i+1} · ${answerRate(rates[i])}`)))),
      line(answerLabel('series'), rates.length === 1 ? '#1' : `1 – ${rates.length}`), line(answerLabel('average'),answerRate(speed)), line(answerLabel('peak'),answerRate(peak)))
  }
  const { parts, total } = timing
  const rows = Object.entries(parts)
  const color = key => METER_PALETTE[answerChips[key]]
  return h(React.Fragment,null,title(answerDuration(total)),
    rows.length > 0 && h('div',{className:'tw-meter-track','aria-hidden':true},rows.map(([key,value]) => h('span',{key,style:{background:color(key),width:`${100*value/total}%`}}))),
    h('dl',{className:'tw-meter-list'},rows.map(([key,value]) => h('div',{key,style:{'--tw-chip':color(key)}},
      h('dt',null,answerLabel(key)), h('dd',null,`${+(value*100/total).toFixed(1)}%`), h('dd',null,answerDuration(value))))),
    timing.first != null && line(answerLabel('first'),answerDuration(timing.first)),
    timing.tools.length > 0 && h('details',null,h('summary',null,`${answerLabel('detail')} · ${timing.tools.length}`),
      timing.tools.map(({name,ms},i) => line(name || `#${i+1}`,answerDuration(ms),i))))
}

function AnswerPanel({ anchor, kind, timing, dismiss }) {
  const panel = React.useRef(null)
  React.useLayoutEffect(() => {
    const node = panel.current
    const doc = node.ownerDocument, win = doc.defaultView
    const place = () => {
      const box = anchor.getBoundingClientRect()
      if (!anchor.isConnected || box.bottom < 0 || box.top > win.innerHeight) { dismiss(); return }
      const w = doc.documentElement.clientWidth, height = node.offsetHeight
      const top = Math.max(12, parseFloat(win.getComputedStyle(node).getPropertyValue('--dsh-frame-overlay-top')) || 0)
      const above = box.top - height - 8
      node.style.top = `${Math.max(top,Math.min(win.innerHeight-height-12,above >= top ? above : box.bottom+8))}px`
      node.style.left = `${Math.max(12,Math.min(w-node.offsetWidth-12,box.left))}px`
    }
    const outside = event => {
      if (!node.contains(event.target) && !anchor.contains(event.target)) dismiss()
    }
    const escape = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      dismiss()
      anchor.focus({preventScroll:true})
    }
    place()
    const observer = win.ResizeObserver && new win.ResizeObserver(place)
    observer?.observe(node)
    observer?.observe(anchor)
    doc.addEventListener('pointerdown',outside,true)
    doc.addEventListener('focusin',outside,true)
    doc.addEventListener('keydown',escape,true)
    win.addEventListener('resize',place)
    doc.addEventListener('scroll',place,true)
    if (anchor.matches(':focus-visible')) node.focus({preventScroll:true})
    return () => {
      observer?.disconnect()
      doc.removeEventListener('pointerdown',outside,true)
      doc.removeEventListener('focusin',outside,true)
      doc.removeEventListener('keydown',escape,true)
      win.removeEventListener('resize',place)
      doc.removeEventListener('scroll',place,true)
    }
  }, [anchor,dismiss])
  return React.createElement('section',{ ref:panel, tabIndex:-1, role:'dialog', 'aria-label':answerLabel(kind), className:'tw-answer-panel tw-context-popover' },
    React.createElement(AnswerDetails,{kind,timing}))
}

function AnswerStrip({ timing }) {
  useLocaleRevision(React)
  const h = React.createElement
  const [open,setOpen] = React.useState(null)
  const dismiss = React.useCallback(() => setOpen(null),[])
  const button = (kind,text) => h('button',{ type:'button', 'aria-haspopup':'dialog', 'aria-expanded':open?.kind === kind,
    'aria-label':`${answerLabel(kind)} · ${text}`, onClick:event => {
      event.stopPropagation()
      setOpen(open?.kind === kind ? null : { kind,anchor:event.currentTarget })
    } },answerIcon(kind),text)
  const show = open && (open.kind === 'time' || timing.speed != null)
  return h('span',{className:'tw-answer','data-action-ongoing':show ? '' : undefined},
    button('time',[timing.first != null && `${answerLabel('first')} ${answerDuration(timing.first)}`,
      `${answerLabel('time')} ${answerDuration(timing.total)}`].filter(Boolean).join(' · ')),
    timing.speed != null && button('speed',answerRate(timing.speed)),
    show && ReactDOM.createPortal(h(AnswerPanel,{ ...open,timing,dismiss,key:open.kind }),open.anchor.ownerDocument.body))
}

export function answerTail(view, turn) {
  const keys = view?.locations?.getTurn?.(turn) ?? []
  for (let i = keys.length-1; i >= 0; i--) {
    const node = view.nodes?.get?.(keys[i])
    if (node?.kind === 'turn-tail' && node.data?.turn === turn) return node.data
  }
}

function AnswerSeat({ turn, sessionId, useChat, sessions }) {
  const marker = React.useRef(null)
  const [row,setRow] = React.useState(null)
  const tail = useChat(view => answerTail(view,turn.turn))
  const timing = React.useMemo(() => {
    if (!turn.end || !turn.start) return null
    const source = sessions?.binding?.(sessionId)?.eventSource
    return answerTiming(turn,source?.getSnapshot?.()?.entries)
  },[sessions,sessionId,turn.start,turn.end,tail])
  React.useLayoutEffect(() => {
    const root = marker.current?.closest('[data-turn-tail]')
    const actions = root?.querySelector(':scope > [data-clock="end"]')
    const info = actions?.lastElementChild
    if (!info) { setRow(null); return }
    // Preserve the native trailing clock seat for the exact-time toggle.
    const seat = actions.ownerDocument.createElement('span')
    seat.className = 'tw-answer-seat'
    const clock = info.lastElementChild
    const previous = clock?.previousElementSibling
    info.insertBefore(seat,previous?.dataset?.tweakerooTime === 'time' ? previous : clock)
    setRow(seat)
    return () => seat.remove()
  },[tail?.closing?.finalNode?.seq,sessionId,!!timing])
  if (!tail?.closing || !timing) return null
  return React.createElement('span',{ref:marker,hidden:true},row && ReactDOM.createPortal(
    React.createElement(AnswerStrip,{timing,key:`${sessionId}:${turn.turn}`}),row))
}

export function installAnswerStats(ctx,store) {
  const slots = serviceOf(ctx,'slots'), sessions = serviceOf(ctx,'sessions')
  if (!slots?.inject || !slots.register) return () => {}
  const name = 'conversation.chat.turnTail'
  const Seat = props => props.turn && props.useChat && typeof ReactDOM !== 'undefined' && ReactDOM?.createPortal
    ? React.createElement(AnswerSeat,{...props,sessions}) : null
  let release, style
  function clear() {
    release?.()
    release = undefined
    style?.remove()
    style = undefined
  }
  function sync() {
    if (!store.getSnapshot().answerStats) return clear()
    if (release) return
    release = slots.inject(name,() => slots.register({name,id:'tweakeroo-answer-stats',order:80},Seat))
    if (typeof document !== 'undefined' && document.head) {
      style = document.createElement('style')
      style.textContent = METER_STYLES + answerCss
      document.head.appendChild(style)
    }
  }
  const off = store.subscribe(sync)
  sync()
  return () => { off(); clear() }
}
