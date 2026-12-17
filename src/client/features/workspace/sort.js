// Workspace recency sorting + pinned workspace ordering wrapper on workspaces.list.
//
// Zero-cost when disabled: when both `workspaceRecentSort` and `workspacePinButton`
// are OFF (the default), nothing is patched and no subscriptions are held.

import { serviceOf } from '../../core/services.js'
import {
  WORKSPACE_VIEW_STORAGE_KEY,
  parseWorkspaceViewState,
  readWorkspaceViewState,
} from '../../core/settings-store.js'

export function currentRowSessionId(list) {
  const byId = list?.byId
  if (!byId || typeof byId !== 'object') return undefined
  let session = Object.values(byId).find(row => (row?.retainedBy?.mainView ?? 0) > 0)
  const seen = new Set()
  while (
    session
    && (session.origin === 'subagent' || session.origin === 'side')
    && session.parentId !== undefined
    && !seen.has(session.id)
  ) {
    seen.add(session.id)
    const parent = byId[session.parentId]
    if (parent === undefined) break
    session = parent
  }
  return session?.id
}

function isSessionVisible(session, currentId, archivedSet, archivedFilter) {
  if (!session) return false
  if (session.origin === 'subagent' || session.origin === 'side') return false
  if (session.blank && session.id !== currentId) return false
  if (archivedFilter === 'show') return true
  if (archivedFilter === 'only') return archivedSet.has(session.id)
  return !archivedSet.has(session.id)
}

function normalizeFolderPath(folderPath) {
  if (typeof folderPath !== 'string') return ''
  const isWindows = /^[A-Za-z]:[/\\]/.test(folderPath) || folderPath.startsWith('\\\\')
  return (isWindows ? folderPath.replaceAll('\\', '/') : folderPath).replace(/\/+$/, '')
}

function owningParentFolder(path, parents) {
  const child = normalizeFolderPath(path)
  if (child === '') return undefined
  let owner
  let bestLength = -1
  for (const parent of parents) {
    const root = normalizeFolderPath(parent)
    if (root.length > bestLength && child !== root && child.startsWith(`${root}/`)) {
      owner = parent
      bestLength = root.length
    }
  }
  return owner
}

export function sortWorkspacesByRecency(items, sessionList, archivedSessionIds, viewState) {
  if (!Array.isArray(items) || items.length <= 1) return items
  if (viewState?.orderBy !== 'updated') return items
  const byId = sessionList?.byId
  if (!byId || typeof byId !== 'object') return items

  const archivedSet = new Set(Array.isArray(archivedSessionIds) ? archivedSessionIds : [])
  const archivedFilter = viewState.archivedFilter ?? 'default'
  const currentId = currentRowSessionId(sessionList)

  const rankByWorkspaceId = new Map()
  for (const workspace of items) {
    let latest = Number.NEGATIVE_INFINITY
    const sessionIds = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : []
    for (const id of sessionIds) {
      const summary = byId[id]
      if (!isSessionVisible(summary, currentId, archivedSet, archivedFilter)) continue
      const updatedAt = typeof summary.updatedAt === 'number' && Number.isFinite(summary.updatedAt)
        ? summary.updatedAt
        : Number.NEGATIVE_INFINITY
      if (updatedAt > latest) latest = updatedAt
    }
    rankByWorkspaceId.set(workspace.workspaceId, latest)
  }

  if (viewState.groupBy === 'workspace-tree') {
    const idByPath = new Map()
    for (const workspace of items) {
      if (typeof workspace?.path === 'string' && workspace.path !== '') {
        idByPath.set(workspace.path, workspace.workspaceId)
      }
    }
    const paths = [...idByPath.keys()]
    const parentById = new Map()
    for (const workspace of items) {
      const parentPath = owningParentFolder(workspace.path, paths)
      if (parentPath !== undefined) {
        parentById.set(workspace.workspaceId, idByPath.get(parentPath))
      }
    }
    for (const workspace of items) {
      const ownRank = rankByWorkspaceId.get(workspace.workspaceId) ?? Number.NEGATIVE_INFINITY
      if (!Number.isFinite(ownRank)) continue
      const visited = new Set([workspace.workspaceId])
      let parentId = parentById.get(workspace.workspaceId)
      while (parentId !== undefined && !visited.has(parentId)) {
        visited.add(parentId)
        const currentParentRank = rankByWorkspaceId.get(parentId) ?? Number.NEGATIVE_INFINITY
        if (ownRank > currentParentRank) {
          rankByWorkspaceId.set(parentId, ownRank)
        }
        parentId = parentById.get(parentId)
      }
    }
  }

  const indexed = items.map((workspace, index) => ({
    workspace,
    index,
    rank: rankByWorkspaceId.get(workspace.workspaceId) ?? Number.NEGATIVE_INFINITY,
  }))

  indexed.sort((a, b) => {
    if (a.rank !== b.rank) return b.rank - a.rank
    return a.index - b.index
  })

  let changed = false
  for (let i = 0; i < indexed.length; i++) {
    if (indexed[i].workspace !== items[i]) {
      changed = true
      break
    }
  }
  if (!changed) return items
  return indexed.map(entry => entry.workspace)
}

