// Keep DSH's editor, undo stack, reference chips and submission handlers in place.
import { serviceOf, hostHasNativeSessionActions, hasNativeComposerCard } from '../../core/services.js'
import { useLocaleRevision } from '../../core/i18n.js'

const composerToolsCss = `
.tk-composer-expand {position:absolute;top:7px;right:10px;z-index:1;display:grid;place-items:center;
  width:32px;height:32px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);
  border:0;border-radius:50%;padding:0;cursor:pointer}
.tk-composer-expand:hover {background:var(--dsw-alias-interactive-bg-hover,#8882)}
.tk-composer-expand:focus-visible {outline:2px solid var(--dsw-focus-ring-color,currentColor)}
[data-composer-card]:has(> .tk-composer-expand) > [data-input-scroll] > :first-child {margin-right:34px}
[data-composer-card]:has(> .tk-composer-expand) > [role=group] {padding-right:44px;box-sizing:border-box}
[data-composer-card][data-tk-expanded] {height:min(var(--tk-editor-height,70dvh),90dvh);--dsh-composer-text-max-height:none}
[data-composer-card][data-tk-resizing] {transition:none!important;user-select:none}
.tk-composer-grip {display:none;position:absolute;top:0;left:50%;transform:translateX(-50%);width:min(45%,180px);height:14px;
  z-index:2;cursor:ns-resize;touch-action:none;user-select:none;place-items:center}
[data-tk-expanded] > .tk-composer-grip,[data-tk-resizing] > .tk-composer-grip,
[data-tk-native-resize][data-composer-expanded] > .tk-composer-grip {display:grid}
[data-tk-native-resizing] [data-input-scroll] {transition:none!important}
[data-tk-native-resizing] {user-select:none}
.tk-composer-grip::before {content:'';width:36px;height:4px;border-radius:4px;background:currentColor;opacity:.22}
.tk-composer-grip:hover::before,[data-tk-resizing] > .tk-composer-grip::before {opacity:.75;background:var(--ds-accent-primary,currentColor)}
[data-tk-expanded] > [data-input-scroll] {
  flex:1 1 0!important;min-height:0!important;max-height:none!important;overflow-y:auto;overscroll-behavior:contain}
[data-tk-expanded] > [data-input-scroll] > :first-child,
[data-tk-expanded] > [data-input-scroll] [contenteditable="true"] {min-height:100%;height:auto}
[data-tk-expanded] > [data-input-scroll] > :first-child {height:100%}
[data-tk-expanded] [data-composer-input] {min-height:100%!important;box-sizing:border-box}
@media (prefers-reduced-motion:no-preference) {
  .tk-composer-expand {transition:background-color 140ms ease}
  .tk-composer-grip::before {transition:opacity 120ms ease}
  [data-composer-card]:has(> .tk-composer-expand) {interpolate-size:allow-keywords;transition:height 200ms cubic-bezier(.2,.7,.25,1)}
  [data-composer-card]:has(> .tk-composer-expand) > * {interpolate-size:numeric-only}
}`

export function composerTogglePath(expanded) {
  return expanded ? 'M4 2l4 4 4-4M4 14l4-4 4 4' : 'M4 6l4-4 4 4M4 10l4 4 4-4'
}

// The toolbar is a size container. Anchor the control directly to the native card.
export function mountComposerToggle(card, toggle) {
  const doc = card.ownerDocument
  const button = doc.createElement('button')
  button.className = 'tk-composer-expand'
  button.type = 'button'
  button.onmousedown = event => event.preventDefault()
  button.onclick = event => { event.stopPropagation(); toggle() }
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [key, value] of Object.entries({ width:16, height:16, viewBox:'0 0 16 16', fill:'none', stroke:'currentColor', 'stroke-width':1.5, 'stroke-linecap':'round', 'stroke-linejoin':'round', 'aria-hidden':true })) svg.setAttribute(key, value)
  const path = doc.createElementNS(svg.namespaceURI, 'path')
  svg.appendChild(path)
  button.appendChild(svg)
  const grip = doc.createElement('div')
  grip.className = 'tk-composer-grip'
  card.appendChild(grip)
  card.appendChild(button)
  return {
    update(expanded, label) {
      button.title = label
      button.setAttribute('aria-label', label)
      button.setAttribute('aria-expanded', String(expanded))
      path.setAttribute('d', composerTogglePath(expanded))
    },
    remove() { grip.remove(); button.remove() },
  }
}

