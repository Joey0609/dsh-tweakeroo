// Search navigation owns neither the main Session reference nor its shared history request.
// Resolve the event against that binding, never an embedded conversation or the composer.
export function createSearchJump(ctx) {
  let disposed = false
  let active
  const resolve = name => typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]

  // DSH 0.3 ChatNodeSeat exposes conversationContextKey(kind, id) as data-chat-node-key.
  function eventKey(event) {
    const data = event?.data
    if (event?.type === 'user/message' && data?.id != null) return `13:input-message${data.id}`
    if (event?.type === 'assistant/message' && data?.turn != null && data.step != null) return `14:assistant-step${data.turn}:${data.step}`
    const callId = event?.type === 'tool/result' ? data?.message?.source?.callId : event?.type === 'tool/call' ? data?.callId : null
    return callId == null ? null : `9:tool-call${callId}`
  }

  function locate(root, hit, key) {
    const kinds = hit.role === 'user' ? ['user', 'steering'] : hit.role === 'assistant' ? ['assistant-step'] : ['tool-call']
    const rows = [...root.querySelectorAll('[data-chat-node-key]')].filter(row => {
      if (key) return row.getAttribute('data-chat-node-key') === key
      return Number.isSafeInteger(hit.turn) && row.getAttribute('data-chat-turn') === String(hit.turn)
        && kinds.includes(row.getAttribute('data-chat-flow-kind'))
    })
    const norm = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim()
    const snippet = norm(hit.snippet).replace(/^…|…$/g, '')
    const query = norm(hit.query)
    for (const term of [snippet, query]) {
      if (!term) continue
      const found = rows.filter(row => norm(row.textContent).includes(term))
      if (found.length === 1) return found[0]
    }
    return key ? rows.find(row => row.getAttribute('data-chat-group-part') === 'response') || rows[0] : null
  }

  // Use a DOM Range rather than rewriting React-owned text or replacing the reader's selection.
  function textRange(doc, row, query) {
    if (!query || !doc.createTreeWalker || !doc.createRange) return
    const walker = doc.createTreeWalker(row, 4)
    const needle = query.toLowerCase()
    const parts = []
    let text = ''
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('[hidden], [aria-hidden="true"], button, style, script')) continue
      parts.push({ node, offset: text.length })
      text += node.data
    }
    const index = text.toLowerCase().indexOf(needle)
    if (index < 0) return
    const start = parts.findLast(part => part.offset <= index)
    const end = parts.findLast(part => part.offset < index + needle.length)
    const range = doc.createRange()
    range.setStart(start.node, index - start.offset)
    range.setEnd(end.node, index + needle.length - end.offset)
    return range
  }

  function reveal(doc, root, row, hit, signal) {
    const win = doc.defaultView
    const reduced = win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    let range
    try { range = textRange(doc, row, hit.query?.trim()) } catch { /* formatted or unmounted text */ }
    const rect = range?.getBoundingClientRect?.()
    if (rect?.height) {
      // The Chat view can use its own scrollport or the conversation's outer one.
      for (let el = row.parentElement; el && el !== root; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight || !/^(auto|scroll)$/.test(win?.getComputedStyle?.(el)?.overflowY)) continue
        const port = el.getBoundingClientRect()
        el.scrollTop += rect.top + rect.height / 2 - port.top - port.height / 2
        break
      }
    }
    if (hit.highlight === false) return
    const registry = win?.CSS?.highlights
    if (range && registry && win.Highlight && doc.head) {
      const name = 'tweakeroo-search-hit'
      const paint = new win.Highlight(range)
      const style = doc.createElement('style')
      style.textContent = `::highlight(${name}) { background-color: #ffd354; color: #201800; }`
      doc.head.appendChild(style)
      registry.set(name, paint)
      signal.addEventListener('abort', () => {
        if (registry.get(name) === paint) registry.delete(name)
        style.remove()
      }, { once: true })
    } else {
      const color = 'rgba(246, 180, 29, .30)'
      const animation = row.animate?.([{ backgroundColor: color }, { backgroundColor: color, offset: .72 },
        { backgroundColor: reduced ? color : 'transparent' }], 2200)
      signal.addEventListener('abort', () => animation?.cancel(), { once: true })
    }
  }

  async function open(hit) {
    if (disposed || !hit?.sessionId) return false
    active?.abort()
    const task = active = new AbortController()
    const { signal } = task
    const cancel = () => task.abort()
    const { sessionId, seq } = hit
    let opened = false
    let highlighted = false
    let timer
    try {
      const navigation = resolve('uiWorkspace')
      if (!navigation?.openSession) return false
      navigation.openSession(sessionId)
      opened = true
      if (hit.role === 'title' || typeof document === 'undefined' || signal.aborted) return true
      const doc = document
      const sessions = resolve('sessions')
      const deadline = setTimeout(cancel, 15000)
      signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
      const stopped = new Promise(done => signal.addEventListener('abort', () => { clearTimeout(timer); done() }, { once: true }))
      const wait = ms => Promise.race([stopped, new Promise(done => { timer = setTimeout(done, ms) })])
      const input = new AbortController()
      signal.addEventListener('abort', () => input.abort(), { once: true })
      for (const type of ['wheel', 'pointerdown', 'keydown']) doc.addEventListener?.(type, cancel, { capture: true, passive: true, signal: input.signal })
      let requested = false
      let lastEntries
      let key
      let mounted = false
      let attempts = 0
      const expanded = new Set()
      while (!signal.aborted) {
        const root = [...doc.querySelectorAll('[data-conversation-content][data-conversation-session]')].find(el =>
          el.getAttribute('data-conversation-session') === sessionId && el.getAttribute('data-conversation-variant') !== 'embedded')
        if (!root) {
          if (mounted) break
          await wait(60)
          continue
        }
        mounted = true
        const binding = sessions?.binding?.(sessionId)
        const session = binding?.session
        const state = session?.getSnapshot?.()
        if (state?.openState === 'error' || state?.removed) break
        if (state?.openState === 'loading' || state?.openState === 'cold' || state?.loadingOlder) { await wait(70); continue }
        if (Number.isSafeInteger(seq) && seq >= 0 && session && !requested) {
          requested = true
          if (session.loadThrough && state?.hasMore !== false) {
            await Promise.race([stopped, session.loadThrough(seq)])
            continue
          }
        }
        if (!key && binding?.eventSource && Number.isSafeInteger(seq)) {
          const entries = binding.eventSource.getSnapshot().entries
          if (entries !== lastEntries) {
            lastEntries = entries
            key = eventKey(entries.find(entry => entry.type === 'event' && entry.event.seq === seq)?.event)
          }
        }
        const row = locate(root, hit, key)
        if (row) {
          const turn = row.getAttribute('data-chat-turn')
          const toggle = row.hasAttribute('data-turn-process-hidden') && /^\d+$/.test(turn)
            ? root.querySelector(`button[data-turn-process="${turn}"][aria-expanded="false"]`)
            : row.closest?.('[data-step-process]')?.querySelector('button[data-process-activity][aria-expanded="false"]')
          if (toggle && !expanded.has(toggle)) { expanded.add(toggle); toggle.click(); await wait(180); continue }
          // Let the native viewport finish restoring the reading position before centering the hit.
          await wait(48)
          if (signal.aborted || row.isConnected === false || root.isConnected === false) break
          reveal(doc, root, row, hit, signal)
          highlighted = hit.highlight !== false
          break
        }
        if (++attempts >= 40) break
        await wait(65)
      }
      input.abort()
      clearTimeout(deadline)
      if (highlighted) timer = setTimeout(cancel, 2400)
    } catch { /* Navigation can succeed even when the host has discarded the requested event. */ }
    finally { if (!highlighted) cancel() }
    return opened
  }
  return { open, dispose() { disposed = true; active?.abort() } }
}
