// Workspace folder pin button DOM enhancer and context menu registration.
//
// Zero-cost when disabled: attaches NO MutationObserver while `workspacePinButton` is OFF.
// Uses debounced macrotask scheduling and pauses observer during own writes so it can never freeze UI.

import { serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

const PIN_ICON_OUTLINE_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2.5h5l-.6 3.7 1.85 1.85a.5.5 0 0 1-.35.85H4.6a.5.5 0 0 1-.35-.85L6.1 6.2 5.5 2.5Z"/><path d="M8 8.9V13.8"/></svg>'
const PIN_ICON_FILLED_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2.5h5l-.6 3.7 1.85 1.85a.5.5 0 0 1-.35.85H4.6a.5.5 0 0 1-.35-.85L6.1 6.2 5.5 2.5Z"/><path d="M8 8.9V13.8" fill="none" stroke-width="1.4"/></svg>'

export function workspacePinSvg(pinned) {
  return pinned ? PIN_ICON_FILLED_SVG : PIN_ICON_OUTLINE_SVG
}

export function installWorkspacePinButtons(settingsStore, pinnedStore) {
  if (typeof document === 'undefined' || !document.body) return () => {}

  const STYLE_ATTR = 'data-dsh-tweakeroo-pin-style'
  const BTN_CLASS = 'dsh-tweakeroo-pin-btn'
  let observer = null
  let syncTimer = null
  let disposed = false

  function ensureStyle() {
    if (document.head?.querySelector(`style[${STYLE_ATTR}]`)) return
    const style = document.createElement('style')
    style.setAttribute(STYLE_ATTR, '1')
    style.textContent = [
      `.${BTN_CLASS} {`,
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  width: 22px; height: 22px; padding: 0; border: none; border-radius: 6px;',
      '  background: transparent; color: var(--ds-text-secondary, currentColor);',
      '  cursor: pointer; flex-shrink: 0; transition: background-color 120ms ease, color 120ms ease;',
      '}',
      `.${BTN_CLASS}:hover { background: var(--ds-surface-hover, rgba(128, 128, 128, 0.14)); color: var(--ds-text-primary, currentColor); }`,
      `.${BTN_CLASS}[data-pinned="true"] { color: var(--ds-accent-primary, var(--ds-color-primary, #2563eb)); }`,
      '[data-row-key^="workspace:"][data-tweakeroo-pinned="true"] { position: relative; }',
      '[data-row-key^="workspace:"][data-tweakeroo-pinned="true"]::before {',
      '  content: ""; position: absolute; left: 2px; top: 50%; transform: translateY(-50%);',
      '  width: 3px; height: 12px; border-radius: 99px;',
      '  background: var(--ds-accent-primary, var(--ds-color-primary, #2563eb));',
      '}',
    ].join('\n')
    document.head?.appendChild(style)
  }

  function removeStyle() {
    document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach(el => el.remove())
  }

  function removeAllInjected() {
    document.querySelectorAll(`.${BTN_CLASS}`).forEach(el => el.remove())
    document.querySelectorAll('[data-tweakeroo-pinned]').forEach(el => el.removeAttribute('data-tweakeroo-pinned'))
  }

  function observeRoot() {
    if (!observer || disposed || settingsStore.getSnapshot().workspacePinButton !== true) return
    const target = document.querySelector('aside, nav') || document.body
    if (!target) return
    try {
      observer.observe(target, { childList: true, subtree: true })
    } catch {
      // Ignore observer attach errors.
    }
  }

  function syncRows() {
    syncTimer = null
    if (disposed) return
    if (settingsStore.getSnapshot().workspacePinButton !== true) {
      observer?.disconnect()
      removeAllInjected()
      removeStyle()
      return
    }
    observer?.disconnect()
    try {
      ensureStyle()
      const rows = document.querySelectorAll('[data-row-key^="workspace:"]')
      for (const row of rows) {
        const rowKey = row.getAttribute('data-row-key') || ''
        const workspaceId = rowKey.slice('workspace:'.length)
        if (!workspaceId) continue

        const pinned = pinnedStore.isPinned(workspaceId)
        const wasPinned = row.getAttribute('data-tweakeroo-pinned') === 'true'
        if (pinned && !wasPinned) row.setAttribute('data-tweakeroo-pinned', 'true')
        else if (!pinned && wasPinned) row.removeAttribute('data-tweakeroo-pinned')

        const spans = [...row.children].filter(el => el.tagName === 'SPAN')
        const actionsSpan = spans.length > 0 ? spans[spans.length - 1] : null
        if (!actionsSpan) continue

        let btn = actionsSpan.querySelector(`.${BTN_CLASS}`)
        if (!btn) {
          btn = document.createElement('button')
          btn.type = 'button'
          btn.className = BTN_CLASS
          btn.addEventListener('click', (event) => {
            event.stopPropagation()
            event.preventDefault()
            const id = btn.getAttribute('data-workspace-id')
            if (id) pinnedStore.togglePin(id)
          })
          actionsSpan.insertBefore(btn, actionsSpan.firstChild)
        }
        const pinnedStr = pinned ? 'true' : 'false'
        if (btn.getAttribute('data-workspace-id') !== workspaceId) {
          btn.setAttribute('data-workspace-id', workspaceId)
        }
        if (btn.getAttribute('data-pinned') !== pinnedStr) {
          btn.setAttribute('data-pinned', pinnedStr)
        }
        const label = pinned ? t('pin.unpin') : t('pin.action')
        if (btn.getAttribute('aria-label') !== label) {
          btn.setAttribute('aria-label', label)
          btn.setAttribute('title', label)
        }
        const expectedSvg = workspacePinSvg(pinned)
        if (btn.innerHTML !== expectedSvg) btn.innerHTML = expectedSvg
      }
    } finally {
      observeRoot()
    }
  }

  function scheduleSync(delayMs = 150) {
    if (disposed || syncTimer !== null) return
    syncTimer = setTimeout(syncRows, delayMs)
  }

  function syncEnabled() {
    if (disposed) return
    if (settingsStore.getSnapshot().workspacePinButton === true) {
      if (!observer && typeof MutationObserver === 'function') {
        const isWorkspaceMutation = (records) => {
          if (!Array.isArray(records) || records.length === 0) return true
          for (const rec of records) {
            if (rec.target && rec.target.nodeType === 1) {
              const targetKey = rec.target.getAttribute?.('data-row-key') || ''
              if (targetKey.startsWith('workspace:')) return true
            }
            const checkList = (nodes) => {
              if (!nodes || nodes.length === 0) return false
              for (const n of nodes) {
                if (!n || n.nodeType !== 1) continue
                const rk = n.getAttribute?.('data-row-key') || ''
                if (rk.startsWith('workspace:')) return true
                if (typeof n.querySelector === 'function' && n.querySelector('[data-row-key^="workspace:"]')) {
                  return true
                }
              }
              return false
            }
            if (checkList(rec.addedNodes) || checkList(rec.removedNodes)) return true
          }
          return false
        }
        observer = new MutationObserver((records) => {
          if (isWorkspaceMutation(records)) scheduleSync(180)
        })
      }
      scheduleSync(30)
    } else {
      if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null }
      observer?.disconnect()
      removeAllInjected()
      removeStyle()
    }
  }

  const unsubSettings = settingsStore.subscribe(syncEnabled)
  const unsubPinned = pinnedStore.subscribe(() => {
    if (settingsStore.getSnapshot().workspacePinButton === true) scheduleSync(20)
  })
  syncEnabled()

  return () => {
    if (disposed) return
    disposed = true
    if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null }
    observer?.disconnect()
    observer = null
    unsubSettings()
    unsubPinned()
    removeAllInjected()
    removeStyle()
  }
}

export function registerWorkspacePinContextMenu(ctx, settingsStore, pinnedStore) {
  const contextMenus = serviceOf(ctx, 'contextMenus')
  if (!contextMenus || typeof contextMenus.register !== 'function') return
  ctx.effect(() => {
    try {
      return contextMenus.register({
        id: 'tweakeroo.workspace-pin',
        target: 'workspace',
        order: 50,
        resolve: ({ workspaceId }) => {
          if (settingsStore.getSnapshot().workspacePinButton !== true || !workspaceId) return []
          const pinned = pinnedStore.isPinned(workspaceId)
          return [{
            id: 'tweakeroo-pin',
            label: pinned ? t('pin.unpin') : t('pin.action'),
            icon: { key: pinned ? 'workspace.unpin' : 'workspace.pin' },
            run: () => { pinnedStore.togglePin(workspaceId) },
          }]
        },
      })
    } catch (error) {
      console.warn('[dsh-tweakeroo] failed to register workspace pin context menu:', error)
      return () => {}
    }
  }, 'tweakeroo: workspace-pin-context-menu')
}