export function applyPinnedWorkspaceOrder(items, pinnedWorkspaceIds) {
  if (!Array.isArray(items) || items.length <= 1) return items
  if (!Array.isArray(pinnedWorkspaceIds) || pinnedWorkspaceIds.length === 0) return items
  const pinRank = new Map()
  for (let i = 0; i < pinnedWorkspaceIds.length; i++) {
    pinRank.set(pinnedWorkspaceIds[i], i)
  }
  const pinned = []
  const rest = []
  for (const item of items) {
    if (pinRank.has(item?.workspaceId)) pinned.push(item)
    else rest.push(item)
  }
  if (pinned.length === 0) return items
  pinned.sort((a, b) => (pinRank.get(a.workspaceId) ?? 0) - (pinRank.get(b.workspaceId) ?? 0))
  const combined = [...pinned, ...rest]
  let changed = false
  for (let i = 0; i < combined.length; i++) {
    if (combined[i] !== items[i]) {
      changed = true
      break
    }
  }
  return changed ? combined : items
}

function orderKeyOf(items) {
  if (!Array.isArray(items) || items.length === 0) return ''
  return items.map(item => item?.workspaceId ?? '').join('\u0000')
}

export function installWorkspaceRecencySort(ctx, settingsStore, pinnedStore, env = {}) {
  const workspaces = serviceOf(ctx, 'workspaces')
  const sessions = serviceOf(ctx, 'sessions')
  const workspaceList = workspaces?.list
  const sessionList = sessions?.list

  if (
    !workspaceList
    || typeof workspaceList.getSnapshot !== 'function'
    || typeof workspaceList.subscribe !== 'function'
    || !sessionList
    || typeof sessionList.getSnapshot !== 'function'
    || typeof sessionList.subscribe !== 'function'
  ) {
    return () => {}
  }

  const win = env.window ?? (typeof window !== 'undefined' ? window : undefined)
  const storage = env.localStorage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
  const storageProto = env.storageProto ?? (typeof Storage !== 'undefined' ? Storage.prototype : undefined)

  let disposed = false
  let activeCleanup = null

  function shouldBeActive() {
    const s = settingsStore.getSnapshot()
    return s.workspaceRecentSort === true || s.workspacePinButton === true
  }

  function mountPatch() {
    if (activeCleanup || disposed) return

    const originalGetSnapshot = workspaceList.getSnapshot.bind(workspaceList)
    const originalSubscribe = workspaceList.subscribe.bind(workspaceList)
    const hadOwnGetSnapshot = Object.prototype.hasOwnProperty.call(workspaceList, 'getSnapshot')
    const hadOwnSubscribe = Object.prototype.hasOwnProperty.call(workspaceList, 'subscribe')
    const prevOwnGetSnapshot = hadOwnGetSnapshot ? workspaceList.getSnapshot : undefined
    const prevOwnSubscribe = hadOwnSubscribe ? workspaceList.subscribe : undefined

    const extraListeners = new Set()
    let currentViewState = readWorkspaceViewState(storage)
    let notifyTimer = null
    let sessionTimer = null
    let patchDisposed = false

    let cachedRawSnapshot = null
    let cachedOrderKey = ''
    let cachedResultSnapshot = null

    function computeSnapshot() {
      const raw = originalGetSnapshot()
      if (!raw || !Array.isArray(raw.items) || raw.items.length <= 1) {
        cachedRawSnapshot = raw
        cachedOrderKey = orderKeyOf(raw?.items)
        cachedResultSnapshot = raw
        return raw
      }

      const s = settingsStore.getSnapshot()
      let orderedItems = raw.items
      if (s.workspaceRecentSort === true && currentViewState.orderBy === 'updated') {
        orderedItems = sortWorkspacesByRecency(
          orderedItems,
          sessionList.getSnapshot(),
          raw.archivedSessionIds,
          currentViewState,
        )
      }
      if (s.workspacePinButton === true && pinnedStore) {
        orderedItems = applyPinnedWorkspaceOrder(orderedItems, pinnedStore.getSnapshot())
      }

      const nextOrderKey = orderKeyOf(orderedItems)
      if (orderedItems === raw.items) {
        cachedRawSnapshot = raw
        cachedOrderKey = nextOrderKey
        cachedResultSnapshot = raw
        return raw
      }
      if (cachedRawSnapshot === raw && cachedOrderKey === nextOrderKey && cachedResultSnapshot !== null) {
        return cachedResultSnapshot
      }

      const nextSnapshot = { ...raw, items: orderedItems }
      cachedRawSnapshot = raw
      cachedOrderKey = nextOrderKey
      cachedResultSnapshot = nextSnapshot
      return nextSnapshot
    }

    function flushListeners() {
      notifyTimer = null
      const targets = new Set(extraListeners)
      const internalListeners = workspaceList.listeners
      if (internalListeners && typeof internalListeners[Symbol.iterator] === 'function') {
        for (const listener of internalListeners) {
          if (typeof listener === 'function') targets.add(listener)
        }
      }
      for (const listener of targets) {
        try { listener() } catch { /* isolate */ }
      }
    }

    function scheduleNotify() {
      if (patchDisposed || notifyTimer !== null) return
      notifyTimer = setTimeout(flushListeners, 0)
    }

    workspaceList.getSnapshot = function getSortedSnapshot() {
      return computeSnapshot()
    }

    workspaceList.subscribe = function subscribeWithRecency(listener) {
      extraListeners.add(listener)
      const unsubscribe = originalSubscribe(listener)
      return () => {
        extraListeners.delete(listener)
        unsubscribe()
      }
    }

    const unsubSessions = sessionList.subscribe(() => {
      if (patchDisposed || settingsStore.getSnapshot().workspaceRecentSort !== true || currentViewState.orderBy !== 'updated') {
        return
      }
      if (sessionTimer !== null) return
      sessionTimer = setTimeout(() => {
        sessionTimer = null
        if (patchDisposed) return
        const prevKey = cachedOrderKey
        const prevResult = cachedResultSnapshot
        const next = computeSnapshot()
        if (next !== prevResult || cachedOrderKey !== prevKey) {
          scheduleNotify()
        }
      }, 400)
    })

    const unsubPinned = pinnedStore ? pinnedStore.subscribe(() => {
      if (patchDisposed || settingsStore.getSnapshot().workspacePinButton !== true) return
      scheduleNotify()
    }) : () => {}

    function syncViewStateFromRaw(rawValue) {
      if (patchDisposed) return
      const next = parseWorkspaceViewState(rawValue)
      if (
        next.orderBy === currentViewState.orderBy
        && next.groupBy === currentViewState.groupBy
        && next.archivedFilter === currentViewState.archivedFilter
      ) {
        return
      }
      currentViewState = next
      scheduleNotify()
    }

    let restoreSetItem = () => {}
    if (storageProto && typeof storageProto.setItem === 'function') {
      const prevSetItem = storageProto.setItem
      const wrappedSetItem = function wrappedWorkspaceViewSetItem(key, value) {
        const result = prevSetItem.call(this, key, value)
        if (key === WORKSPACE_VIEW_STORAGE_KEY && (!storage || this === storage)) {
          syncViewStateFromRaw(String(value))
        }
        return result
      }
      try {
        storageProto.setItem = wrappedSetItem
        restoreSetItem = () => {
          if (storageProto.setItem === wrappedSetItem) {
            storageProto.setItem = prevSetItem
          }
        }
      } catch {
        // Non-writable Storage.prototype.
      }
    }

    const onStorageEvent = (event) => {
      if (event?.key === WORKSPACE_VIEW_STORAGE_KEY) {
        syncViewStateFromRaw(event.newValue)
      }
    }
    win?.addEventListener?.('storage', onStorageEvent)

    scheduleNotify()

    activeCleanup = {
      notify: scheduleNotify,
      dispose() {
        if (patchDisposed) return
        patchDisposed = true
        if (notifyTimer !== null) { clearTimeout(notifyTimer); notifyTimer = null }
        if (sessionTimer !== null) { clearTimeout(sessionTimer); sessionTimer = null }
        unsubSessions()
        unsubPinned()
        restoreSetItem()
        win?.removeEventListener?.('storage', onStorageEvent)
        if (hadOwnGetSnapshot) workspaceList.getSnapshot = prevOwnGetSnapshot
        else delete workspaceList.getSnapshot
        if (hadOwnSubscribe) workspaceList.subscribe = prevOwnSubscribe
        else delete workspaceList.subscribe
        extraListeners.clear()
        flushListeners()
      },
    }
  }

  function syncActiveState() {
    if (disposed) return
    if (shouldBeActive()) {
      if (!activeCleanup) mountPatch()
      else activeCleanup.notify()
    } else if (activeCleanup) {
      const c = activeCleanup
      activeCleanup = null
      c.dispose()
    }
  }

  const unsubSettings = settingsStore.subscribe(syncActiveState)
  syncActiveState()

  return () => {
    if (disposed) return
    disposed = true
    unsubSettings()
    if (activeCleanup) {
      const c = activeCleanup
      activeCleanup = null
      c.dispose()
    }
  }
}
