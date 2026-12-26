// Assigning even an identical textContent replaces the text node in Chromium.
export function setDemoText(node, value) {
  if (node.textContent !== value) node.textContent = value
}

// Deliberately local to the preview. The pointer never dispatches input.
export function demoPointer(root) {
  const pointer = root.ownerDocument.createElement('div')
  pointer.style.cssText = 'position:absolute;left:0;top:0;z-index:20;pointer-events:none;width:0;height:0;opacity:0'
  const ring = root.ownerDocument.createElement('span')
  ring.style.cssText = 'position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--ds-accent-primary,#4d6bfe);background:color-mix(in srgb,var(--ds-accent-primary,#4d6bfe) 14%,transparent)'
  const arrow = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
  arrow.setAttribute('viewBox', '0 0 20 25')
  arrow.style.cssText = 'position:absolute;left:-1px;top:-1px;width:17px;height:21px;filter:drop-shadow(0 1px 1px #0004);transform-origin:1px 1px'
  const shape = root.ownerDocument.createElementNS(arrow.namespaceURI, 'path')
  shape.setAttribute('d', 'M1 1 3 21 8 16 12 24 16 22 12 14 19 13Z')
  shape.setAttribute('fill', '#151821')
  shape.setAttribute('stroke', 'white')
  shape.setAttribute('stroke-linejoin', 'round')
  shape.setAttribute('stroke-width', '1.5')
  arrow.appendChild(shape)
  pointer.append(ring, arrow)
  root.appendChild(pointer)
  return (x, y, press = 0, opacity = 1) => {
    pointer.style.transform = `translate3d(${x}px,${y}px,0)`
    pointer.style.opacity = String(opacity)
    arrow.style.transform = `scale(${1 - press * 0.14})`
    ring.style.transform = `scale(${0.68 + 0.44 * press})`
    ring.style.opacity = String(press)
  }
}