function bindComposerResize(card, grip, close) {
  const win = card.ownerDocument.defaultView
  let drag = null
  let frame = null
  function finish() {
    if (!drag) return
    const { id } = drag
    drag = null
    if (frame !== null) win.cancelAnimationFrame(frame)
    frame = null
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id)
    card.removeAttribute('data-tk-resizing')
  }
  function paint() {
    frame = null
    card.style.setProperty('--tk-editor-height', `${drag.height}px`)
  }
  function move(event) {
    if (!drag || event.pointerId !== drag.id) return
    const height = drag.start + drag.y - event.clientY
    if (height <= drag.min && event.clientY > drag.y) {
      finish()
      close()
      return
    }
    drag.height = Math.min(height, drag.max)
    if (frame === null) frame = win.requestAnimationFrame(paint)
  }
  grip.onpointerdown = event => {
    if (drag || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    event.stopPropagation()
    // Measure the native card once per gesture, including wrapping, text cap,
    // attachments and toolbar. Restore expanded layout before the next paint.
    const { height, bottom } = card.getBoundingClientRect()
    const scroll = card.querySelector('[data-input-scroll]')
    const scrollTop = scroll?.scrollTop
    grip.setPointerCapture(event.pointerId)
    card.setAttribute('data-tk-resizing', '')
    card.removeAttribute('data-tk-expanded')
    let min
    try {
      min = card.getBoundingClientRect().height
    } finally {
      card.setAttribute('data-tk-expanded', '')
    }
    drag = { id:event.pointerId, y:event.clientY, start:height, height,
      min, max:Math.min(bottom - 12, win.innerHeight * .9) }
    paint()
    if (scroll && scrollTop) scroll.scrollTop = scrollTop
  }
  grip.onpointermove = move
  grip.onpointerup = event => {
    if (drag?.id !== event.pointerId) return
    move(event)
    if (!drag) return
    if (frame !== null) win.cancelAnimationFrame(frame)
    paint()
    finish()
  }
  grip.onpointercancel = grip.onlostpointercapture = event => {
    if (drag?.id === event.pointerId) finish()
  }
  return () => {
    finish()
    grip.onpointerdown = grip.onpointermove = grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = null
    card.style.removeProperty('--tk-editor-height')
  }
}

export function expandComposerCard(card, close) {
  const doc = card.ownerDocument
  const escape = event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
    if (!card.contains(event.target) || card.querySelector('[aria-expanded="true"][aria-haspopup], [role="listbox"], [role="menu"]')) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  card.setAttribute('data-tk-expanded', '')
  const grip = card.querySelector(':scope > .tk-composer-grip')
  const unbind = grip && bindComposerResize(card, grip, close)
  doc.addEventListener('keydown', escape, true)
  card.querySelector('[data-input-scroll] [contenteditable="true"]')?.focus({ preventScroll: true })
  return () => {
    if (unbind) unbind()
    doc.removeEventListener('keydown', escape, true)
    card.removeAttribute('data-tk-expanded')
  }
}

