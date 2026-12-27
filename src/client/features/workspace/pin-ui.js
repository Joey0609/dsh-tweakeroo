// Workspace folder pin button DOM enhancer and context menu registration.
//
// Zero-cost when disabled: attaches NO MutationObserver while `workspacePinButton` is OFF.
// Uses debounced macrotask scheduling and pauses observer during own writes so it can never freeze UI.

import { serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

// Match the Session row's 14px icon, 16px layout slot and 24px hit target.
export const WORKSPACE_PIN_BOX = 'display:inline-flex;flex:none;align-items:center;justify-content:center;width:24px;height:24px;margin:-4px;padding:0;border:none;border-radius:var(--dsw-radius-xs,4px);background:transparent;'
export const WORKSPACE_PIN_IDLE = 'var(--dsw-alias-label-tertiary,currentColor)'
export const WORKSPACE_PIN_HOVER = 'var(--dsw-alias-label-primary,#17191c)'

export function workspacePinSvg(pinned, doc) {
  const id = `dsw-icon-pin-${pinned ? 'fill' : 'outline'}-regular`
  if (doc?.getElementById?.(id)) {
    return `<svg width="14" height="14" data-icon="${id}" aria-hidden="true"><use href="#${id}"></use></svg>`
  }
  // Standalone previews have no DSH theme sprite.
  return `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true"><path d="M10 1.7l3.2 2.2-2.3 4.2.6 3.5-.8 1.1-8.2-5.7.8-1.1 3.5-.6Z" fill="${pinned ? 'currentColor' : 'none'}"></path><path d="M6.6 9.9l-3 4.3" stroke-linecap="round" stroke-width="1.3"></path></svg>`
}

export function installWorkspacePinButtons(settingsStore, pinnedStore) {
  if (typeof document === 'undefined' || !document.body) return () => {}

  const STYLE_ATTR = 'data-dsh-tweakeroo-pin-style'
  const BTN_CLASS = 'dsh-tweakeroo-pin-btn'
  let observer = null
  let syncTimer = null
  let disposed = false
  let enabled

  function ensureStyle() {
    if (document.head?.querySelector(`style[${STYLE_ATTR}]`)) return
    const style = document.createElement('style')
    style.setAttribute(STYLE_ATTR, '1')
    style.textContent = [
      // Outside the native action strip, the row gap is 6px smaller. Keep the trailing edge fixed.
      `.${BTN_CLASS} { ${WORKSPACE_PIN_BOX} margin-inline-start:2px; order:1; cursor:pointer; color:${WORKSPACE_PIN_IDLE}; }`,
      // Keep the hit target in the tab order without stealing clicks while hidden.
      `@media (hover:hover) { [data-row-key^="workspace:"]:not(:hover) > .${BTN_CLASS}[aria-pressed="false"]:not(:focus-visible) { opacity:0; pointer-events:none; } }`,
      `.${BTN_CLASS}:focus-visible { color:${WORKSPACE_PIN_HOVER}; outline:2px solid var(--dsw-focus-ring-color,currentColor); outline-offset:-2px; }`,
      `@media (hover:hover) { .${BTN_CLASS}:hover { color:${WORKSPACE_PIN_HOVER}; } }`,
      `@media (prefers-reduced-motion:no-preference) { .${BTN_CLASS} { transition:color 120ms ease; } }`,
    ].join('\n')
    document.head?.appendChild(style)
  }

  function removeStyle() {
    document.head?.querySelectorAll(`style[${STYLE_ATTR}]`).forEach(el => el.remove())
  }

  function removeAllInjected() {
    document.querySelectorAll(`.${BTN_CLASS}`).forEach(el => el.remove())
  }

  function observeRoot() {
    if (!observer || disposed || settingsStore.getSnapshot().workspacePinButton !== true) return
    // The panel navigation and workspace list are siblings in the scrollport.
    const target = document.querySelector('[data-sidebar-scrollport]') || document.body
    if (!target) return
    try {
      observer.observe(target, { childList: true, subtree: true, attributeFilter: ['data-row-key'] })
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
        let btn = row.querySelector(`:scope > .${BTN_CLASS}`)
        if (!workspaceId) {
          btn?.remove()
          continue
        }
        const pinned = pinnedStore.isPinned(workspaceId)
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
          // Keep the pin outside the native hover-only More/New Session strip.
          row.appendChild(btn)
        }
        const pinnedStr = pinned ? 'true' : 'false'
        if (btn.getAttribute('data-workspace-id') !== workspaceId) {
          btn.setAttribute('data-workspace-id', workspaceId)
        }
        if (btn.getAttribute('aria-pressed') !== pinnedStr) {
          btn.setAttribute('aria-pressed', pinnedStr)
          btn.innerHTML = workspacePinSvg(pinned, row.ownerDocument)
        }
        const label = pinned ? t('pin.unpin') : t('pin.action')
        if (btn.getAttribute('aria-label') !== label) {
          btn.setAttribute('aria-label', label)
          btn.setAttribute('title', label)
        }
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
    const next = settingsStore.getSnapshot().workspacePinButton === true
    if (next === enabled) return
    enabled = next
    if (enabled) {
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
