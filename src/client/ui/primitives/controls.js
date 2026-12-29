// Core UI control primitives for dsh-tweakeroo "更多设置" pages.

import { t } from '../../core/i18n.js'
import { createFeatureDemoButton } from '../demos/tooltip.js'
import { FEATURE_SCENES } from '../demos/player.js'

export function createBasicPrimitives(R) {
  const h = R.createElement
  const FeatureDemoButton = createFeatureDemoButton(R)

  function ToggleSwitch({ checked, onChange, disabled, ariaLabel }) {
    return h(
      'button',
      {
        type: 'button',
        role: 'switch',
        'data-tweakeroo-switch': '',
        disabled: Boolean(disabled),
        'aria-checked': Boolean(checked),
        'aria-label': ariaLabel,
        onClick: () => { if (!disabled) onChange(!checked) },
        style: {
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          width: 40,
          height: 22,
          padding: 2,
          borderRadius: 999,
          border: 'none',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
          flexShrink: 0,
          transition: 'background-color 160ms ease',
          backgroundColor: checked
            ? 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
            : 'var(--dsw-alias-state-idle-primary, rgba(128, 128, 128, 0.35))',
        },
      },
      h('span', {
        style: {
          display: 'block',
          width: 18,
          height: 18,
          borderRadius: '50%',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.22)',
          transition: 'transform 160ms ease',
          transform: checked ? 'translateX(18px)' : 'translateX(0px)',
        },
      }),
    )
  }

  function PillTabs({ tabs, activeId, onChange, searching }) {
    const trackRef = R.useRef ? R.useRef(null) : { current: null }
    const indicatorRef = R.useRef ? R.useRef(null) : { current: null }
    const dragRef = R.useRef
      ? R.useRef({
        active: false,
        dragging: false,
        pointerId: null,
        startX: 0,
        baseLeft: 0,
        currentLeft: 0,
        slotWidth: 0,
        innerWidth: 0,
        lastX: 0,
        velocity: 0,
      })
      : { current: { active: false, dragging: false } }
    const [draggingUi, setDraggingUi] = R.useState ? R.useState(false) : [false, () => {}]
    const count = Math.max(1, tabs.length)
    const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeId))

    const SPRING_TRANSITION = 'transform 260ms cubic-bezier(0.32, 1.45, 0.56, 1), box-shadow 180ms ease'

    const clampWithRubberBand = (val, min, max) => {
      if (val < min) return min - Math.min(16, (min - val) * 0.25)
      if (val > max) return max + Math.min(16, (val - max) * 0.25)
      return val
    }

    const onPointerDown = (event) => {
      if (event.button !== undefined && event.button !== 0) return
      const track = trackRef.current
      if (!track || typeof track.getBoundingClientRect !== 'function') return
      const rect = track.getBoundingClientRect()
      const innerWidth = Math.max(1, rect.width - 8)
      const slotWidth = innerWidth / count
      const relX = event.clientX - (rect.left + 4)
      const pressedIndex = Math.max(0, Math.min(count - 1, Math.floor(relX / slotWidth)))
      // Start dragging from where the pointer is: if grabbing the active pill, keep its exact
      // offset (no jump); if dragging from another tab, start from that tab's slot without center-snapping.
      const baseLeft = pressedIndex === activeIndex ? activeIndex * slotWidth : pressedIndex * slotWidth
      dragRef.current = {
        active: true,
        dragging: false,
        pointerId: event.pointerId,
        startX: event.clientX,
        lastX: event.clientX,
        velocity: 0,
        baseLeft,
        currentLeft: baseLeft,
        slotWidth,
        innerWidth,
      }
    }

    const onPointerMove = (event) => {
      const d = dragRef.current
      if (!d.active) return
      const dx = event.clientX - d.startX
      if (!d.dragging) {
        if (Math.abs(dx) < 3) return
        d.dragging = true
        setDraggingUi(true)
        try { trackRef.current?.setPointerCapture?.(d.pointerId) } catch { /* ignore */ }
      }
      const stepDx = event.clientX - d.lastX
      d.lastX = event.clientX
      d.velocity = d.velocity * 0.6 + stepDx * 0.4

      const maxLeft = d.innerWidth - d.slotWidth
      const rawLeft = d.baseLeft + dx
      const nextLeft = clampWithRubberBand(rawLeft, 0, maxLeft)
      d.currentLeft = nextLeft

      // Subtle velocity-driven Q-bounce squash & stretch at 60/120fps with zero React re-renders.
      const stretch = Math.min(0.08, Math.abs(d.velocity) * 0.004)
      const sx = 1.02 + stretch
      const sy = 0.98 - stretch * 0.6
      const el = indicatorRef.current
      if (el) {
        el.style.transition = 'none'
        el.style.width = `${d.slotWidth}px`
        el.style.transform = `translate3d(${nextLeft}px, 0, 0) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`
        el.style.boxShadow = '0 3px 10px rgba(0, 0, 0, 0.16)'
      }
    }

    const finishDrag = () => {
      const d = dragRef.current
      if (!d.active) return
      const wasDragging = d.dragging
      d.active = false
      d.dragging = false
      if (wasDragging) {
        try { trackRef.current?.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
        // Snap to whichever slot the pill visually occupies (with slight velocity throw).
        const projectedLeft = d.currentLeft + d.velocity * 2.2
        const targetIdx = Math.max(0, Math.min(count - 1, Math.round(projectedLeft / Math.max(1, d.slotWidth))))
        const targetTab = tabs[targetIdx]
        const el = indicatorRef.current
        if (el) {
          el.style.transition = SPRING_TRANSITION
          el.style.width = `calc((100% - 8px) / ${count})`
          el.style.transform = `translate3d(${targetIdx * 100}%, 0, 0) scaleX(1) scaleY(1)`
          el.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.12)'
        }
        setDraggingUi(false)
        if (targetTab && targetTab.id !== activeId) {
          onChange(targetTab.id)
        }
      }
    }

    const indicatorStyle = {
      position: 'absolute',
      top: 4,
      bottom: 4,
      left: 4,
      width: `calc((100% - 8px) / ${count})`,
      borderRadius: 8,
      boxSizing: 'border-box',
      pointerEvents: 'none',
      backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
      border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
      boxShadow: '0 1px 4px rgba(0, 0, 0, 0.14)',
      transform: `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
      transition: SPRING_TRANSITION,
      willChange: 'transform',
    }

    return h(
      'div',
      {
        ref: trackRef,
        role: 'tablist',
        onPointerDown,
        onPointerMove,
        onPointerUp: finishDrag,
        onPointerCancel: finishDrag,
        style: {
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
          padding: 4,
          borderRadius: 11,
          userSelect: 'none',
          touchAction: 'none',
          cursor: draggingUi ? 'grabbing' : 'pointer',
          backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.11)))',
          border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.15)))',
        },
      },
      h('div', { ref: indicatorRef, 'aria-hidden': 'true', style: indicatorStyle }),
      tabs.map((tab) => {
        const active = tab.id === activeId
        return h(
          'button',
          {
            key: tab.id,
            type: 'button',
            role: 'tab',
            title: tab.label,
            'aria-label': tab.label,
            'aria-selected': active,
            onClick: () => {
              if (searching || tab.id !== activeId) onChange(tab.id)
            },
            style: {
              position: 'relative',
              zIndex: 1,
              minWidth: 0,
              padding: '6px 8px',
              borderRadius: 8,
              border: 'none',
              fontSize: 13,
              fontWeight: active ? 600 : 500,
              lineHeight: '18px',
              cursor: draggingUi ? 'grabbing' : 'pointer',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              backgroundColor: 'transparent',
              transition: 'color 150ms ease, transform 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
              transform: active && !draggingUi ? 'scale(1.02)' : 'scale(1)',
              color: active
                ? 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'
                : 'var(--dsw-alias-label-secondary, var(--ds-text-secondary, rgba(128, 128, 128, 0.9)))',
            },
          },
          tab.shortLabel && tab.shortLabel !== tab.label
            ? [h('span', { key: 'full', 'data-full-label': '' }, tab.label), h('span', { key: 'short', 'data-short-label': '' }, tab.shortLabel)]
            : tab.label,
        )
      }),
    )
  }

  function SegmentedControl({ options, value, onChange, disabled }) {
    const trackRef = R.useRef ? R.useRef(null) : { current: null }
    const indicatorRef = R.useRef ? R.useRef(null) : { current: null }
    const btnRefs = R.useRef ? R.useRef([]) : { current: [] }
    const dragRef = R.useRef
      ? R.useRef({
        active: false,
        dragging: false,
        pointerId: null,
        startX: 0,
        lastX: 0,
        velocity: 0,
        baseLeft: 0,
        currentLeft: 0,
        pillWidth: 0,
        maxLeft: 0,
        slots: [],
      })
      : { current: { active: false, dragging: false } }
    const [draggingUi, setDraggingUi] = R.useState ? R.useState(false) : [false, () => {}]
    const [pillBox, setPillBox] = R.useState ? R.useState(null) : [null, () => {}]

    const count = Math.max(1, options.length)
    const activeIndex = Math.max(0, options.findIndex((o) => o.value === value))
    const SPRING_TRANSITION = 'transform 260ms cubic-bezier(0.32, 1.45, 0.56, 1), width 260ms cubic-bezier(0.32, 1.45, 0.56, 1), box-shadow 180ms ease'

    const measureSlots = () => {
      const track = trackRef.current
      if (track && typeof track.offsetWidth === 'number' && track.offsetWidth <= 0) return null
      const slots = []
      for (let i = 0; i < options.length; i++) {
        const btn = btnRefs.current[i]
        if (btn && typeof btn.offsetLeft === 'number' && btn.offsetWidth > 0) {
          slots.push({ left: Math.max(0, btn.offsetLeft - 2), width: btn.offsetWidth })
        }
      }
      return slots.length === options.length ? slots : null
    }

    const syncPillBox = () => {
      const slots = measureSlots()
      if (slots && slots[activeIndex]) {
        const target = slots[activeIndex]
        setPillBox((prev) => (prev && prev.left === target.left && prev.width === target.width ? prev : target))
      }
    }

    if (typeof R.useEffect === 'function') {
      R.useEffect(() => {
        syncPillBox()
        let rafId = null
        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(syncPillBox)
        }
        let ro = null
        const track = trackRef.current
        if (track && typeof ResizeObserver === 'function') {
          ro = new ResizeObserver(syncPillBox)
          ro.observe(track)
        }
        return () => {
          if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
          if (ro) ro.disconnect()
        }
      }, [activeIndex, options.map((o) => String(o.label)).join('|')])
    }

    const clampWithRubberBand = (val, min, max) => {
      if (val < min) return min - Math.min(10, (min - val) * 0.25)
      if (val > max) return max + Math.min(10, (val - max) * 0.25)
      return val
    }

    const findNearestSlotIndex = (left, pillWidth, slots) => {
      const center = left + pillWidth * 0.5
      let bestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < slots.length; i++) {
        const slotCenter = slots[i].left + slots[i].width * 0.5
        const dist = Math.abs(center - slotCenter)
        if (dist < bestDist) {
          bestDist = dist
          bestIdx = i
        }
      }
      return bestIdx
    }

    const onPointerDown = (event) => {
      if (disabled) return
      if (event.button !== undefined && event.button !== 0) return
      const track = trackRef.current
      if (!track || typeof track.getBoundingClientRect !== 'function') return
      const slots = measureSlots()
      if (!slots || slots.length === 0) return
      const rect = track.getBoundingClientRect()
      const relX = event.clientX - (rect.left + 2)
      let pressedIndex = activeIndex
      for (let i = 0; i < slots.length; i++) {
        if (relX >= slots[i].left && relX <= slots[i].left + slots[i].width) {
          pressedIndex = i
          break
        }
      }
      const startSlot = slots[pressedIndex] || slots[activeIndex] || slots[0]
      const lastSlot = slots[slots.length - 1]
      const maxLeft = Math.max(0, lastSlot.left + lastSlot.width - startSlot.width)
      dragRef.current = {
        active: true,
        dragging: false,
        pointerId: event.pointerId,
        startX: event.clientX,
        lastX: event.clientX,
        velocity: 0,
        baseLeft: startSlot.left,
        currentLeft: startSlot.left,
        pillWidth: startSlot.width,
        maxLeft,
        slots,
      }
    }

    const onPointerMove = (event) => {
      const d = dragRef.current
      if (!d.active || disabled) return
      const dx = event.clientX - d.startX
      if (!d.dragging) {
        if (Math.abs(dx) < 3) return
        d.dragging = true
        setDraggingUi(true)
        try { trackRef.current?.setPointerCapture?.(d.pointerId) } catch { /* ignore */ }
      }
      const stepDx = event.clientX - d.lastX
      d.lastX = event.clientX
      d.velocity = d.velocity * 0.6 + stepDx * 0.4

      const nextLeft = clampWithRubberBand(d.baseLeft + dx, 0, d.maxLeft)
      d.currentLeft = nextLeft

      const stretch = Math.min(0.08, Math.abs(d.velocity) * 0.0045)
      const sx = 1.02 + stretch
      const sy = 0.98 - stretch * 0.6
      const el = indicatorRef.current
      if (el) {
        el.style.transition = 'none'
        el.style.width = `${d.pillWidth}px`
        el.style.transform = `translate3d(${nextLeft}px, 0, 0) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`
        el.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.16)'
      }
    }

    const finishDrag = () => {
      const d = dragRef.current
      if (!d.active) return
      const wasDragging = d.dragging
      d.active = false
      d.dragging = false
      if (wasDragging) {
        try { trackRef.current?.releasePointerCapture?.(d.pointerId) } catch { /* ignore */ }
        const projectedLeft = d.currentLeft + d.velocity * 2.0
        const targetIdx = findNearestSlotIndex(projectedLeft, d.pillWidth, d.slots)
        const targetSlot = d.slots[targetIdx]
        const targetOpt = options[targetIdx]
        const el = indicatorRef.current
        if (el && targetSlot) {
          el.style.transition = SPRING_TRANSITION
          el.style.width = `${targetSlot.width}px`
          el.style.transform = `translate3d(${targetSlot.left}px, 0, 0) scaleX(1) scaleY(1)`
          el.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.12)'
        }
        if (targetSlot) setPillBox(targetSlot)
        setDraggingUi(false)
        if (targetOpt && targetOpt.value !== value) {
          onChange(targetOpt.value)
        }
      }
    }

    const indicatorStyle = pillBox
      ? {
        position: 'absolute',
        top: 2,
        bottom: 2,
        left: 2,
        width: `${pillBox.width}px`,
        borderRadius: 6,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
        border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
        transform: `translate3d(${pillBox.left}px, 0, 0) scaleX(1) scaleY(1)`,
        transition: SPRING_TRANSITION,
        willChange: 'transform, width',
      }
      : {
        position: 'absolute',
        top: 2,
        bottom: 2,
        left: 2,
        width: `calc((100% - 4px) / ${count})`,
        borderRadius: 6,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        backgroundColor: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, #ffffff))',
        border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.14))',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
        transform: `translate3d(${activeIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
        transition: SPRING_TRANSITION,
        willChange: 'transform',
      }

    return h(
      'div',
      {
        ref: trackRef,
        onPointerDown,
        onPointerMove,
        onPointerUp: finishDrag,
        onPointerCancel: finishDrag,
        style: {
          position: 'relative',
          display: 'inline-flex',
          gap: 2,
          padding: 2,
          borderRadius: 8,
          userSelect: 'none',
          touchAction: 'none',
          flexShrink: 0,
          cursor: disabled ? 'not-allowed' : (draggingUi ? 'grabbing' : 'pointer'),
          backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.12)))',
          border: '1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.12))',
          opacity: disabled ? 0.5 : 1,
        },
      },
      h('div', { ref: indicatorRef, 'aria-hidden': 'true', style: indicatorStyle }),
      options.map((opt, idx) => {
        const active = opt.value === value
        return h(
          'button',
          {
            key: opt.value,
            ref: (el) => { btnRefs.current[idx] = el },
            type: 'button',
            'aria-pressed': active,
            disabled: Boolean(disabled),
            onClick: () => {
              if (!disabled && opt.value !== value) onChange(opt.value)
            },
            style: {
              position: 'relative',
              zIndex: 1,
              padding: '4px 10px',
              borderRadius: 6,
              border: 'none',
              fontSize: 12,
              fontWeight: active ? 600 : 400,
              whiteSpace: 'nowrap',
              cursor: disabled ? 'not-allowed' : (draggingUi ? 'grabbing' : 'pointer'),
              backgroundColor: 'transparent',
              transition: 'color 150ms ease, transform 200ms cubic-bezier(0.32, 1.45, 0.56, 1)',
              transform: active && !draggingUi ? 'scale(1.02)' : 'scale(1)',
              color: active
                ? 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'
                : 'var(--dsw-alias-label-secondary, var(--ds-text-secondary, rgba(128, 128, 128, 0.9)))',
            },
          },
          opt.label,
        )
      }),
    )
  }

  function SettingCard({ children }) {
    return h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 12,
          border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.2)))',
          backgroundColor: 'var(--ds-surface-card, transparent)',
          overflow: 'hidden',
        },
      },
      children,
    )
  }

  function Divider() {
    return h('div', {
      style: {
        height: 1,
        backgroundColor: 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.16)))',
        margin: '0 16px',
      },
    })
  }

  function SettingRow({ title, description, notice, badge, control, demoId, onToggleDetails, wrapControl }) {
    const titleText = h('span', { style: { fontSize: 13.5, fontWeight: 500, lineHeight: '20px' } }, title)
    return h(
      'div',
      {
        'data-tweakeroo-row': '',
        // The arrow remains the keyboard-accessible control. Let its row share the hit area.
        onClick: onToggleDetails && ((event) => {
          if (event.defaultPrevented || event.target.closest('button, [data-tweakeroo-popover]')) return
          onToggleDetails()
        }),
        style: {
          cursor: onToggleDetails ? 'pointer' : undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          ...(wrapControl ? { flexWrap: 'wrap', rowGap: 8 } : {}),
          padding: '13px 16px',
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: wrapControl ? '1 1 120px' : 1 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
          demoId
            ? h('span', { style: { display: 'inline-flex', minWidth: 0, alignItems: 'center' } }, titleText, h(FeatureDemoButton, { id: demoId, title, description: description || t(`demo.${demoId}`) }))
            : titleText,
          badge || null,
        ),
        notice || description
          ? h(
            'div',
            {
              style: {
                fontSize: 12,
                lineHeight: '17px',
                ...(demoId && !notice ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } : {}),
                color: 'var(--dsw-alias-label-tertiary, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
              },
            },
            notice || (demoId ? t(`demo.${demoId}`) : description),
          )
          : null,
      ),
      control,
    )
  }

  function Badge({ text, tone }) {
    const color = tone === 'accent'
      ? 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #2563eb))'
      : 'var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9))'
    const bg = tone === 'accent'
      ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)'
      : 'var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12))'
    return h(
      'span',
      {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          padding: '1px 6px',
          borderRadius: 999,
          fontSize: 11,
          lineHeight: '16px',
          fontWeight: 500,
          color,
          backgroundColor: bg,
        },
      },
      text,
    )
  }

  function SearchInput({ value, onChange, placeholder }) {
    return h('input', {
      type: 'text',
      value,
      onChange: (e) => onChange(e.target.value),
      placeholder,
      style: {
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 10px',
        borderRadius: 8,
        fontSize: 13,
        color: 'var(--ds-text-primary, inherit)',
        backgroundColor: 'var(--ds-surface-input, var(--ds-surface-muted, rgba(128, 128, 128, 0.08)))',
        border: '1px solid var(--ds-border-subtle, rgba(128, 128, 128, 0.22))',
        outline: 'none',
      },
    })
  }

  function ActionButton({ label, onClick, tone, disabled }) {
    return h(
      'button',
      {
        type: 'button',
        className: 'dsh-tk-action-btn',
        'data-tone': tone || 'default',
        disabled: Boolean(disabled),
        onClick,
        style: {
          padding: '5px 10px',
          borderRadius: 8,
          fontSize: 12,
          fontWeight: 500,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
          border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.24)))',
          backgroundColor: tone === 'primary'
            ? 'var(--dsw-static-deepseek-500, var(--ds-accent-primary, #2563eb))'
            : 'transparent',
          color: tone === 'primary'
            ? '#ffffff'
            : (tone === 'danger' ? 'var(--dsw-alias-state-error-primary, #dc2626)' : 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))'),
        },
      },
      label,
    )
  }

  function ExpandableCard({ disclosure, title, description, notice, checked, onChange, disabled, action, children }) {
    const { id, open, setOpen } = disclosure
    const detailsId = `tweakeroo-details-${R.useId()}`
    const label = t(open ? 'section.collapse' : 'section.expand', { title })
    const toggleDetails = () => setOpen(!open)
    return h(SettingCard, null,
      h(SettingRow, {
        title, description, notice, onToggleDetails: toggleDetails,
        demoId: Object.hasOwn(FEATURE_SCENES, id) ? id : undefined,
        control: h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          action,
          typeof onChange === 'function' && h(ToggleSwitch, {
            checked, disabled, ariaLabel: title,
            // Only explicit switch clicks drive expansion, never initial/remote hydration.
            onChange: (next) => { setOpen(next); onChange(next) },
          }),
          h('button', {
            type: 'button', 'data-tweakeroo-arrow': id,
            'aria-label': label, 'aria-expanded': open, 'aria-controls': detailsId,
            onClick: toggleDetails,
          }, h('svg', {
            width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true,
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.65,
            strokeLinecap: 'round', strokeLinejoin: 'round',
          }, h('path', { d: 'M3.5 6 8 10.5 12.5 6' }))),
        ),
      }),
      // Keep only the boundary below the heading, never rules between sub-options.
      h(Collapsible, { open, detailsId }, Array.isArray(children)
        ? children.filter((child, index) => index === 0 || child?.type !== Divider)
        : children),
    )
  }

  function Collapsible({ open, children, detailsId }) {
    return h(
      'div',
      {
        id: detailsId,
        ref: node => { if (node) node.inert = !open },
        'aria-hidden': !open,
        style: {
          display: 'grid',
          gridTemplateRows: open ? '1fr' : '0fr',
          opacity: open ? 1 : 0,
          transition: 'grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
          pointerEvents: open ? 'auto' : 'none',
        },
      },
      h(
        'div',
        {
          style: {
            overflow: 'hidden',
            minHeight: 0,
            paddingInlineStart: detailsId ? 16 : 0,
            transform: open ? 'translateY(0px)' : 'translateY(-4px)',
            transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          },
        },
        children,
      ),
    )
  }

  return {
    ToggleSwitch,
    PillTabs,
    SegmentedControl,
    SettingCard,
    ExpandableCard,
    Divider,
    SettingRow,
    Badge,
    SearchInput,
    ActionButton,
    Collapsible,
  }
}