// On alpha.2 the host owns expansion, focus, Escape and submit cleanup.
// Resize its native draft wrapper through the shared height variable, not
// the outer card or a second expansion state.
export function mountNativeComposerResize(card) {
  if (card.querySelector('[data-input-scroll]')?.parentElement?.parentElement !== card) {
    return { remove() {} }
  }
  const doc = card.ownerDocument
  const win = doc.defaultView
  const grip = doc.createElement('div')
  grip.className = 'tk-composer-grip'
  grip.setAttribute('aria-hidden', 'true')
  card.setAttribute('data-tk-native-resize', '')
  card.appendChild(grip)
  const property = '--composer-expanded-height'
  let drag = null
  let frame = null
  let owned = null
  let session = card.getAttribute('data-composer-session')

  function restoreHeight() {
    if (!owned) return
    owned.children.disconnect()
    owned.rails?.disconnect()
    const { draft, value, priority, applied } = owned
    if (draft.style.getPropertyValue(property) === applied) {
      if (value) draft.style.setProperty(property, value, priority)
      else draft.style.removeProperty(property)
    }
    owned = null
  }

  function finish() {
    const previous = drag
    drag = null
    if (frame !== null) win.cancelAnimationFrame(frame)
    frame = null
    card.removeAttribute('data-tk-native-resizing')
    if (previous && grip.hasPointerCapture(previous.id)) grip.releasePointerCapture(previous.id)
  }

  function reset() {
    finish()
    restoreHeight()
  }

  function expanded() {
    return card.hasAttribute('data-composer-expanded') && card.getAttribute('data-composer-session') === session
  }

  function applyHeight() {
    if (!owned || !expanded()) return
    const { draft, height, chrome, min } = owned
    const requested = Math.max(min, Math.round(height))
    draft.style.setProperty(property, `min(${requested}px, max(${min}px, calc(min(90dvh, var(--dsh-conversation-viewport-height, 100dvh)) - ${Math.ceil(chrome + 12)}px)))`)
    owned.applied = draft.style.getPropertyValue(property)
  }

  function trackAttachments(draft, scroll) {
    // The positioned draft contains the attachment rows before the scrollport.
    // Its offset includes their margins and gaps even when they overflow.
    function measure() {
      if (owned?.draft !== draft || scroll.parentElement !== draft) return
      const min = 36 + scroll.offsetTop
      if (owned.min === min) return
      owned.min = min
      applyHeight()
    }
    const rails = win.ResizeObserver && new win.ResizeObserver(measure)
    function observeRows() {
      rails?.disconnect()
      for (let row = scroll.previousElementSibling; row; row = row.previousElementSibling) rails?.observe(row)
    }
    const children = new win.MutationObserver(() => { observeRows(); measure() })
    children.observe(draft, { childList: true })
    owned = { draft, children, rails, min: 36 + scroll.offsetTop,
      value: draft.style.getPropertyValue(property), priority: draft.style.getPropertyPriority(property) }
    observeRows()
  }

  function paint() {
    frame = null
    if (!drag?.moved || !expanded()) return
    const { draft, height, chrome } = drag
    if (owned?.draft !== draft) {
      restoreHeight()
      trackAttachments(draft, drag.scroll)
    }
    owned.height = height
    owned.chrome = chrome
    applyHeight()
  }

  function move(event) {
    if (!drag || event.pointerId !== drag.id) return
    if (!expanded()) { reset(); return }
    if (!drag.moved && event.clientY === drag.y) return
    drag.moved = true
    drag.height = Math.max(drag.min, Math.min(drag.max, drag.start + drag.y - event.clientY))
    if (frame === null) frame = win.requestAnimationFrame(paint)
  }

  grip.onpointerdown = event => {
    if (drag || event.button !== 0 || !event.isPrimary || !expanded()) return
    const scroll = card.querySelector('[data-input-scroll]')
    const draft = scroll?.parentElement
    // Only use the verified native wrapper contract. A future unknown DOM
    // should keep the native expand button without the custom height.
    if (!draft || draft.parentElement !== card) return
    const rect = card.getBoundingClientRect()
    const start = draft.getBoundingClientRect().height
    const scrollHeight = scroll.getBoundingClientRect().height
    const chrome = Math.max(0, rect.height - start)
    const viewport = win.visualViewport
    const limit = Math.max(36, Math.min((viewport?.height ?? win.innerHeight) * .9 - chrome - 12,
      Math.max(start, rect.bottom - (viewport?.offsetTop ?? 0) - chrome - 12)))
    const min = Math.min(limit, Math.max(36, start - scrollHeight + 36))
    event.preventDefault()
    event.stopPropagation()
    grip.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, y: event.clientY, start, height: start, min, max: limit, draft, scroll, chrome }
    card.setAttribute('data-tk-native-resizing', '')
  }
  grip.onpointermove = move
  grip.onpointerup = event => {
    if (drag?.id !== event.pointerId) return
    move(event)
    if (!drag) return
    if (frame !== null) win.cancelAnimationFrame(frame)
    paint()
    finish()
  }
  grip.onpointercancel = grip.onlostpointercapture = event => {
    if (drag?.id === event.pointerId) finish()
  }

  // Observe only the native card, not the document. Collapse (including
  // after submit) or session changes must release capture and custom height.
  const observer = new win.MutationObserver(records => {
    const next = card.getAttribute('data-composer-session')
    if (next !== session || !card.hasAttribute('data-composer-expanded')
      || records.some(record => record.attributeName === 'data-composer-session'
        || (record.attributeName === 'data-composer-expanded' && record.oldValue !== null))) reset()
    session = next
  })
  observer.observe(card, { attributes: true, attributeOldValue: true, attributeFilter: ['data-composer-expanded', 'data-composer-session'] })
  return {
    remove() {
      observer.disconnect()
      reset()
      grip.onpointerdown = grip.onpointermove = grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = null
      grip.remove()
      card.removeAttribute('data-tk-native-resize')
    },
  }
}

