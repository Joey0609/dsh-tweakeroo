// Custom animated SelectDropdown primitive for dsh-tweakeroo.

export function createSelectDropdown(R, RDOM) {
  const h = R.createElement
  const createPortal = RDOM && typeof RDOM.createPortal === 'function' ? RDOM.createPortal : null

  const SELECT_STYLE_ID = 'dsh-tweakeroo-select-styles'
  function ensureSelectDropdownStyles() {
    if (typeof document === 'undefined' || !document.head) return
    if (document.getElementById(SELECT_STYLE_ID)) return
    const style = document.createElement('style')
    style.id = SELECT_STYLE_ID
    style.textContent = [
      '.dsh-tk-select-trigger{transition:background-color 150ms ease,border-color 150ms ease,box-shadow 180ms ease,transform 120ms cubic-bezier(0.22,1,0.36,1);}',
      '.dsh-tk-select-trigger:hover:not(:disabled){background-color:var(--dsw-alias-interactive-bg-hover,var(--ds-surface-muted,rgba(128,128,128,0.13)))!important;border-color:var(--dsw-alias-border-l2,rgba(128,128,128,0.34))!important;}',
      '.dsh-tk-select-trigger:active:not(:disabled){transform:scale(0.985);}',
      '.dsh-tk-select-trigger:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--ds-accent-primary,rgba(37,99,235,0.45)))!important;}',
      '.dsh-tk-select-trigger[data-open="true"]{border-color:var(--dsw-alias-state-business-primary,var(--ds-accent-primary,#2563eb))!important;box-shadow:0 0 0 2.5px rgba(37,99,235,0.14)!important;}',
      '.dsh-tk-select-menu{scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-bg-l2,rgba(128,128,128,0.28)) transparent;}',
      '.dsh-tk-select-menu::-webkit-scrollbar{width:6px;}',
      '.dsh-tk-select-menu::-webkit-scrollbar-track{background:transparent;}',
      '.dsh-tk-select-menu::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2,rgba(128,128,128,0.28));border-radius:999px;}',
      '.dsh-tk-select-option{transition:color 130ms ease,transform 110ms ease,background-color 140ms ease;}',
      '.dsh-tk-select-option:active{transform:scale(0.988);}',
      '.dsh-tk-action-btn{transition:background-color 140ms ease,border-color 140ms ease,opacity 140ms ease,transform 110ms ease;}',
      '.dsh-tk-action-btn:hover:not(:disabled){background-color:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,0.1))!important;}',
      '.dsh-tk-action-btn[data-tone="primary"]:hover:not(:disabled){filter:brightness(1.07);background-color:var(--ds-accent-primary,#2563eb)!important;}',
      '.dsh-tk-action-btn:active:not(:disabled){transform:scale(0.97);}',
      '@keyframes dsh-tk-check-pop{0%{opacity:0;transform:scale(0.55);}65%{opacity:1;transform:scale(1.12);}100%{opacity:1;transform:scale(1);}}',
    ].join('\n')
    document.head.appendChild(style)
  }

  function SelectDropdown({
    value,
    options,
    groups,
    onChange,
    disabled,
    ariaLabel,
    minWidth = 148,
    maxWidth,
    size = 'md',
  }) {
    const triggerRef = R.useRef ? R.useRef(null) : { current: null }
    const menuRef = R.useRef ? R.useRef(null) : { current: null }
    const optionRefs = R.useRef ? R.useRef([]) : { current: [] }
    const closeTimerRef = R.useRef ? R.useRef(null) : { current: null }
    const rafRef = R.useRef ? R.useRef({ a: null, b: null }) : { current: { a: null, b: null } }

    const [open, setOpen] = R.useState ? R.useState(false) : [false, () => {}]
    const [mounted, setMounted] = R.useState ? R.useState(false) : [false, () => {}]
    const [visible, setVisible] = R.useState ? R.useState(false) : [false, () => {}]
    const [activeIdx, setActiveIdx] = R.useState ? R.useState(-1) : [-1, () => {}]
    const [highlightBox, setHighlightBox] = R.useState ? R.useState(null) : [null, () => {}]
    const [menuPos, setMenuPos] = R.useState
      ? R.useState({ top: 0, left: 0, width: minWidth, maxHeight: 260, placement: 'bottom', originX: 'left' })
      : [{ top: 0, left: 0, width: minWidth, maxHeight: 260, placement: 'bottom', originX: 'left' }, () => {}]

    // Normalize flat `options` and structured `groups` into a single render plan.
    const normalizedGroups = Array.isArray(groups) && groups.length > 0
      ? groups.filter((g) => g && Array.isArray(g.options) && g.options.length > 0)
      : [{ label: '', options: Array.isArray(options) ? options : [] }]

    const flatOptions = []
    for (const grp of normalizedGroups) {
      for (const opt of grp.options) {
        if (opt && typeof opt === 'object') flatOptions.push(opt)
      }
    }
    optionRefs.current.length = flatOptions.length

    const selectedIdx = flatOptions.findIndex((o) => o.value === value)
    const selectedOption = selectedIdx >= 0 ? flatOptions[selectedIdx] : flatOptions[0]
    const selectedLabel = selectedOption ? String(selectedOption.label ?? selectedOption.value ?? '') : ''

    const computeMenuPosition = () => {
      if (typeof window === 'undefined') return
      const trigger = triggerRef.current
      if (!trigger || typeof trigger.getBoundingClientRect !== 'function') return
      const rect = trigger.getBoundingClientRect()
      const vw = window.innerWidth || 1024
      const vh = window.innerHeight || 768
      const margin = 12
      const gap = 6
      const groupHeaders = normalizedGroups.filter((g) => Boolean(g.label)).length
      const estimatedHeight = Math.min(280, flatOptions.length * 34 + groupHeaders * 28 + 14)
      const spaceBelow = vh - rect.bottom - margin - gap
      const spaceAbove = rect.top - margin - gap
      const placement = (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) ? 'top' : 'bottom'
      const availHeight = placement === 'bottom' ? spaceBelow : spaceAbove
      const maxHeight = Math.max(112, Math.min(280, availHeight))
      const desiredWidth = Math.max(rect.width, minWidth || 148)
      const width = Math.min(desiredWidth, Math.max(140, vw - margin * 2))

      let left = rect.left
      let originX = 'left'
      if (left + width > vw - margin) {
        left = Math.max(margin, rect.right - width)
        originX = 'right'
      }
      if (left < margin) left = margin

      const pos = placement === 'bottom'
        ? { top: Math.round(rect.bottom + gap), bottom: undefined, left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
        : { top: undefined, bottom: Math.round(vh - rect.top + gap), left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), placement, originX }
      setMenuPos(pos)
    }

    const syncHighlightToIndex = (idx) => {
      if (idx < 0) {
        setHighlightBox(null)
        return
      }
      const el = optionRefs.current[idx]
      if (el && typeof el.offsetTop === 'number' && el.offsetHeight > 0) {
        setHighlightBox({ top: el.offsetTop, height: el.offsetHeight })
      }
    }

    if (typeof R.useEffect === 'function') {
      R.useEffect(() => {
        ensureSelectDropdownStyles()
      }, [])

      R.useEffect(() => {
        if (closeTimerRef.current) {
          clearTimeout(closeTimerRef.current)
          closeTimerRef.current = null
        }
        if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
        if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)

        if (open) {
          computeMenuPosition()
          setMounted(true)
          const initialIdx = selectedIdx >= 0 ? selectedIdx : 0
          setActiveIdx(initialIdx)
          if (typeof requestAnimationFrame === 'function') {
            rafRef.current.a = requestAnimationFrame(() => {
              rafRef.current.b = requestAnimationFrame(() => {
                setVisible(true)
                syncHighlightToIndex(initialIdx)
                const selEl = optionRefs.current[initialIdx]
                if (selEl && typeof selEl.scrollIntoView === 'function') {
                  try { selEl.scrollIntoView({ block: 'nearest' }) } catch { /* ignore */ }
                }
              })
            })
          } else {
            setVisible(true)
          }
        } else if (mounted) {
          setVisible(false)
          closeTimerRef.current = setTimeout(() => {
            setMounted(false)
            setHighlightBox(null)
            closeTimerRef.current = null
          }, 155)
        }

        return () => {
          if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current)
            closeTimerRef.current = null
          }
          if (rafRef.current.a && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafRef.current.a)
            rafRef.current.a = null
          }
          if (rafRef.current.b && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafRef.current.b)
            rafRef.current.b = null
          }
        }
      }, [open])

      R.useEffect(() => {
        if (!mounted) return
        syncHighlightToIndex(activeIdx)
      }, [activeIdx, mounted])

      R.useEffect(() => {
        if (!open || typeof document === 'undefined') return
        const onPointerDown = (event) => {
          const target = event.target
          if (triggerRef.current && triggerRef.current.contains(target)) return
          if (menuRef.current && menuRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
            try { triggerRef.current?.focus?.() } catch { /* ignore */ }
          } else if (event.key === 'Tab') {
            setOpen(false)
          }
        }
        const onViewportChange = (event) => {
          if (event?.type === 'scroll' && menuRef.current && event.target && menuRef.current.contains(event.target)) {
            return
          }
          computeMenuPosition()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onViewportChange)
        window.addEventListener('scroll', onViewportChange, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onViewportChange)
          window.removeEventListener('scroll', onViewportChange, true)
        }
      }, [open])
    }

    const selectOptionAt = (idx) => {
      const opt = flatOptions[idx]
      if (!opt) return
      setOpen(false)
      if (opt.value !== value && typeof onChange === 'function') {
        onChange(opt.value)
      }
      try { triggerRef.current?.focus?.() } catch { /* ignore */ }
    }

    const onTriggerKeyDown = (event) => {
      if (disabled) return
      const count = flatOptions.length
      if (count === 0) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (!open) {
          setOpen(true)
        } else {
          setActiveIdx((prev) => (prev + 1) % count)
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (!open) {
          setOpen(true)
        } else {
          setActiveIdx((prev) => (prev <= 0 ? count - 1 : prev - 1))
        }
      } else if (event.key === 'Home' && open) {
        event.preventDefault()
        setActiveIdx(0)
      } else if (event.key === 'End' && open) {
        event.preventDefault()
        setActiveIdx(count - 1)
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        if (!open) {
          setOpen(true)
        } else if (activeIdx >= 0 && activeIdx < count) {
          selectOptionAt(activeIdx)
        } else {
          setOpen(false)
        }
      }
    }

    const isSm = size === 'sm'
    const slideOffset = menuPos.placement === 'top' ? 6 : -6

    let optionCursor = 0
    const menuContent = mounted
      ? h(
        'div',
        {
          ref: menuRef,
          role: 'listbox',
          'aria-label': ariaLabel || undefined,
          className: 'dsh-tk-select-menu',
          onClick: (e) => e.stopPropagation(),
          onPointerLeave: () => setActiveIdx(selectedIdx >= 0 ? selectedIdx : -1),
          style: {
            position: 'fixed',
            top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
            bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
            left: `${menuPos.left}px`,
            minWidth: `${menuPos.width}px`,
            maxWidth: 'min(320px, calc(100vw - 24px))',
            maxHeight: `${menuPos.maxHeight}px`,
            overflowY: 'auto',
            overflowX: 'hidden',
            zIndex: 2147483000,
            boxSizing: 'border-box',
            padding: 4,
            borderRadius: 11,
            background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
            backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(18px) saturate(1.4))',
            WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(18px) saturate(1.4))',
            border: '1px solid var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.2)))',
            boxShadow: 'var(--dsw-elevation-prominent, 0 12px 32px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.06))',
            color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
            transformOrigin: `${menuPos.placement === 'top' ? 'bottom' : 'top'} ${menuPos.originX}`,
            opacity: visible ? 1 : 0,
            transform: visible
              ? 'translate3d(0, 0, 0) scale(1)'
              : `translate3d(0, ${slideOffset}px, 0) scale(0.95)`,
            transition: visible
              ? 'opacity 170ms ease-out, transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1)'
              : 'opacity 135ms ease-in, transform 140ms ease-in',
            pointerEvents: visible ? 'auto' : 'none',
            willChange: 'transform, opacity',
          },
        },
        h(
          'div',
          { style: { position: 'relative', display: 'flex', flexDirection: 'column', gap: 0 } },
          h('div', {
            'aria-hidden': 'true',
            style: {
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: highlightBox ? `${highlightBox.height}px` : 0,
              borderRadius: 7,
              pointerEvents: 'none',
              backgroundColor: 'var(--dsw-alias-interactive-bg-hover, var(--ds-surface-muted, rgba(128, 128, 128, 0.12)))',
              opacity: highlightBox ? 1 : 0,
              transform: highlightBox ? `translate3d(0, ${highlightBox.top}px, 0)` : 'translate3d(0, 0, 0)',
              transition: 'transform 155ms cubic-bezier(0.22, 1.18, 0.36, 1), height 155ms ease, opacity 120ms ease',
              willChange: 'transform, height, opacity',
            },
          }),
          normalizedGroups.map((grp, grpIdx) => {
            const items = grp.options.map((opt) => {
              const idx = optionCursor++
              const isSelected = opt.value === value
              return h(
                'button',
                {
                  key: `${grpIdx}:${String(opt.value)}`,
                  ref: (el) => { optionRefs.current[idx] = el },
                  type: 'button',
                  role: 'option',
                  'aria-selected': isSelected,
                  className: 'dsh-tk-select-option',
                  onPointerEnter: () => setActiveIdx(idx),
                  onPointerMove: () => { if (activeIdx !== idx) setActiveIdx(idx) },
                  onClick: () => selectOptionAt(idx),
                  title: String(opt.label ?? ''),
                  style: {
                    position: 'relative',
                    zIndex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    width: '100%',
                    padding: isSm ? '4px 8px' : '5px 9px',
                    borderRadius: 7,
                    border: 'none',
                    textAlign: 'left',
                    fontSize: isSm ? 12 : 12.5,
                    lineHeight: '17px',
                    fontWeight: isSelected ? 600 : 400,
                    cursor: 'pointer',
                    backgroundColor: isSelected && activeIdx !== idx
                      ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent)'
                      : 'transparent',
                    color: isSelected
                      ? 'var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #2563eb))'
                      : 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
                  },
                },
                h(
                  'span',
                  {
                    style: {
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    },
                  },
                  opt.label,
                ),
                isSelected
                  ? h(
                    'svg',
                    {
                      width: 14,
                      height: 14,
                      viewBox: '0 0 16 16',
                      fill: 'none',
                      'aria-hidden': 'true',
                      style: {
                        flexShrink: 0,
                        animation: 'dsh-tk-check-pop 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
                      },
                    },
                    h('path', {
                      d: 'M3.25 8.4L6.55 11.65L12.75 4.75',
                      stroke: 'currentColor',
                      strokeWidth: 2,
                      strokeLinecap: 'round',
                      strokeLinejoin: 'round',
                    }),
                  )
                  : null,
              )
            })

            return h(
              R.Fragment || 'div',
              { key: `grp:${grpIdx}` },
              grpIdx > 0
                ? h('div', {
                  style: {
                    height: 1,
                    margin: '4px 6px',
                    backgroundColor: 'var(--dsw-alias-border-l1, var(--ds-border-subtle, rgba(128, 128, 128, 0.16)))',
                  },
                })
                : null,
              grp.label
                ? h(
                  'div',
                  {
                    style: {
                      padding: '4px 10px 3px',
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      color: 'var(--dsw-alias-label-caption, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
                      userSelect: 'none',
                    },
                  },
                  grp.label,
                )
                : null,
              items,
            )
          }),
        ),
      )
      : null

    const portalMenu = menuContent
      ? (createPortal && typeof document !== 'undefined' && document.body
        ? createPortal(menuContent, document.body)
        : menuContent)
      : null

    return h(
      'div',
      { style: { position: 'relative', display: 'inline-flex', maxWidth: '100%' } },
      h(
        'button',
        {
          ref: triggerRef,
          type: 'button',
          role: 'combobox',
          disabled: Boolean(disabled),
          'aria-expanded': open,
          'aria-haspopup': 'listbox',
          'aria-label': ariaLabel || undefined,
          'data-open': open ? 'true' : 'false',
          className: 'dsh-tk-select-trigger',
          title: selectedLabel,
          onClick: () => {
            if (!disabled) setOpen((prev) => !prev)
          },
          onKeyDown: onTriggerKeyDown,
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minWidth,
            maxWidth: maxWidth || '100%',
            padding: isSm ? '4px 9px 4px 10px' : '5px 10px 5px 11px',
            borderRadius: isSm ? 8 : 9,
            fontSize: isSm ? 12 : 12.5,
            lineHeight: '18px',
            fontWeight: 500,
            color: 'var(--dsw-alias-label-primary, var(--ds-text-primary, inherit))',
            backgroundColor: 'var(--ds-surface-input, var(--ds-surface-muted, rgba(128, 128, 128, 0.08)))',
            border: '1px solid var(--dsw-alias-border-l2, var(--ds-border-subtle, rgba(128, 128, 128, 0.24)))',
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.5 : 1,
            userSelect: 'none',
            boxSizing: 'border-box',
          },
        },
        h(
          'span',
          {
            style: {
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              textAlign: 'left',
            },
          },
          selectedLabel,
        ),
        h(
          'svg',
          {
            width: 13,
            height: 13,
            viewBox: '0 0 16 16',
            fill: 'none',
            'aria-hidden': 'true',
            style: {
              flexShrink: 0,
              color: 'var(--dsw-alias-label-caption, var(--ds-text-secondary, rgba(128, 128, 128, 0.85)))',
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 220ms cubic-bezier(0.32, 1.45, 0.56, 1)',
            },
          },
          h('path', {
            d: 'M4 6.25L8 10.25L12 6.25',
            stroke: 'currentColor',
            strokeWidth: 1.75,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        ),
      ),
      portalMenu,
    )
  }

  return SelectDropdown
}
