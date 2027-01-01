import { serviceOf, hostHasNativeSessionActions, hasNativeComposerCard } from '../../core/services.js'

// Alphabetic numbering follows spreadsheet columns (z -> aa, AZ -> BA).
function advanceListToken(token) {
  if (/^\d/.test(token)) return String(BigInt(token) + 1n).padStart(token.length, '0')
  const first = token === token.toUpperCase() ? 'A' : 'a'
  const last = first === 'A' ? 'Z' : 'z'
  let i = token.length - 1
  while (i >= 0 && token[i] === last) i--
  if (i < 0) return first.repeat(token.length + 1)
  return token.slice(0, i) + String.fromCharCode(token.charCodeAt(i) + 1) + first.repeat(token.length - i - 1)
}

export function smartListPrefix(line) {
  const bullet = /^(\s*[-+*•]\s+)(?:\[[ xX]\](\s+))?(.*)$/u.exec(line)
  if (bullet) {
    if (!bullet[3].trim() || /^\[[ xX]\]$/.test(bullet[3])) return null
    return bullet[1] + (bullet[2] ? '[ ]' + bullet[2] : '')
  }
  const match = /^(\s*)([(（]?)(\d{1,32}|[a-z]{1,2}|[A-Z]{1,2})([)）.．、])(\s*)(\S)/u.exec(line)
  if (!match) return null
  const [, indent, open, token, end, gap, body] = match
  if (open && end !== (open === '(' ? ')' : '）')) return null
  // Avoid decimals, filenames, domains and member access. CJK needs no separator.
  if (!gap && /[.．]/.test(end) && !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(body)) return null
  return indent + open + advanceListToken(token) + end + gap
}

// Walk back only to the last soft break or paragraph, including split inline spans.
export function smartListLine(root, node, offset) {
  let text = ''
  while (node) {
    if (node.nodeType === 3) {
      const part = node.data.slice(0, offset)
      const breakAt = part.lastIndexOf('\n')
      text = part.slice(breakAt + 1) + text
      if (breakAt >= 0) break
      offset = 0
    }
    if (offset > 0) node = node.childNodes[offset - 1]
    else {
      while (node !== root && !node.previousSibling && !/^(P|DIV)$/.test(node.nodeName)) node = node.parentNode
      if (node === root || /^(P|DIV)$/.test(node.nodeName)) break
      node = node.previousSibling
    }
    if (/^(BR|P|DIV)$/.test(node.nodeName)) break
    offset = node.nodeType === 3 ? node.data.length : node.childNodes.length
  }
  return text
}

/**
 * Intercept Enter inside a contenteditable composer for smart-list continuation
 * and optional Enter-for-newline swapping.
 */
export function handleSmartListKey(event, card, actions, phase, { smartList, enterForNewline }, nativeHost = false) {
  if (event.defaultPrevented || event.key !== 'Enter' || event.ctrlKey || event.altKey || event.metaKey
    || event.isComposing || event.keyCode === 229 || (phase && phase !== 'plain')) return
  const root = event.target?.closest?.('[contenteditable="true"]')
  if (!root || !card.contains(root) || root.getAttribute?.('aria-activedescendant')) return
  if (enterForNewline && !nativeHost && !hasNativeComposerCard(card)) {
    // Keep the original trusted event and let the editor handle send, queue and undo.
    // Only shadow this event's modifier, never the KeyboardEvent prototype.
    try {
      Object.defineProperty(event, 'shiftKey', { configurable: true, value: !event.shiftKey })
    } catch {
      // A frozen Enter event must not accidentally send the user's draft.
      event.preventDefault()
      event.stopPropagation()
      return
    }
  }
  if (!smartList || !actions) return
  // Native expanded drafts also use plain Enter for a line break.
  if (!event.shiftKey && !card.hasAttribute?.('data-composer-expanded')) return
  const selection = root.ownerDocument.getSelection()
  if (!selection?.isCollapsed || !selection.anchorNode || !root.contains(selection.anchorNode)) return
  const prefix = smartListPrefix(smartListLine(root, selection.anchorNode, selection.anchorOffset))
  if (!prefix) return
  const span = actions.captureInsertion?.()
  if (!span || span.start !== span.end || !actions.insertText?.('\n' + prefix, span)) return
  event.preventDefault()
  event.stopPropagation()
}

function ComposerKeyAnchor({ useInput, inputActions, store, ctx }) {
  const ref = React.useRef(null)
  const phase = useInput?.(state => state.phase)
  React.useEffect(() => {
    const card = ref.current?.closest('[data-composer-card]')
    if (!card) return
    const listener = event => {
      if (event.key === 'Enter') handleSmartListKey(event, card, inputActions, phase, store.getSnapshot(), hostHasNativeSessionActions(ctx))
    }
    card.addEventListener('keydown', listener, true)
    return () => card.removeEventListener('keydown', listener, true)
  }, [inputActions, phase, store, ctx])
  return React.createElement('span', { ref, hidden: true })
}

export function installSmartList(ctx, store) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register) return () => {}
  const name = 'conversation.input.overlay'
  const register = () => slots.register({ name, id: 'tweakeroo-smart-list', order: 60 },
    props => React.createElement(ComposerKeyAnchor, { ...props, store, ctx }))
  let release
  function sync() {
    const { smartList, enterForNewline } = store.getSnapshot()
    if (!smartList && (!enterForNewline || hostHasNativeSessionActions(ctx))) {
      release?.()
      release = undefined
    } else if (!release) {
      release = slots.inject(name, register)
    }
  }
  const unsubscribe = store.subscribe(sync)
  const unsubscribeList = serviceOf(ctx, 'workspaces')?.list?.subscribe?.(sync)
  sync()
  return () => {
    unsubscribe()
    unsubscribeList?.()
    release?.()
    release = undefined
  }
}
