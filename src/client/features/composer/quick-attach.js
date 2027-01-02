// Quick Attach (Paperclip) circular button engine for dsh-tweakeroo (MIT).
// - Default OFF (`quickAttachButton: false`): zero slot registrations, zero style tags, zero listeners.
// - Registers a circular paperclip button in `conversation.input.left`, sized to `+` and wired to
//   trigger DSH's native hidden `<input type="file" multiple>` upload flow on click.

import { serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'

const ATTACH_STYLE_ID = 'dsh-tweakeroo-quick-attach-style'
const ATTACH_GLOBAL_CLEANUP_KEY = '__dshTweakerooQuickAttachCleanup'

function ensureAttachStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(ATTACH_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = ATTACH_STYLE_ID
  style.textContent = 'div:has(> input[type="file"]):has(.dsh-tk-attach-btn) > button:first-of-type { order: -3; }\n' + composerCircleCss('.dsh-tk-attach-btn', -2)
  document.head.appendChild(style)
}

export function composerCircleCss(selector, order) {
  const fallback = `${selector}:not([data-tw-native-circle])`
  return [
    `${selector} { order: ${order}; }`,
    `${fallback} {`,
    '  display: grid;',
    '  place-items: center;',
    '  flex: none;',
    '  width: 32px;',
    '  height: 32px;',
    '  padding: 0;',
    '  border: none;',
    '  border-radius: 999px;',
    '  corner-shape: round;',
    '  background: var(--dsw-specific-selector, rgba(128, 128, 128, 0.12));',
    '  color: var(--dsw-alias-label-primary, inherit);',
    '  cursor: pointer;',
    '  transition: background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, opacity 140ms ease;',
    '}',
    '@media (hover: hover) {',
    `  ${fallback}:hover:not(:disabled) {`,
    '    background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.2));',
    '  }',
    '}',
    `${fallback}:active:not(:disabled) { transform: scale(0.93); }`,
    `${fallback}:disabled { opacity: 0.5; cursor: default; }`,
    `${fallback}:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }`,
  ].join('\n')
}

function removeAttachStyles() {
  if (typeof document === 'undefined') return
  const el = document.getElementById(ATTACH_STYLE_ID)
  if (el && el.parentNode) el.parentNode.removeChild(el)
}

export const QUICK_ATTACH_ICON_PATH = 'M11.75 5.75V10.25A3.75 3.75 0 0 1 4.25 10.25V4.75A2.5 2.5 0 0 1 9.25 4.75V10.25A1.25 1.25 0 0 1 6.75 10.25V5.75'

function PaperclipGlyph(R) {
  const h = R.createElement
  // Upright vertical paperclip matching DSH's native attachment icon geometry.
  return h(
    'svg',
    {
      width: 15,
      height: 15,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: QUICK_ATTACH_ICON_PATH,
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

function findComposerFileInput(btnEl) {
  if (!btnEl) return null
  const parent = btnEl.parentElement
  const direct = parent?.querySelector?.('input[type="file"]')
  if (direct) return direct
  const card = btnEl.closest?.('[data-composer-card]')
  return card?.querySelector?.('input[type="file"]') || null
}

function findSiblingPlusButton(btnEl) {
  const parent = btnEl?.parentElement
  if (!parent || typeof parent.querySelectorAll !== 'function') return null
  const buttons = parent.querySelectorAll(':scope > button')
  for (const cand of buttons) {
    if (
      cand !== btnEl
      && !cand.classList?.contains('dsh-tk-attach-btn')
      && !cand.classList?.contains('dsh-tk-preset-btn')
      && !cand.classList?.contains('dsh-tk-skill-btn')
    ) {
      return cand
    }
  }
  return null
}

export function syncComposerCircle(btn) {
  const plus = findSiblingPlusButton(btn)
  if (!plus) return
  // Share the native CSS module class, not a frozen computed style. Never
  // duplicate the plus button's action, id, accessibility state or handlers.
  if (plus.classList?.length && btn.classList) {
    const nativeClass = () => Array.from(plus.classList).find(c => /(^|[_-])add([_-]|$)/i.test(c)) || plus.classList[0]
    let applied
    const syncClass = () => {
      const next = nativeClass()
      if (applied === next) return
      if (applied) btn.classList.remove(applied)
      if (next) btn.classList.add(next)
      btn.toggleAttribute('data-tw-native-circle',!!next)
      applied = next
    }
    syncClass()
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(syncClass) : null
    observer?.observe(plus,{attributes:true,attributeFilter:['class']})
    return () => {
      observer?.disconnect()
      if (applied) btn.classList.remove(applied)
      btn.removeAttribute('data-tw-native-circle')
    }
  }
  const win = btn.ownerDocument?.defaultView || window
  if (typeof win.getComputedStyle !== 'function') return
  const sync = () => {
    const cs = win.getComputedStyle(plus)
    for (const key of ['width','height']) {
      const px = parseFloat(cs[key])
      if (px >= 20 && px <= 64) btn.style[key] = `${px}px`
    }
    if (cs.borderRadius) btn.style.borderRadius = cs.borderRadius
  }
  sync()
  if (typeof ResizeObserver !== 'function') return
  const observer = new ResizeObserver(sync)
  observer.observe(plus)
  return () => observer.disconnect()
}

export function installQuickAttachButton(ctx, settingsStore) {
  if (!ctx || !settingsStore) return () => {}

  if (typeof window !== 'undefined' && typeof window[ATTACH_GLOBAL_CLEANUP_KEY] === 'function') {
    try { window[ATTACH_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
    window[ATTACH_GLOBAL_CLEANUP_KEY] = null
  }

  const slots = serviceOf(ctx, 'slots')
  let disposed = false
  let disposeSlotReg = null

  function createAttachButtonComponent() {
    const R = React
    const h = R.createElement

    return function QuickAttachToolbarButton() {
      useLocaleRevision(R)
      const state = typeof R.useSyncExternalStore === 'function'
        ? R.useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
        : settingsStore.getSnapshot()

      const triggerRef = R.useRef ? R.useRef(null) : { current: null }
      const [inputDisabled, setInputDisabled] = R.useState(false)

      const useEffectOrLayout = typeof R.useLayoutEffect === 'function' ? R.useLayoutEffect : R.useEffect
      if (typeof useEffectOrLayout === 'function') {
        // Mirror exact computed dimensions of DSH's sibling `+` button and track file input disabled state.
        useEffectOrLayout(() => {
          const btn = triggerRef.current
          if (!btn || typeof window === 'undefined') return

          const stopSize = syncComposerCircle(btn)

          const fileInput = findComposerFileInput(btn)
          const syncDisabled = () => {
            const cur = findComposerFileInput(btn)
            setInputDisabled(Boolean(cur && cur.disabled))
          }
          syncDisabled()

          let mo = null
          if (fileInput && typeof MutationObserver === 'function') {
            mo = new MutationObserver(syncDisabled)
            mo.observe(fileInput, { attributes: true, attributeFilter: ['disabled'] })
          }

          return () => {
            stopSize?.()
            if (mo) mo.disconnect()
          }
        }, [state.quickAttachButton])
      }

      if (state.quickAttachButton !== true) return null

      const handleClick = (e) => {
        e.preventDefault()
        e.stopPropagation()
        const fileInput = findComposerFileInput(triggerRef.current)
        if (!fileInput || fileInput.disabled) return
        try {
          fileInput.click()
        } catch { /* ignore */ }
      }

      const label = t('general.quickAttach.tooltip')

      return h(
        'button',
        {
          ref: triggerRef,
          type: 'button',
          className: 'dsh-tk-attach-btn',
          disabled: inputDisabled,
          'aria-label': label,
          title: label,
          onMouseDown: (e) => e.preventDefault(),
          onClick: handleClick,
        },
        PaperclipGlyph(R),
      )
    }
  }

  function installSlot() {
    if (disposeSlotReg || !slots || typeof slots.register !== 'function' || !React) return
    ensureAttachStyles()
    const Btn = createAttachButtonComponent()
    const registerNow = () => {
      try {
        return slots.register(
          {
            name: 'conversation.input.left',
            id: 'tweakeroo-quick-attach',
            order: -20,
          },
          Btn,
        )
      } catch {
        return () => {}
      }
    }
    disposeSlotReg = slots.inject('conversation.input.left', registerNow)
  }

  function uninstallSlot() {
    if (disposeSlotReg) {
      const d = disposeSlotReg
      disposeSlotReg = null
      try { d() } catch { /* ignore */ }
    }
    removeAttachStyles()
  }

  const sync = () => {
    if (disposed) return
    if (settingsStore.getSnapshot().quickAttachButton === true) {
      installSlot()
    } else {
      uninstallSlot()
    }
  }

  const unsubStore = settingsStore.subscribe(sync)
  sync()

  const dispose = () => {
    if (disposed) return
    disposed = true
    unsubStore()
    uninstallSlot()
    if (typeof window !== 'undefined' && window[ATTACH_GLOBAL_CLEANUP_KEY] === dispose) {
      window[ATTACH_GLOBAL_CLEANUP_KEY] = null
    }
  }

  if (typeof window !== 'undefined') {
    window[ATTACH_GLOBAL_CLEANUP_KEY] = dispose
  }

  return dispose
}