export function mountComposerControl(card, nativeHost, toggle) {
  return nativeHost || hasNativeComposerCard(card)
    ? mountNativeComposerResize(card)
    : mountComposerToggle(card, toggle)
}

function ComposerToolsView({ store, locale, sessionId, ctx }) {
  const h = React.createElement
  useLocaleRevision(React)
  const snap = locale?.getSnapshot?.()
  const english = /^en/i.test(snap?.locale ?? snap?.active ?? snap?.language ?? 'zh')
  const { composerFullscreen } = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const ref = React.useRef(null)
  const [expanded, setExpanded] = React.useState(false)
  const control = React.useRef(null)
  const nativeHost = hostHasNativeSessionActions(ctx)
  const label = expanded ? (english ? 'Collapse composer' : '收起输入框') : (english ? 'Expand composer' : '展开输入框')
  React.useLayoutEffect(() => {
    const card = ref.current?.closest('[data-composer-card]')
    if (!composerFullscreen || !card) return
    control.current = mountComposerControl(card, nativeHost, () => setExpanded(v => !v))
    return () => { control.current?.remove(); control.current = null }
  }, [composerFullscreen, sessionId, nativeHost])
  React.useLayoutEffect(() => { control.current?.update?.(expanded, label) }, [expanded, label, composerFullscreen, sessionId, nativeHost])
  React.useLayoutEffect(() => {
    if (!expanded) return
    const card = ref.current?.closest('[data-composer-card]')
    if (!composerFullscreen || !card || nativeHost || hasNativeComposerCard(card)) {
      setExpanded(false)
      return
    }
    return expandComposerCard(card, () => setExpanded(false))
  }, [expanded, composerFullscreen, sessionId, nativeHost])
  return h('span', { hidden: true, ref }, h('style', null, composerToolsCss))
}

export function installComposerTools(ctx, store) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register || !store) return () => {}
  const locale = serviceOf(ctx, 'locale')
  const name = 'conversation.input.right'
  const register = () => slots.register({ name, id: 'tweakeroo-composer-tools', order: 15 },
    props => React.createElement(ComposerToolsView, { ...props, key: props.sessionId, store, locale, ctx }))
  let release
  function sync() {
    if (store.getSnapshot().composerFullscreen) {
      if (!release) release = slots.inject(name, register)
    } else {
      release?.()
      release = undefined
    }
  }
  const unsubscribe = store.subscribe(sync)
  sync()
  return () => {
    unsubscribe()
    release?.()
    release = undefined
  }
}
