// DSH chat clocks. All times come from the host event clock.
import { serviceOf } from '../core/services.js'

let messageTimeIndices = new WeakMap()

function messageTimeValid(ms) {
  return Number.isSafeInteger(ms) && ms >= 0 && ms <= 8640000000000000
}

export function messageTimeLookup(nodes, id) {
  if (!Array.isArray(nodes) || id == null) return undefined
  // All mounted action rows share one index per immutable settled-node array.
  let index = messageTimeIndices.get(nodes)
  if (!index) {
    index = new Map()
    // Small integer positions reuse the timestamps already held by the chat.
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      if ((node?.kind === 'user' || node?.kind === 'assistant') && node.messageId != null && messageTimeValid(node.time)) {
        index.set(node.messageId, i)
      }
    }
    messageTimeIndices.set(nodes, index)
  }
  const position = index.get(id)
  return position === undefined ? undefined : nodes[position]?.time
}

export function messageTimeStamp(ms) {
  if (!messageTimeValid(ms)) return ''
  const date = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

// Leave the React-owned subtree intact (day rollover, localization, folding).
// The replacement inherits native positioning and is removed on slot unmount.
export function messageTimeReplace(original, text, title, tag) {
  const label = original.ownerDocument.createElement(tag === 'time' ? 'button' : tag)
  label.className = original.className
  label.textContent = text
  label.title = title
  label.dataset.tweakerooTime = tag
  label.style.fontVariantNumeric = 'tabular-nums'
  let motion
  if (tag === 'time') {
    label.type = 'button'
    Object.assign(label.style, {
      background: 'transparent', border: '0', padding: '0', cursor: 'pointer', pointerEvents: 'auto',
      display: 'inline-flex', alignItems: 'center', alignSelf: 'center', margin: '0',
      fontFamily: 'inherit', whiteSpace: 'nowrap', lineHeight: 'calc(24px + var(--dsh-content-font-delta, 0px))',
      height: 'calc(28px + var(--dsh-content-font-delta, 0px))', boxSizing: 'border-box',
      overflow: 'hidden', textOverflow: 'clip', flex: 'none', width: 'max-content', maxWidth: 'none',
      justifyContent: original.closest?.('[data-clock]')?.dataset.clock === 'start' ? 'flex-end' : 'flex-start',
    })
    let expanded = false
    const render = () => {
      label.textContent = expanded ? text : original.textContent
      label.setAttribute('aria-expanded', String(expanded))
    }
    label.onclick = event => {
      event.stopPropagation()
      const animate = label.animate && !label.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      motion?.cancel()
      motion = undefined
      expanded = !expanded
      if (!animate) return render()
      // Reveal the long label without measuring it or relaying out siblings per frame.
      if (expanded) render()
      else label.setAttribute('aria-expanded', 'false')
      const edge = label.style.justifyContent === 'flex-end' ? 'inset(0 0 0 72%)' : 'inset(0 72% 0 0)'
      const full = 'inset(0 0 0 0)'
      const current = motion = label.animate([
        { clipPath: expanded ? edge : full, opacity: expanded ? .55 : 1 },
        { clipPath: expanded ? full : edge, opacity: expanded ? 1 : .35 },
      ], { duration: expanded ? 210 : 190, easing: 'cubic-bezier(.25,.65,.3,1)', fill: 'forwards' })
      current.onfinish = () => {
        if (motion !== current) return
        if (!expanded) render()
        current.cancel()
        motion = undefined
      }
    }
    render()
  }
  const display = original.style.display
  original.before(label)
  original.style.display = 'none'
  return () => {
    motion?.cancel()
    motion = undefined
    label.remove()
    if (original.style.display === 'none') original.style.display = display
  }
}

function MessageTimeClock({ useChat, messageId }) {
  const marker = React.useRef(null)
  const ms = useChat?.(snapshot => messageTimeLookup(snapshot?.legacy?.nodes, messageId))
  React.useLayoutEffect(() => {
    const row = marker.current?.closest('[data-clock]')
    const text = messageTimeStamp(ms)
    if (!row || !text) return
    // MessageIconActions seats the user clock first, the assistant clock
    // last inside endInfo, after its optional usage pill. Never touch the pill.
    const clock = row.dataset.clock === 'start' ? row.firstElementChild : row.lastElementChild?.lastElementChild
    if (clock?.tagName !== 'SPAN' || clock.childElementCount || !/\d{2}:\d{2}$/.test(clock.textContent)) return
    return messageTimeReplace(clock, text, '', 'time')
  }, [ms, messageId])
  return React.createElement('span', { hidden: true, ref: marker })
}

export function installMessageTime(ctx, settingsStore) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register || !settingsStore?.getSnapshot) return () => {}
  const active = new Map()
  function toggle(name, enabled, Component) {
    if (active.has(name) === enabled) return
    if (!enabled) {
      const dispose = active.get(name)
      active.delete(name)
      if (!active.size) messageTimeIndices = new WeakMap()
      try { dispose?.() } catch { /* other slots still need cleanup */ }
      return
    }
    const register = () => slots.register({ name, id: 'tweakeroo-message-time', order: 30 }, Component)
    try { active.set(name, slots.inject ? slots.inject(name, register) : register()) } catch { /* older host */ }
  }
  function sync() {
    const value = settingsStore.getSnapshot()
    toggle('conversation.chat.user-actions', value?.messageTimestamp === true, MessageTimeClock)
    toggle('conversation.chat.assistant-actions', value?.messageTimestamp === true, MessageTimeClock)
  }
  const unsubscribe = settingsStore.subscribe?.(sync)
  sync()
  return () => {
    unsubscribe?.()
    for (const name of active.keys()) toggle(name, false)
  }
}
