export function createLanScene(root, id, en) {
  const accent = 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
  const border = 'var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128,128,128,.2)))'
  const divider = 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128,128,128,.16)))'
  const doc = root.ownerDocument
  function box(parent, css, text) {
    const node = doc.createElement('div')
    node.style.cssText = `box-sizing:border-box;${css}`
    if (text) node.textContent = text
    parent.appendChild(node)
    return node
  }
  function icon(parent, size, path, stroke = 1.8) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('width', size)
    svg.setAttribute('height', size)
    const lines = doc.createElementNS(svg.namespaceURI, 'path')
    lines.setAttribute('fill', 'none')
    lines.setAttribute('stroke', 'currentColor')
    lines.setAttribute('stroke-width', stroke)
    lines.setAttribute('stroke-linecap', 'round')
    lines.setAttribute('stroke-linejoin', 'round')
    lines.setAttribute('d', path)
    svg.appendChild(lines)
    parent.appendChild(svg)
  }

  const stage = box(root, 'position:absolute;inset:0;pointer-events:none;user-select:none;font-size:12px;line-height:18px;text-align:left')
  stage.setAttribute('aria-hidden', 'true')
  const card = box(stage, `position:absolute;left:100px;top:10px;width:160px;height:160px;border:1px solid ${border};border-radius:12px;background:var(--ds-surface-card,transparent)`)
  const row = box(card, 'height:44px;padding:0 12px;display:flex;align-items:center;justify-content:space-between;font-size:13.5px;font-weight:500;line-height:20px', en ? 'LAN Access' : '局域网访问')
  const toggle = box(row, `width:40px;height:22px;border-radius:99px;background:${accent};padding:2px`)
  box(toggle, 'width:18px;height:18px;margin-left:18px;border-radius:50%;background:white;box-shadow:0 1px 2px rgba(0,0,0,.22)')
  box(card, `height:1px;margin:0 16px;background:${divider}`)
  const tile = box(card, 'position:relative;margin:11px auto;width:90px;height:90px;display:grid;place-items:center;border-radius:14px;background:white;border:1px solid rgba(128,128,128,.2);box-shadow:0 2px 10px rgba(0,0,0,.05);color:#171717')
  // A 24x24 stencil (an impossible QR size), never an encoded URL or credential.
  let pattern = ''
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const corner = x < 8 && y < 8 || x >= 16 && y < 8 || x < 8 && y >= 16
      const radius = Math.max(Math.abs(x - (x >= 16 ? 20 : 3)), Math.abs(y - (y >= 16 ? 20 : 3)))
      if (corner ? radius === 3 || radius <= 1 : Math.sin(13 * y + 7 * x + x * y) > 0) {
        pattern += `M${x} ${y + .5}h1`
      }
    }
  }
  icon(tile, 72, pattern, 1)
  tile.firstElementChild.firstElementChild.setAttribute('stroke-linecap', 'butt')
  const scanner = box(tile, `position:absolute;left:4px;right:4px;top:6px;height:2px;background:${accent};box-shadow:0 0 6px ${accent};border-radius:2px`)

  const phone = box(stage, `position:absolute;left:182px;top:10px;width:168px;height:240px;border:3px solid color-mix(in srgb,currentColor 65%,transparent);border-radius:22px;background:var(--dsw-alias-bg-layer-2,var(--ds-surface-card,transparent));overflow:hidden`)
  box(phone, 'width:40px;height:5px;margin:7px auto 5px;background:currentColor;border-radius:5px;opacity:.8')
  const header = box(phone, `height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;border-bottom:1px solid ${divider};font-weight:500`)
  icon(header, 16, 'M3 6H21 M3 12H16 M3 18H21')
  box(header, '', en ? 'Code review' : '代码审查')
  icon(header, 16, 'M13 5H5Q3 5 3 7V19Q3 21 5 21H17Q19 21 19 19V11 M9 15L10 11L19 2L22 5L13 14Z')
  const message = box(phone, 'width:fit-content;margin:10px 9px 8px auto;padding:5px 10px;border-radius:14px;background:var(--dsw-alias-surface-2,rgba(128,128,128,.13))', en ? 'Did the tests pass?' : '测试通过了吗？')
  const reply = box(phone, 'margin:0 12px 12px', en ? 'All 12 tests passed.' : '12 项测试全部通过。')
  const composer = box(phone, `margin:0 8px;border:1px solid ${border};border-radius:15px;height:56px;display:flex;justify-content:space-between;padding:10px;background:var(--dsw-specific-input-major,transparent)`)
  icon(composer, 16, 'M4 12H20 M12 4V20')
  icon(composer, 16, 'M5 11L12 4L19 11 M12 4V20')

  function seek(p) {
    const progress = (a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)))
    const enter = (a, b) => 1 - (1 - progress(a, b)) ** 3
    scanner.style.opacity = String(progress(.09, .13) * (1 - progress(.36, .41)))
    scanner.style.transform = `translateY(${74 * progress(.1, .39)}px)`
    const slide = enter(.39, .56)
    card.style.transform = `translateX(${-90 * slide}px)`
    phone.style.opacity = String(progress(.43, .53))
    phone.style.transform = `translateY(${170 * (1 - enter(.43, .59))}px)`
    message.style.opacity = String(progress(.54, .61))
    reply.style.opacity = String(progress(.66, .74))
    reply.style.transform = `translateY(${6 * (1 - enter(.66, .74))}px)`
  }
  seek(0)
  return { seek, destroy() { stage.remove() } }
}
