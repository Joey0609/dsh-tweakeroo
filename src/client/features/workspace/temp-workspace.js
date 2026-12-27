// Start an ungrouped session backed by a dedicated per-session temp workspace
// under ~/.dsh/tweakeroo/temp-workspaces/<chat-id> (or user-configured dir).
//
// Zero-cost when disabled: attaches NO listeners and performs NO slot swaps while
// `tempWorkspaceSession` is OFF.
// When enabled:
// 1. Appends a native-looking "× 不在工作区中工作" menu item right below
//    "+ 添加工作区..." inside the Workspace Picker dropdown.
// 2. Wraps `conversation.content` (and `conversation.composer.bar` as a backstop)
//    so temp-workspace sessions display "不在工作区中工作" on the workspace chip
//    and never lock the composer or force-open the workspace picker.

import { apiGet, apiPost, isReactComponent, isTweakerooPanelEvent, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

const TEMP_WORKSPACE_API_ROUTE = '/plugins/tweakeroo/temp-workspace'
export const VIRTUAL_TEMP_WORKSPACE_ID = '__dsh_tweakeroo_temp__'

const CLOSE_ICON_SVG = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4.25 4.25 11.75 11.75M11.75 4.25 4.25 11.75"/></svg>'
const CHECK_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>'

export function tempWorkspaceCloseSvg() { return CLOSE_ICON_SVG }

const knownTempSessionIds = new Set()
const knownTempRoots = new Set()

function normalizePathForMatch(p) {
  if (typeof p !== 'string') return ''
  let s = p.trim().replace(/\\/g, '/')
  if (!s) return ''
  while (s.length > 1 && s.endsWith('/') && !/^[a-zA-Z]:\/$/.test(s)) {
    s = s.slice(0, -1)
  }
  if (/^[a-zA-Z]:(\/|$)/.test(s)) {
    s = s.toLowerCase()
  }
  return s
}

export function rememberTempWorkspaceRoot(rootDir) {
  const norm = normalizePathForMatch(rootDir)
  if (norm) knownTempRoots.add(norm)
}

/**
 * Return true if the session row belongs to a temporary workspace managed by tweakeroo.
 */
export function isTempWorkspaceSessionRow(row, sessionId) {
  const id = sessionId || row?.id
  if (id && knownTempSessionIds.has(id)) return true
  const cwd = typeof row?.cwd === 'string' ? normalizePathForMatch(row.cwd) : ''
  if (!cwd) return false
  if (cwd.includes('/tweakeroo/temp-workspaces/')) return true
  for (const root of knownTempRoots) {
    if (root && (cwd === root || cwd.startsWith(`${root}/`))) return true
  }
  return false
}

function getCurrentMainSessionRow(ctx) {
  const sessions = serviceOf(ctx, 'sessions')
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || typeof byId !== 'object') return null
  return Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0) || null
}

function isCurrentSessionTempWorkspace(ctx) {
  const current = getCurrentMainSessionRow(ctx)
  return Boolean(current && isTempWorkspaceSessionRow(current, current.id))
}

function rowTimestampMs(row) {
  const raw = row?.updatedAt ?? row?.createdAt
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw) {
    const ms = Date.parse(raw)
    if (Number.isFinite(ms)) return ms
  }
  return 0
}

function findReusableBlankTempSession(ctx) {
  const sessions = serviceOf(ctx, 'sessions')
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || typeof byId !== 'object') return null

  const wsSnap = serviceOf(ctx, 'workspaces')?.list?.getSnapshot?.()
  const archivedRaw = wsSnap?.archivedSessionIds
  const archivedSet = archivedRaw instanceof Set
    ? archivedRaw
    : new Set(Array.isArray(archivedRaw) ? archivedRaw : [])
  const ownedSessionIds = new Set()
  if (Array.isArray(wsSnap?.items)) {
    for (const ws of wsSnap.items) {
      if (Array.isArray(ws?.sessionIds)) {
        for (const sid of ws.sessionIds) ownedSessionIds.add(sid)
      }
    }
  }

  let best = null
  let bestTs = -1
  for (const row of Object.values(byId)) {
    if (!row || typeof row.id !== 'string' || !row.id) continue
    if (row.blank !== true) continue
    if (row.origin === 'subagent' || row.origin === 'side') continue
    if (archivedSet.has(row.id) || ownedSessionIds.has(row.id)) continue
    if (!isTempWorkspaceSessionRow(row, row.id)) continue
    const ts = rowTimestampMs(row)
    if (!best || ts > bestTs) {
      best = row
      bestTs = ts
    }
  }
  return best
}

