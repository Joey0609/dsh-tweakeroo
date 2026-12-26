import { t } from '../../core/i18n.js'
import { mountFeatureDemo } from './player.js'

const demoSurface = 'var(--dsw-alias-bg-layer-2, var(--ds-surface-card, Canvas))'
const demoBorder = '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, ButtonBorder))'
const demoAccent = 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, Highlight))'

// Prefer the space above the trigger, keeping the pointer near the leading third.
export function featureDemoPlacement(anchor, width, height, viewportWidth, viewportHeight) {
  const edge = 10
  const gap = 10
  const center = anchor.left + anchor.width / 2
  const left = Math.max(edge, Math.min(center - width * 0.28, viewportWidth - width - edge))
  const above = anchor.top - gap - edge
  const below = viewportHeight - anchor.bottom - gap - edge
  const up = height <= above || above >= below
  const maxHeight = Math.max(0, up ? above : below)
  return {
    left,
    top: up ? anchor.top - gap - Math.min(height, maxHeight) : anchor.bottom + gap,
    pointer: Math.max(16, Math.min(center - left, width - 16)),
    up,
    maxHeight,
  }
}

export function createFeatureDemoButton(R) {
  const h = R.createElement
  return function FeatureDemoButton({ id, title, description }) {
    const [open, setOpen] = R.useState(false)
    const triggerRef = R.useRef(null)
    const popoverRef = R.useRef(null)
    const stageRef = R.useRef(null)
    const tooltipId = R.useId()
    const english = t('demo.locale') === 'en'

    R.useLayoutEffect(() => {
      if (!open) return
      const button = triggerRef.current
      const panel = popoverRef.current
      const viewport = stageRef.current
      const content = viewport.parentElement
      const arrow = panel.firstElementChild
      const doc = button.ownerDocument
      const win = doc.defaultView
      const close = () => setOpen(false)
      let placed = false
      const position = () => {
        // Read the complete geometry together, before changing any styles.
        const anchor = button.getBoundingClientRect()
        const { left, top, pointer, up, maxHeight } = featureDemoPlacement(
          anchor, panel.offsetWidth, content.scrollHeight + 2, doc.documentElement.clientWidth, win.innerHeight,
        )
        const animate = !placed && !win.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        content.style.maxHeight = `${Math.max(0, maxHeight - 2)}px`
        panel.style.left = `${left}px`
        panel.style.top = `${top}px`
        arrow.style.left = `${pointer - 1}px`
        arrow.style.top = up ? '100%' : '0'
        arrow.style.transform = `translate(-50%, -50%) rotate(${up ? 135 : -45}deg)`
        if (placed) return
        placed = true
        panel.style.opacity = '1'
        if (animate) {
          panel.animate?.([{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: 150, easing: 'ease-out' })
        }
      }
      const onViewportChange = event => { if (placed && event.target !== content) position() }
      const outside = (event) => !button.contains(event.target) && !panel.contains(event.target)
      const onClick = (event) => {
        if (!outside(event)) return
        if (event.target.closest?.('[data-tweakeroo-switch]')) {
          event.preventDefault()
          event.stopPropagation()
        }
        close()
      }
      const onKey = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
          button.focus({ preventScroll: true })
        } else if (event.key === 'Tab') {
          close()
        } else if (event.target === button && (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
          content.scrollHeight > content.clientHeight) {
          event.preventDefault()
          content.scrollTop += event.key === 'ArrowDown' ? 40 : -40
        }
      }

      // Initial ResizeObserver delivery runs after layout and before paint. Observe
      // the natural description size, not the panel height we clamp in position().
      if (!win.ResizeObserver) panel.showPopover?.() // Legacy sizing needs a visible container.
      const unmount = mountFeatureDemo(viewport, id, english, { position, targets: [button, content.lastElementChild] })
      try {
        if (win.ResizeObserver) panel.showPopover?.()
      } catch (error) {
        unmount()
        throw error
      }
      const visibility = new win.IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) close()
      })
      visibility.observe(button)
      win.addEventListener('scroll', onViewportChange, true)
      if (win.ResizeObserver) win.addEventListener('resize', onViewportChange)
      win.addEventListener('click', onClick, true)
      win.addEventListener('keydown', onKey, true)
      return () => {
        win.removeEventListener('scroll', onViewportChange, true)
        win.removeEventListener('resize', onViewportChange)
        win.removeEventListener('click', onClick, true)
        win.removeEventListener('keydown', onKey, true)
        visibility.disconnect()
        unmount()
        panel.hidePopover?.()
      }
    }, [open, id, english])

    return h(R.Fragment, null,
      h('button', {
        type: 'button', ref: triggerRef, 'data-tweakeroo-demo': id,
        'aria-label': t('demo.label', { title }), 'aria-expanded': open,
        'aria-describedby': open ? tooltipId : undefined,
        onClick: (event) => {
          event.stopPropagation()
          event.currentTarget.focus({ preventScroll: true })
          setOpen(!open)
        },
        style: {
          display: 'inline-grid', flexShrink: 0, placeItems: 'center', verticalAlign: 'middle',
          width: 24, height: 24, margin: '-3px -3px -2px 3px', padding: 0,
          cursor: 'pointer', touchAction: 'manipulation', border: 0, borderRadius: '50%',
          color: demoAccent, outlineOffset: 1,
          background: open ? 'color-mix(in srgb, currentColor 12%, transparent)' : undefined,
        },
      }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('circle', { cx: 8, cy: 8, r: 6.7, stroke: 'currentColor', strokeWidth: 1.3, fill: open ? 'currentColor' : 'none' }),
        h('path', { d: 'M6.3 4.6 11.5 8l-5.2 3.4Z', fill: open ? demoSurface : 'currentColor' }),
      )),
      open && h('span', {
        ref: popoverRef, id: tooltipId, popover: 'manual', role: 'tooltip', 'data-tweakeroo-popover': id,
        style: {
          position: 'fixed', inset: 'auto', margin: 0, padding: 0, overflow: 'visible', zIndex: 1000, opacity: 0,
          width: 'min(382px, 100% - 20px)', boxSizing: 'border-box', borderRadius: 12,
          background: demoSurface, border: demoBorder, color: 'var(--dsw-alias-label-primary, CanvasText)',
          boxShadow: '0 6px 24px rgba(0,0,0,.16)',
        },
      },
      h('span', { 'aria-hidden': true, style: {
        position: 'absolute', width: 12, height: 12, boxSizing: 'border-box',
        background: demoSurface, borderTop: demoBorder, borderRight: demoBorder,
      } }),
      h('span', { style: {
        display: 'block', boxSizing: 'border-box', overflowY: 'auto', overscrollBehavior: 'contain',
        padding: 10, borderRadius: 'inherit',
      } },
      h('span', { ref: stageRef, 'aria-hidden': true, style: {
        display: 'block', position: 'relative', overflow: 'hidden', width: '100%', aspectRatio: '360 / 180', borderRadius: 8,
      } }),
      h('span', { style: {
        display: 'block', margin: '10px 4px 2px', fontSize: 13, lineHeight: 1.55, overflowWrap: 'anywhere',
      } }, description))),
    )
  }
}
