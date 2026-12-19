// Pinned workspaces local store for dsh-tweakeroo.

export const TWEAKEROO_PINNED_WORKSPACES_KEY = 'dsh-tweakeroo:pinned-workspaces'

/**
 * Parse a JSON array of pinned workspace IDs, preserving order and dropping duplicates.
 */
export function parsePinnedWorkspaces(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set()
    const out = []
    for (const item of parsed) {
      if (typeof item === 'string' && item !== '' && !seen.has(item)) {
        seen.add(item)
        out.push(item)
      }
    }
    return out
  } catch {
    return []
  }
}

/**
 * Create a reactive store for pinned workspace IDs backed by storage and `storage` events.
 */
export function createPinnedWorkspacesStore(storage, win) {
  let pinned = (() => {
    if (!storage || typeof storage.getItem !== 'function') return []
    try {
      return parsePinnedWorkspaces(storage.getItem(TWEAKEROO_PINNED_WORKSPACES_KEY))
    } catch {
      return []
    }
  })()
  const listeners = new Set()

  function emit() {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function persist(next) {
    if (storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(TWEAKEROO_PINNED_WORKSPACES_KEY, JSON.stringify(next))
      } catch {
        // Ignore storage errors.
      }
    }
  }

  function isPinned(workspaceId) {
    return typeof workspaceId === 'string' && pinned.includes(workspaceId)
  }

  function togglePin(workspaceId) {
    if (typeof workspaceId !== 'string' || workspaceId === '') return false
    const currentlyPinned = pinned.includes(workspaceId)
    pinned = currentlyPinned
      ? pinned.filter(id => id !== workspaceId)
      : [workspaceId, ...pinned]
    persist(pinned)
    emit()
    return !currentlyPinned
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_PINNED_WORKSPACES_KEY) return
    const next = parsePinnedWorkspaces(event.newValue)
    if (next.length === pinned.length && next.every((id, i) => id === pinned[i])) return
    pinned = next
    emit()
  }
  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => pinned,
    isPinned,
    togglePin,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}
