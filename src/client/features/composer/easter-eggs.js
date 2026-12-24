import { serviceOf } from '../../core/services.js'

const EASTER_EGG_RE = /(?:^|[^\p{L}\p{M}\p{N}\p{Cf}_])(megacook|(?:swarm|zerg)[ \u00a0]it)$/iu
const EASTER_EGG_STYLE_ID = 'dsh-tweakeroo-easter-eggs-style'
const EASTER_EGG_BURST_MS = 520

/**
 * Match Codex-inspired composer easter-egg triggers at the end of text before caret:
 * `swarm it`, `zerg it`, or `megacook` (case-insensitive, word boundary before trigger).
 */
export function matchComposerEasterEgg(text) {
  if (typeof text !== 'string' || !text) return null
  const m = EASTER_EGG_RE.exec(text)
  if (!m || !m[1]) return null
  const phrase = m[1]
  const lower = phrase.toLowerCase()
  const effect = lower === 'megacook'
    ? 'megacook'
    : (lower.startsWith('zerg') ? 'zerg' : 'swarm')
  return {
    effect,
    text: phrase,
    start: text.length - phrase.length,
    end: text.length,
  }
}

function collectLineSegments(root, node, offset) {
  const parts = []
  while (node) {
    if (node.nodeType === 3) {
      const part = node.data.slice(0, offset)
      const breakAt = part.lastIndexOf('\n')
      const sliceStart = breakAt >= 0 ? breakAt + 1 : 0
      if (offset > sliceStart) {
        parts.push({ node, start: sliceStart, end: offset, text: node.data.slice(sliceStart, offset) })
      }
      if (breakAt >= 0) break
      offset = 0
    }
    if (offset > 0) {
      node = node.childNodes[offset - 1]
    } else {
      while (node !== root && !node.previousSibling && !/^(P|DIV)$/.test(node.nodeName)) {
        node = node.parentNode
      }
      if (node === root || /^(P|DIV)$/.test(node.nodeName)) break
      node = node.previousSibling
    }
    if (!node || /^(BR|P|DIV)$/.test(node.nodeName)) break
    offset = node.nodeType === 3 ? node.data.length : node.childNodes.length
  }
  parts.reverse()
  let text = ''
  const segments = parts.map((seg) => {
    const lineStart = text.length
    text += seg.text
    return { ...seg, lineStart, lineEnd: text.length }
  })
  return { text, segments }
}

function measurePhraseLetterRects(doc, segments, phraseStart, phraseText) {
  if (!doc || typeof doc.createRange !== 'function') return []
  const letters = []
  let letterIndex = 0
  let wordIndex = 0
  let inSpace = false
  for (let i = 0; i < phraseText.length; i++) {
    const ch = phraseText[i]
    if (/\s/.test(ch)) {
      if (!inSpace && letterIndex > 0) wordIndex++
      inSpace = true
      continue
    }
    inSpace = false
    const linePos = phraseStart + i
    const seg = segments.find((s) => linePos >= s.lineStart && linePos < s.lineEnd)
    if (!seg) continue
    const nodeOffset = seg.start + (linePos - seg.lineStart)
    try {
      const range = doc.createRange()
      range.setStart(seg.node, nodeOffset)
      range.setEnd(seg.node, nodeOffset + 1)
      const rect = range.getBoundingClientRect()
      if (rect && (rect.width > 0 || rect.height > 0)) {
        letters.push({
          char: ch,
          lower: ch.toLowerCase(),
          index: letterIndex,
          wordIndex,
          rect: {
            left: rect.left,
            top: rect.top,
            width: Math.max(rect.width, 6),
            height: Math.max(rect.height, 14),
          },
        })
      }
    } catch {
      // Ignore detached or out-of-range nodes.
    }
    letterIndex++
  }
  return letters
}