export async function startTempWorkspaceSession(ctx, fetchFn, win, { reuseBlank = true } = {}) {
  const uiWorkspace = serviceOf(ctx, 'uiWorkspace')
  if (reuseBlank && uiWorkspace && typeof uiWorkspace.openSession === 'function') {
    const reusable = findReusableBlankTempSession(ctx)
    if (reusable && typeof reusable.cwd === 'string' && reusable.cwd.trim() !== '') {
      const ensured = await apiPost(
        TEMP_WORKSPACE_API_ROUTE,
        { action: 'ensure-dir', dir: reusable.cwd },
        fetchFn,
        win,
      )
      if (ensured && ensured.ok) {
        knownTempSessionIds.add(reusable.id)
        uiWorkspace.openSession(reusable.id)
        return {
          sessionId: reusable.id,
          cwd: ensured.cwd || reusable.cwd,
          reused: true,
          createdDir: ensured.created === true,
        }
      }
    }
  }

  const allocated = await apiPost(TEMP_WORKSPACE_API_ROUTE, {}, fetchFn, win)
  if (!allocated || !allocated.ok || typeof allocated.cwd !== 'string' || allocated.cwd === '') {
    throw new Error(allocated?.error || '创建临时工作区目录失败')
  }
  if (typeof allocated.rootDir === 'string' && allocated.rootDir) {
    rememberTempWorkspaceRoot(allocated.rootDir)
  }
  const sessions = serviceOf(ctx, 'sessions')
  if (!sessions || typeof sessions.create !== 'function') {
    throw new Error('未检测到 sessions 服务')
  }
  // Passing `cwd` without `workspaceId` creates a session in DSH's "未分组" (Ungrouped) bucket.
  const sessionId = await sessions.create({ cwd: allocated.cwd })
  if (sessionId) knownTempSessionIds.add(sessionId)
  if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
    uiWorkspace.openSession(sessionId)
  }
  return { sessionId, cwd: allocated.cwd, reused: false }
}

export function createTempWorkspaceContentWrapper(Inner, settingsStore) {
  if (!React || typeof React.createElement !== 'function') return Inner
  const h = React.createElement
  return function TweakerooTempWorkspaceContentWrapper(props) {
    const sessionId = props?.sessionId
    const origUseWorkspaces = props?.useWorkspaces
    const origUseSessions = props?.useSessions
    const enabled = settingsStore.getSnapshot().tempWorkspaceSession === true
    const cacheRef = React.useRef(null)

    const sessionRow = typeof origUseSessions === 'function'
      ? origUseSessions((s) => (sessionId ? s?.byId?.[sessionId] : undefined))
      : undefined

    const wrappedUseWorkspaces = React.useCallback((selector) => {
      const raw = origUseWorkspaces((s) => s)
      let effective = raw
      if (
        enabled
        && sessionId
        && raw
        && Array.isArray(raw.items)
        && !raw.items.some((w) => Array.isArray(w?.sessionIds) && w.sessionIds.includes(sessionId))
        && isTempWorkspaceSessionRow(sessionRow, sessionId)
      ) {
        const label = t('tempWs.menuItem')
        const prev = cacheRef.current
        if (prev && prev.raw === raw && prev.sessionId === sessionId && prev.label === label) {
          effective = prev.value
        } else {
          effective = {
            ...raw,
            items: [
              ...raw.items,
              {
                workspaceId: VIRTUAL_TEMP_WORKSPACE_ID,
                title: label,
                sessionIds: [sessionId],
              },
            ],
          }
          cacheRef.current = { raw, sessionId, label, value: effective }
        }
      }
      return typeof selector === 'function' ? selector(effective) : effective
    }, [origUseWorkspaces, sessionId, sessionRow, enabled])

    if (typeof origUseWorkspaces !== 'function') {
      return h(Inner, props)
    }
    return h(Inner, { ...props, useWorkspaces: wrappedUseWorkspaces })
  }
}

function createComposerBarBackstopWrapper(Inner, ctx, settingsStore) {
  if (!React || typeof React.createElement !== 'function') return Inner
  const h = React.createElement
  return function TweakerooComposerBarBackstop(props) {
    if (
      props
      && props.disabled === true
      && typeof props.onRequestWorkspace === 'function'
      && props.sessionId
      && settingsStore.getSnapshot().tempWorkspaceSession === true
    ) {
      const sessions = serviceOf(ctx, 'sessions')
      const row = sessions?.list?.getSnapshot?.()?.byId?.[props.sessionId]
      if (isTempWorkspaceSessionRow(row, props.sessionId)) {
        const nextProps = { ...props, disabled: false, workspacePickerOpen: false }
        delete nextProps.onRequestWorkspace
        return h(Inner, nextProps)
      }
    }
    return h(Inner, props)
  }
}

export function installTempWorkspaceButton(ctx, settingsStore) {
  const slots = serviceOf(ctx, 'slots')
  const ITEM_ATTR = 'data-dsh-tweakeroo-no-workspace'
  let disposed = false
  let listenerBound = false
  let scanTimer = null
  let busy = false
  let rootsLoaded = false
  let restoreContentSwap = null
  let restoreComposerSwap = null

  function removeInjectedItems() {
    if (typeof document === 'undefined') return
    document.querySelectorAll(`[${ITEM_ATTR}]`).forEach((el) => el.remove())
  }

  function findAddWorkspaceMenuItem() {
    if (typeof document === 'undefined') return null
    // Fast-path: scope to open menus/listboxes/popovers instead of scanning every button on the page.
    const candidates = document.querySelectorAll(
      '[role="menuitem"], [role="option"], [role="menu"] button, [role="listbox"] button, [data-radix-popper-content-wrapper] button',
    )
    if (candidates.length === 0) return null
    for (const el of candidates) {
      if (el.hasAttribute(ITEM_ATTR)) continue
      const text = (el.textContent || '').trim()
      if (text === '添加工作区...' || text === '添加工作区…' || text === 'Add workspace...' || text === 'Add workspace…') {
        return el
      }
    }
    return null
  }

  function injectMenuOption() {
    scanTimer = null
    if (disposed || settingsStore.getSnapshot().tempWorkspaceSession !== true) return
    const addItem = findAddWorkspaceMenuItem()
    if (!addItem || !addItem.parentElement) return
    if (addItem.parentElement.querySelector(`[${ITEM_ATTR}]`)) return

    const active = isCurrentSessionTempWorkspace(ctx)
    const item = document.createElement('button')
    item.type = 'button'
    item.setAttribute('role', addItem.getAttribute('role') || 'menuitem')
    item.setAttribute(ITEM_ATTR, '1')
    item.className = addItem.className
    item.style.cssText = [
      'display:flex;align-items:center;justify-content:space-between;gap:8px;',
      'width:100%;text-align:left;cursor:pointer;',
    ].join('')

    const left = document.createElement('span')
    left.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;'
    const iconSpan = document.createElement('span')
    iconSpan.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.85;'
    iconSpan.innerHTML = tempWorkspaceCloseSvg()
    const labelSpan = document.createElement('span')
    labelSpan.textContent = t('tempWs.menuItem')
    left.appendChild(iconSpan)
    left.appendChild(labelSpan)
    item.appendChild(left)

    if (active) {
      const checkSpan = document.createElement('span')
      checkSpan.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.85;'
      checkSpan.innerHTML = CHECK_ICON_SVG
      item.appendChild(checkSpan)
    }

    item.addEventListener('click', (event) => {
      event.stopPropagation()
      event.preventDefault()
      if (busy) return
      // Dismiss the open picker popover cleanly.
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      } catch { /* ignore */ }
      // Already in a blank temp-workspace session -> ensure its directory exists on disk without spawning a duplicate.
      const current = getCurrentMainSessionRow(ctx)
      if (current && current.blank === true && isTempWorkspaceSessionRow(current, current.id)) {
        if (typeof current.cwd === 'string' && current.cwd.trim() !== '') {
          void apiPost(TEMP_WORKSPACE_API_ROUTE, { action: 'ensure-dir', dir: current.cwd })
        }
        return
      }
      busy = true
      item.style.opacity = '0.6'
      startTempWorkspaceSession(ctx)
        .catch((err) => { console.warn('[dsh-tweakeroo] temp workspace session failed:', err) })
        .finally(() => {
          busy = false
          item.style.opacity = '1'
        })
    })

    addItem.insertAdjacentElement('afterend', item)
  }

  function onDocumentInteraction(event) {
    if (disposed || isTweakerooPanelEvent(event) || settingsStore.getSnapshot().tempWorkspaceSession !== true) return
    if (scanTimer !== null) clearTimeout(scanTimer)
    scanTimer = setTimeout(injectMenuOption, 40)
  }

  function installSlotWrappers() {
    if (!slots) return
    if (!restoreContentSwap) {
      try {
        const factoryDef = slots._core?.factory?.('conversation.content')
        if (factoryDef && isReactComponent(factoryDef.component)) {
          const originalComponent = factoryDef.component
          const wrapped = createTempWorkspaceContentWrapper(originalComponent, settingsStore)
          factoryDef.component = wrapped
          restoreContentSwap = () => {
            if (factoryDef.component === wrapped) factoryDef.component = originalComponent
          }
        }
      } catch { /* ignore */ }
    }
    if (!restoreComposerSwap && typeof slots.entries === 'function') {
      try {
        const entries = slots.entries('conversation.composer.bar') || []
        const target = entries.find((entry) => isReactComponent(entry?.component))
        if (target) {
          const originalComponent = target.component
          const wrapped = createComposerBarBackstopWrapper(originalComponent, ctx, settingsStore)
          target.component = wrapped
          restoreComposerSwap = () => {
            if (target.component === wrapped) target.component = originalComponent
          }
        }
      } catch { /* ignore */ }
    }
  }

  function uninstallSlotWrappers() {
    if (restoreContentSwap) {
      const r = restoreContentSwap
      restoreContentSwap = null
      r()
    }
    if (restoreComposerSwap) {
      const r = restoreComposerSwap
      restoreComposerSwap = null
      r()
    }
  }

  function loadKnownRootsOnce() {
    if (rootsLoaded || typeof fetch !== 'function') return
    rootsLoaded = true
    apiGet(TEMP_WORKSPACE_API_ROUTE).then((res) => {
      if (res && res.ok) {
        if (res.rootDir) rememberTempWorkspaceRoot(res.rootDir)
        if (res.defaultRootDir) rememberTempWorkspaceRoot(res.defaultRootDir)
      }
    }).catch(() => {})
  }

  function syncEnabled() {
    if (disposed) return
    const enabled = settingsStore.getSnapshot().tempWorkspaceSession === true
    if (enabled) {
      loadKnownRootsOnce()
      installSlotWrappers()
      if (!listenerBound && typeof document !== 'undefined' && document.body) {
        document.addEventListener('click', onDocumentInteraction, true)
        listenerBound = true
      }
    } else {
      uninstallSlotWrappers()
      if (listenerBound && typeof document !== 'undefined') {
        document.removeEventListener('click', onDocumentInteraction, true)
        listenerBound = false
      }
      if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
      removeInjectedItems()
    }
  }

  const offChanged = typeof ctx?.on === 'function'
    ? ctx.on('slots/changed', (key) => {
      if (
        settingsStore.getSnapshot().tempWorkspaceSession === true
        && (key === 'factory:conversation.content' || key === 'conversation.composer.bar')
      ) {
        installSlotWrappers()
      }
    })
    : () => {}

  const unsub = settingsStore.subscribe(syncEnabled)
  syncEnabled()

  return () => {
    if (disposed) return
    disposed = true
    if (typeof offChanged === 'function') offChanged()
    unsub()
    uninstallSlotWrappers()
    if (listenerBound && typeof document !== 'undefined') {
      document.removeEventListener('click', onDocumentInteraction, true)
      listenerBound = false
    }
    if (scanTimer !== null) { clearTimeout(scanTimer); scanTimer = null }
    removeInjectedItems()
  }
}