function ensureEasterEggStyles(doc) {
  if (!doc || !doc.head || doc.getElementById(EASTER_EGG_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = EASTER_EGG_STYLE_ID
  style.textContent = `
    .dsh-tk-ee-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483100;
      overflow: hidden;
    }
    .dsh-tk-ee-pointer {
      position: fixed;
      width: 14px;
      height: 16px;
      transform-origin: 2px 2px;
      will-change: transform, opacity;
      animation: dsh-tk-ee-swarm var(--ee-dur, 500ms) cubic-bezier(0.22, 1, 0.36, 1) var(--ee-delay, 0ms) both;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.28));
    }
    .dsh-tk-ee-ripple {
      position: fixed;
      width: 12px;
      height: 12px;
      margin-left: -6px;
      margin-top: -6px;
      border-radius: 50%;
      border: 1.5px solid #4d6bfe;
      will-change: transform, opacity;
      animation: dsh-tk-ee-click var(--ee-dur, 500ms) ease-out var(--ee-delay, 0ms) both;
    }
    .dsh-tk-ee-ling {
      position: fixed;
      width: 16px;
      height: 14px;
      margin-left: -8px;
      margin-top: -7px;
      will-change: transform, opacity;
      animation: dsh-tk-ee-zerg var(--ee-dur, 500ms) cubic-bezier(0.2, 0.9, 0.3, 1) var(--ee-delay, 0ms) both;
      filter: drop-shadow(0 1px 2px rgba(124, 58, 237, 0.35));
    }
    .dsh-tk-ee-sear {
      position: fixed;
      border-radius: 4px;
      background: radial-gradient(circle at 50% 65%, rgba(251, 146, 60, 0.55), rgba(239, 68, 68, 0.16) 70%, transparent 100%);
      will-change: transform, opacity;
      animation: dsh-tk-ee-sizzle var(--ee-dur, 500ms) ease-out var(--ee-delay, 0ms) both;
    }
    .dsh-tk-ee-steam {
      position: fixed;
      width: 22px;
      height: 28px;
      margin-left: -11px;
      margin-top: -24px;
      will-change: transform, opacity;
      animation: dsh-tk-ee-steam var(--ee-dur, 500ms) ease-out both;
    }
    @keyframes dsh-tk-ee-swarm {
      0% { opacity: 0; transform: translate(var(--ee-dx, 0px), var(--ee-dy, -22px)) scale(0.72) rotate(var(--ee-rot, -8deg)); }
      30% { opacity: 1; transform: translate(2px, -3px) scale(1.02) rotate(0deg); }
      52% { opacity: 1; transform: translate(0px, 1px) scale(0.86) rotate(-4deg); }
      72% { opacity: 1; transform: translate(0px, -2px) scale(1) rotate(0deg); }
      100% { opacity: 0; transform: translate(calc(var(--ee-dx, 0px) * -0.25), -14px) scale(0.75) rotate(6deg); }
    }
    @keyframes dsh-tk-ee-click {
      0%, 42% { opacity: 0; transform: scale(0.2); }
      54% { opacity: 0.9; transform: scale(0.85); }
      100% { opacity: 0; transform: scale(1.85); }
    }
    @keyframes dsh-tk-ee-zerg {
      0% { opacity: 0; transform: translate(var(--ee-dx, -34px), var(--ee-dy, 10px)) scale(0.65) rotate(var(--ee-rot, 12deg)); }
      35% { opacity: 1; transform: translate(2px, -2px) scale(1.08) rotate(calc(var(--ee-rot, 12deg) * -0.3)); }
      55% { opacity: 1; transform: translate(-2px, 1px) scale(0.95) rotate(6deg); }
      74% { opacity: 1; transform: translate(1px, -1px) scale(1.04) rotate(-5deg); }
      100% { opacity: 0; transform: translate(calc(var(--ee-dx, -34px) * -0.45), -10px) scale(0.7) rotate(0deg); }
    }
    @keyframes dsh-tk-ee-sizzle {
      0% { opacity: 0; transform: translateY(2px) scale(0.82); }
      28% { opacity: 1; transform: translateY(-2px) scale(1.16); }
      55% { opacity: 0.9; transform: translateY(1px) scale(1.02); }
      100% { opacity: 0; transform: translateY(-5px) scale(0.9); }
    }
    @keyframes dsh-tk-ee-steam {
      0% { opacity: 0; transform: translateY(6px) scale(0.7); }
      30% { opacity: 0.95; transform: translateY(-4px) scale(1); }
      100% { opacity: 0; transform: translateY(-20px) scale(1.15); }
    }
    @media (prefers-reduced-motion: reduce) {
      .dsh-tk-ee-layer { display: none !important; }
    }
  `
  doc.head.appendChild(style)
}

function svgEl(doc, tag, attrs = {}) {
  const el = doc.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  return el
}

function createPointerSvg(doc, accent) {
  const svg = svgEl(doc, 'svg', { viewBox: '0 0 14 16', width: 14, height: 16, fill: 'none' })
  svg.appendChild(svgEl(doc, 'path', {
    d: 'M1.5 1.2L1.8 13.4L5.2 10.3L7.5 14.8L9.6 13.7L7.3 9.2L12.1 8.8L1.5 1.2Z',
    fill: accent,
    stroke: '#ffffff',
    'stroke-width': '1.2',
    'stroke-linejoin': 'round',
  }))
  return svg
}

function createZerglingSvg(doc, accent) {
  const svg = svgEl(doc, 'svg', { viewBox: '0 0 18 15', width: 16, height: 14, fill: 'none' })
  // Stylized four-legged insectoid critter silhouette
  svg.appendChild(svgEl(doc, 'ellipse', { cx: 9, cy: 8.5, rx: 4.5, ry: 3.1, fill: accent }))
  svg.appendChild(svgEl(doc, 'circle', { cx: 13.2, cy: 7.2, r: 2.1, fill: accent }))
  svg.appendChild(svgEl(doc, 'circle', { cx: 14, cy: 6.7, r: 0.65, fill: '#fef08a' }))
  svg.appendChild(svgEl(doc, 'path', {
    d: 'M6 6.2L3.5 3.2M9 5.5L8.2 2.4M11.5 6L13.5 3.5M6 10.8L3.6 13.6M9.5 11.4L9 14.1M12 10.6L14.5 13.2',
    stroke: accent,
    'stroke-width': '1.4',
    'stroke-linecap': 'round',
  }))
  return svg
}

function createSteamSvg(doc) {
  const svg = svgEl(doc, 'svg', { viewBox: '0 0 24 28', width: 22, height: 28, fill: 'none' })
  svg.appendChild(svgEl(doc, 'path', {
    d: 'M7 24C5 19.5 9.5 16 7.5 11.5C6.2 8.8 8 6 9.5 4',
    stroke: '#fb923c',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-opacity': '0.88',
  }))
  svg.appendChild(svgEl(doc, 'path', {
    d: 'M13.5 25C11.5 20 16.5 16.5 14 11.5C12.8 8.8 14.5 5.5 16 3',
    stroke: '#f97316',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-opacity': '0.82',
  }))
  svg.appendChild(svgEl(doc, 'path', {
    d: 'M19 23C17.8 19.5 21 17 19.2 13',
    stroke: '#fdba74',
    'stroke-width': '1.5',
    'stroke-linecap': 'round',
    'stroke-opacity': '0.78',
  }))
  return svg
}

function renderBurst(doc, effect, letters) {
  ensureEasterEggStyles(doc)
  const layer = doc.createElement('div')
  layer.className = 'dsh-tk-ee-layer'
  layer.setAttribute('aria-hidden', 'true')
  layer.setAttribute('data-tweakeroo-easter-egg', effect)

  if (effect === 'swarm') {
    const count = letters.length
    letters.forEach((item, idx) => {
      const cx = item.rect.left + item.rect.width * 0.5
      const cy = item.rect.top + item.rect.height * 0.55
      const angle = ((idx / Math.max(1, count)) * Math.PI * 1.4) - Math.PI * 0.85
      const dx = Math.round(Math.cos(angle) * 28)
      const dy = Math.round(Math.sin(angle) * 24 - 10)
      const rot = Math.round((idx - count / 2) * 5)
      const delay = idx * 20
      const accent = item.wordIndex === 0 ? '#2563eb' : '#4d6bfe'

      const pointer = doc.createElement('div')
      pointer.className = 'dsh-tk-ee-pointer'
      pointer.style.left = `${cx}px`
      pointer.style.top = `${cy}px`
      pointer.style.setProperty('--ee-dx', `${dx}px`)
      pointer.style.setProperty('--ee-dy', `${dy}px`)
      pointer.style.setProperty('--ee-rot', `${rot}deg`)
      pointer.style.setProperty('--ee-delay', `${delay}ms`)
      pointer.style.setProperty('--ee-dur', '460ms')
      pointer.appendChild(createPointerSvg(doc, accent))
      layer.appendChild(pointer)

      const ripple = doc.createElement('div')
      ripple.className = 'dsh-tk-ee-ripple'
      ripple.style.left = `${cx}px`
      ripple.style.top = `${cy}px`
      ripple.style.setProperty('--ee-delay', `${delay}ms`)
      ripple.style.setProperty('--ee-dur', '460ms')
      layer.appendChild(ripple)
    })
  } else if (effect === 'zerg') {
    const firstWordEnd = letters.reduce((acc, item, i) => (item.wordIndex === 0 ? i : acc), 0)
    const rawAnchors = [firstWordEnd, 0, letters.length - 1, Math.min(letters.length - 1, firstWordEnd + 1)]
    const anchors = [...new Set(rawAnchors)].map((i) => letters[i]).filter(Boolean)
    const palette = ['#7c3aed', '#a855f7', '#db2777', '#9333ea']
    anchors.forEach((item, idx) => {
      const cx = item.rect.left + item.rect.width * 0.5
      const cy = item.rect.top + item.rect.height * 0.5
      const fromLeft = idx % 2 === 0
      const dx = fromLeft ? -34 - idx * 4 : 34 + idx * 4
      const dy = idx < 2 ? -14 : 14
      const ling = doc.createElement('div')
      ling.className = 'dsh-tk-ee-ling'
      ling.style.left = `${cx}px`
      ling.style.top = `${cy}px`
      ling.style.setProperty('--ee-dx', `${dx}px`)
      ling.style.setProperty('--ee-dy', `${dy}px`)
      ling.style.setProperty('--ee-rot', `${fromLeft ? 14 : -14}deg`)
      ling.style.setProperty('--ee-delay', `${idx * 26}ms`)
      ling.style.setProperty('--ee-dur', '460ms')
      ling.appendChild(createZerglingSvg(doc, palette[idx % palette.length]))
      layer.appendChild(ling)
    })
  } else {
    letters.forEach((item, idx) => {
      const sear = doc.createElement('div')
      sear.className = 'dsh-tk-ee-sear'
      sear.style.left = `${item.rect.left - 1}px`
      sear.style.top = `${item.rect.top - 1}px`
      sear.style.width = `${item.rect.width + 2}px`
      sear.style.height = `${item.rect.height + 2}px`
      sear.style.setProperty('--ee-delay', `${idx * 20}ms`)
      sear.style.setProperty('--ee-dur', '460ms')
      layer.appendChild(sear)
    })
    let steamAnchor = letters[Math.floor(letters.length / 2)]
    for (let i = letters.length - 1; i >= 0; i--) {
      if (letters[i].lower === 'o') {
        steamAnchor = letters[i]
        break
      }
    }
    if (steamAnchor) {
      const steam = doc.createElement('div')
      steam.className = 'dsh-tk-ee-steam'
      steam.style.left = `${steamAnchor.rect.left + steamAnchor.rect.width * 0.5}px`
      steam.style.top = `${steamAnchor.rect.top}px`
      steam.style.setProperty('--ee-dur', '500ms')
      steam.appendChild(createSteamSvg(doc))
      layer.appendChild(steam)
    }
  }

  doc.body.appendChild(layer)
  return layer
}

function ComposerEasterEggAnchor({ store }) {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const card = ref.current?.closest?.('[data-composer-card]')
    if (!card) return
    const doc = card.ownerDocument
    const win = doc?.defaultView
    const activeBursts = new Map()

    const clearBurst = (effect) => {
      const entry = activeBursts.get(effect)
      if (!entry) return
      clearTimeout(entry.timer)
      entry.layer.remove()
      activeBursts.delete(effect)
    }

    const clearAll = () => {
      for (const key of [...activeBursts.keys()]) clearBurst(key)
    }

    const onVisibilityChange = () => {
      if (doc.hidden) clearAll()
    }

    const onInput = (event) => {
      if (!store.getSnapshot().composerEasterEggs) return
      if (event.isComposing) return
      if (typeof event.inputType === 'string' && event.inputType && !event.inputType.startsWith('insert')) return
      if (win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return

      const root = event.target?.closest?.('[contenteditable="true"]')
      if (!root || !card.contains(root)) return
      const selection = doc.getSelection?.()
      if (!selection?.isCollapsed || !selection.anchorNode || !root.contains(selection.anchorNode)) return

      const { text, segments } = collectLineSegments(root, selection.anchorNode, selection.anchorOffset)
      const hit = matchComposerEasterEgg(text)
      if (!hit) return

      const letters = measurePhraseLetterRects(doc, segments, hit.start, hit.text)
      if (letters.length === 0) return

      clearBurst(hit.effect)
      const layer = renderBurst(doc, hit.effect, letters)
      const timer = setTimeout(() => clearBurst(hit.effect), EASTER_EGG_BURST_MS)
      activeBursts.set(hit.effect, { layer, timer })
    }

    card.addEventListener('input', onInput, true)
    doc.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      card.removeEventListener('input', onInput, true)
      doc.removeEventListener('visibilitychange', onVisibilityChange)
      clearAll()
    }
  }, [store])

  return React.createElement('span', { ref, hidden: true })
}

export function installComposerEasterEggs(ctx, store) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register) return () => {}
  const name = 'conversation.input.overlay'
  const register = () => slots.register(
    { name, id: 'tweakeroo-easter-eggs', order: 65 },
    (props) => React.createElement(ComposerEasterEggAnchor, { ...props, store }),
  )
  let release
  function sync() {
    const enabled = store.getSnapshot().composerEasterEggs === true
    if (!enabled) {
      release?.()
      release = undefined
    } else if (!release) {
      release = slots.inject ? slots.inject(name, register) : register()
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
