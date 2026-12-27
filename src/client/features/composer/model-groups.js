// In-place accordion grouping and pinned favorites for DSH's native model list.
//
// - Default OFF (`enabled: false`): zero CSS, zero observers, zero DOM changes until enabled.
// - Enhances DSH's native `pane === 'model'` list (`[data-menu-group]`) directly in-place,
//   preserving the native trigger, root menu, `effort-slider`, `.options` slot, themes,
//   pending spinners, error toasts, and `/model` shared directory synchronization.
// - Features:
//   1. Collapsible provider group headers with chevron, model count badge, and active-group dot.
//   2. Top "Favorites" pinned group with inline per-row star toggle (never closes the menu).
//   3. Search-aware auto-expand: typing in "Search models..." expands matching groups without
//      overwriting saved fold states, and restores them on clear.
//   4. Persists favorites and group fold states in `dsh-tweakeroo:model-groups` (host-synced).

import { isTweakerooPanelEvent, serviceOf } from '../../core/services.js'
import { t } from '../../core/i18n.js'

export const TWEAKEROO_MODEL_GROUPS_KEY = 'dsh-tweakeroo:model-groups'
export const FAVORITES_GROUP_ID = '__favorites__'

const MG_MAX_FAVORITES = 64
const MG_MAX_SAVED_GROUPS = 128

const MG_STYLE_ATTR = 'data-dsh-tweakeroo-model-groups-style'
const MG_ENHANCED_ATTR = 'data-dsh-mg-enhanced'
const MG_PROVIDER_ATTR = 'data-dsh-mg-provider'
const MG_COLLAPSED_ATTR = 'data-dsh-mg-collapsed'
const MG_EXPANDED_ATTR = 'data-dsh-mg-expanded'
const MG_CURRENT_ATTR = 'data-dsh-mg-current'
const MG_HEADER_BOUND_ATTR = 'data-dsh-mg-header'
const MG_CARET_ATTR = 'data-dsh-mg-caret'
const MG_META_ATTR = 'data-dsh-mg-meta'
const MG_COUNT_ATTR = 'data-dsh-mg-count'
const MG_DOT_ATTR = 'data-dsh-mg-current-dot'
const MG_STAR_ATTR = 'data-dsh-mg-star'
const MG_FAV_SECTION_ATTR = 'data-dsh-mg-favorites'
const MG_FAV_HEADER_ATTR = 'data-dsh-mg-fav-header'
const MG_FAV_ROW_ATTR = 'data-dsh-mg-fav-row'
const MG_KB_MODE_ATTR = 'data-dsh-mg-kb'
const MG_KB_ACTIVE_ATTR = 'data-dsh-mg-kb-active'

export const DEFAULT_MODEL_GROUPS_SETTINGS = Object.freeze({
  enabled: false,
  showFavorites: true,
  rememberState: true,
  favorites: Object.freeze([]),
  expandedGroups: Object.freeze([]),
  collapsedGroups: Object.freeze([]),
})

/**
 * Build a stable canonical key for a `(providerId, modelId)` pair.
 */
export function makeModelFavoriteKey(providerId, modelId) {
  const p = typeof providerId === 'string' ? providerId.trim() : ''
  const m = typeof modelId === 'string' ? modelId.trim() : ''
  if (!p || !m) return ''
  return `${p}::${m}`
}

function mgSanitizeStringList(value, limit) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
    if (out.length >= limit) break
  }
  return out
}

function mgSameStringArray(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Parse and validate persisted model-groups settings from JSON.
 */
export function parseModelGroupsSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return {
      ...DEFAULT_MODEL_GROUPS_SETTINGS,
      favorites: [],
      expandedGroups: [],
      collapsedGroups: [],
    }
  }
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return {
        ...DEFAULT_MODEL_GROUPS_SETTINGS,
        favorites: [],
        expandedGroups: [],
        collapsedGroups: [],
      }
    }
    const favorites = mgSanitizeStringList(p.favorites, MG_MAX_FAVORITES)
    const collapsedGroups = mgSanitizeStringList(p.collapsedGroups, MG_MAX_SAVED_GROUPS)
    const collapsedSet = new Set(collapsedGroups)
    const expandedGroups = mgSanitizeStringList(p.expandedGroups, MG_MAX_SAVED_GROUPS)
      .filter((id) => !collapsedSet.has(id))
    return {
      enabled: p.enabled === true,
      showFavorites: typeof p.showFavorites === 'boolean' ? p.showFavorites : DEFAULT_MODEL_GROUPS_SETTINGS.showFavorites,
      rememberState: typeof p.rememberState === 'boolean' ? p.rememberState : DEFAULT_MODEL_GROUPS_SETTINGS.rememberState,
      favorites,
      expandedGroups,
      collapsedGroups,
    }
  } catch {
    return {
      ...DEFAULT_MODEL_GROUPS_SETTINGS,
      favorites: [],
      expandedGroups: [],
      collapsedGroups: [],
    }
  }
}

function mgSettingsEqual(a, b) {
  return a.enabled === b.enabled
    && a.showFavorites === b.showFavorites
    && a.rememberState === b.rememberState
    && mgSameStringArray(a.favorites, b.favorites)
    && mgSameStringArray(a.expandedGroups, b.expandedGroups)
    && mgSameStringArray(a.collapsedGroups, b.collapsedGroups)
}

/**
 * Create a reactive, storage-backed store for model-list grouping & favorites.
 */
export function createModelGroupsStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return parseModelGroupsSettings(null)
    try {
      return parseModelGroupsSettings(storage.getItem(TWEAKEROO_MODEL_GROUPS_KEY))
    } catch {
      return parseModelGroupsSettings(null)
    }
  })()
  const listeners = new Set()

  function emit() {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function commit(next) {
    if (mgSettingsEqual(current, next)) return
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_MODEL_GROUPS_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
  }

  function update(patch) {
    if (!patch || typeof patch !== 'object') return
    const next = parseModelGroupsSettings(JSON.stringify({ ...current, ...patch }))
    commit(next)
  }

  function toggleFavorite(providerId, modelId) {
    const key = makeModelFavoriteKey(providerId, modelId)
    if (!key) return false
    const idx = current.favorites.indexOf(key)
    let nextFavs
    let added
    if (idx >= 0) {
      nextFavs = current.favorites.filter((item) => item !== key)
      added = false
    } else {
      nextFavs = [...current.favorites, key].slice(0, MG_MAX_FAVORITES)
      added = true
    }
    commit({ ...current, favorites: nextFavs })
    return added
  }

  function setGroupExpanded(groupId, expanded) {
    const id = typeof groupId === 'string' ? groupId.trim() : ''
    if (!id) return
    const nextExpanded = current.expandedGroups.filter((item) => item !== id)
    const nextCollapsed = current.collapsedGroups.filter((item) => item !== id)
    if (expanded) {
      nextExpanded.push(id)
    } else {
      nextCollapsed.push(id)
    }
    commit({
      ...current,
      expandedGroups: nextExpanded.slice(-MG_MAX_SAVED_GROUPS),
      collapsedGroups: nextCollapsed.slice(-MG_MAX_SAVED_GROUPS),
    })
  }

  function resetGroupStates() {
    if (current.expandedGroups.length === 0 && current.collapsedGroups.length === 0) return
    commit({ ...current, expandedGroups: [], collapsedGroups: [] })
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_MODEL_GROUPS_KEY) return
    const next = parseModelGroupsSettings(event.newValue)
    if (mgSettingsEqual(current, next)) return
    current = next
    emit()
  }
  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => current,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    update,
    toggleFavorite,
    setGroupExpanded,
    resetGroupStates,
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

/**
 * Determine whether a provider or favorites group should be expanded.
 *
 * - While searching, all matching groups auto-expand (unless explicitly collapsed mid-search).
 * - When `rememberState` is enabled, saved `collapsedGroups` / `expandedGroups` win over defaults.
 * - Untouched groups default to expanded only for Favorites and the current model's provider.
 */
export function resolveGroupExpanded(groupId, {
  isCurrent = false,
  isSearching = false,
  settings = DEFAULT_MODEL_GROUPS_SETTINGS,
  sessionExpanded = null,
  sessionCollapsed = null,
  searchCollapsed = null,
} = {}) {
  if (isSearching) {
    return !(searchCollapsed && searchCollapsed.has(groupId))
  }
  const defaultOpen = groupId === FAVORITES_GROUP_ID || isCurrent === true
  if (settings?.rememberState !== false) {
    if (Array.isArray(settings?.collapsedGroups) && settings.collapsedGroups.includes(groupId)) {
      return false
    }
    if (Array.isArray(settings?.expandedGroups) && settings.expandedGroups.includes(groupId)) {
      return true
    }
    return defaultOpen
  }
  if (sessionCollapsed && sessionCollapsed.has(groupId)) return false
  if (sessionExpanded && sessionExpanded.has(groupId)) return true
  return defaultOpen
}

const MG_CSS = `
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group],
[${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] {
  position: relative;
}
[${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] {
  margin-bottom: 4px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.16));
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] + section[data-menu-group] {
  margin-top: 2px;
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > [data-menu-group-heading],
[${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] > [${MG_FAV_HEADER_ATTR}="1"] {
  position: sticky;
  top: 0;
  z-index: 2;
  box-sizing: border-box;
  display: flex !important;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 4px 7px !important;
  border-radius: var(--dsw-radius-md, 8px);
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary));
  font-size: 12px !important;
  line-height: 18px !important;
  font-weight: 550 !important;
  cursor: pointer;
  user-select: none;
  transition: background-color 120ms ease, color 120ms ease;
}
[${MG_ENHANCED_ATTR}="1"] > section[${MG_CURRENT_ATTR}="1"] > [data-menu-group-heading],
[${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] > [${MG_FAV_HEADER_ATTR}="1"] {
  color: var(--dsw-alias-label-primary, inherit);
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > [data-menu-group-heading][data-stuck],
[${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] > [${MG_FAV_HEADER_ATTR}="1"][data-stuck] {
  background: var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2, #fff));
}
@media (hover: hover) {
  [${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > [data-menu-group-heading]:hover,
  [${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] > [${MG_FAV_HEADER_ATTR}="1"]:hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
    color: var(--dsw-alias-label-primary, inherit);
  }
  [${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > [data-menu-group-heading][data-stuck]:hover,
  [${MG_ENHANCED_ATTR}="1"] > section[${MG_FAV_SECTION_ATTR}="1"] > [${MG_FAV_HEADER_ATTR}="1"][data-stuck]:hover {
    background: linear-gradient(var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)), var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12))), var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2, #fff));
  }
}
[${MG_ENHANCED_ATTR}="1"] [${MG_CARET_ATTR}="1"] {
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-tertiary, currentColor);
  transition: transform 140ms ease;
}
[${MG_ENHANCED_ATTR}="1"] > section[${MG_EXPANDED_ATTR}="1"] [${MG_CARET_ATTR}="1"] {
  transform: rotate(90deg);
}
[${MG_ENHANCED_ATTR}="1"] [${MG_META_ATTR}="1"] {
  margin-left: auto;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_DOT_ATTR}="1"] {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #4d6bfe));
  flex: 0 0 auto;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_COUNT_ATTR}="1"] {
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary, currentColor);
  padding: 0 5px;
  min-width: 18px;
  box-sizing: border-box;
  text-align: center;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
}
[${MG_ENHANCED_ATTR}="1"] > section[${MG_COLLAPSED_ATTR}="1"] > button[role="menuitemradio"],
[${MG_ENHANCED_ATTR}="1"] > section[${MG_COLLAPSED_ATTR}="1"] > [${MG_FAV_ROW_ATTR}="1"] {
  display: none !important;
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > button[role="menuitemradio"] {
  position: relative;
  padding-left: 19px !important;
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > button[role="menuitemradio"]::before {
  content: '';
  position: absolute;
  left: 10px;
  top: 4px;
  bottom: 4px;
  width: 1.5px;
  border-radius: 1px;
  background: var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  pointer-events: none;
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > button[role="menuitemradio"][aria-checked="true"]::before {
  background: var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #4d6bfe));
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > button[role="menuitemradio"] > [class*="check"] {
  order: 1;
}
[${MG_ENHANCED_ATTR}="1"] > section[data-menu-group] > button[role="menuitemradio"] > [class*="check"]:empty,
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"] > .dsh-mg-fav-check:empty {
  display: none;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_STAR_ATTR}="1"] {
  order: 2;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: -1px -2px -1px 0;
  border-radius: 6px;
  color: var(--dsw-alias-label-tertiary, currentColor);
  opacity: 0;
  cursor: pointer;
  transition: opacity 110ms ease, color 110ms ease, background-color 110ms ease;
}
[${MG_ENHANCED_ATTR}="1"] button[role="menuitemradio"]:hover [${MG_STAR_ATTR}="1"],
[${MG_ENHANCED_ATTR}="1"] button[role="menuitemradio"]:focus-visible [${MG_STAR_ATTR}="1"],
[${MG_ENHANCED_ATTR}="1"] button[role="menuitemradio"][data-highlighted] [${MG_STAR_ATTR}="1"],
[${MG_ENHANCED_ATTR}="1"] button[role="menuitemradio"][${MG_KB_ACTIVE_ATTR}="1"] [${MG_STAR_ATTR}="1"],
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"]:hover [${MG_STAR_ATTR}="1"],
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"][${MG_KB_ACTIVE_ATTR}="1"] [${MG_STAR_ATTR}="1"] {
  opacity: 0.72;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_STAR_ATTR}="1"][data-starred="1"] {
  opacity: 1 !important;
  color: #f59e0b;
}
@media (hover: hover) {
  [${MG_ENHANCED_ATTR}="1"] [${MG_STAR_ATTR}="1"]:hover {
    opacity: 1 !important;
    color: #f59e0b;
    background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  }
}
@media (hover: none) {
  [${MG_ENHANCED_ATTR}="1"] [${MG_STAR_ATTR}="1"] {
    opacity: 0.55;
  }
}
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"] {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 5px 7px 5px 19px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  line-height: 18px;
  text-align: left;
  cursor: pointer;
  user-select: none;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"]::before {
  content: '';
  position: absolute;
  left: 10px;
  top: 4px;
  bottom: 4px;
  width: 1.5px;
  border-radius: 1px;
  background: rgba(245, 158, 11, 0.35);
  pointer-events: none;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"][aria-checked="true"]::before {
  background: var(--dsw-alias-state-business-primary, var(--ds-accent-primary, #4d6bfe));
}
@media (hover: hover) {
  [${MG_ENHANCED_ATTR}="1"] [${MG_FAV_ROW_ATTR}="1"]:hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  }
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 18px;
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-provider {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 14px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-check {
  order: 1;
  flex: 0 0 14px;
  width: 14px;
  height: 14px;
  display: inline-grid;
  place-items: center;
  color: var(--dsw-alias-label-primary, inherit);
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-star-badge {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #f59e0b;
}
[${MG_ENHANCED_ATTR}="1"] .dsh-mg-fav-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[${MG_ENHANCED_ATTR}="1"][${MG_KB_MODE_ATTR}="1"] button[role="menuitemradio"][data-highlighted] {
  background: transparent;
}
[${MG_ENHANCED_ATTR}="1"] [${MG_KB_ACTIVE_ATTR}="1"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14)) !important;
}
`

const MG_SVG_NS = 'http://www.w3.org/2000/svg'

function mgCreateSvgIcon(doc, viewBox, size, pathD, filled = false) {
  const svg = doc.createElementNS ? doc.createElementNS(MG_SVG_NS, 'svg') : doc.createElement('svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('aria-hidden', 'true')
  const path = doc.createElementNS ? doc.createElementNS(MG_SVG_NS, 'path') : doc.createElement('path')
  path.setAttribute('d', pathD)
  if (filled) {
    path.setAttribute('fill', 'currentColor')
  } else {
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '1.7')
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
  }
  svg.appendChild(path)
  return svg
}

const MG_CHEVRON_PATH = 'M6 4l4 4-4 4'
const MG_CHECK_PATH = 'M3.5 8.5l3 3 6-6.5'
// Single shared star geometry stroked identically in both states so filled and outline stars match pixel-for-pixel.
const MG_STAR_PATH = 'M8 1.75l1.93 3.91 4.32.63-3.12 3.05.74 4.3L8 11.61l-3.87 2.03.74-4.3L1.75 6.29l4.32-.63L8 1.75z'

function mgCreateStarGraphic(doc, starred, size = 16) {
  const svg = doc.createElementNS ? doc.createElementNS(MG_SVG_NS, 'svg') : doc.createElement('svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('aria-hidden', 'true')
  const path = doc.createElementNS ? doc.createElementNS(MG_SVG_NS, 'path') : doc.createElement('path')
  path.setAttribute('d', MG_STAR_PATH)
  path.setAttribute('fill', starred ? 'currentColor' : 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.45')
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  svg.appendChild(path)
  return svg
}

function mgDirectChildren(el, predicate) {
  const out = []
  const kids = el?.children
  if (!kids) return out
  for (let i = 0; i < kids.length; i += 1) {
    if (predicate(kids[i])) out.push(kids[i])
  }
  return out
}

function mgHeadingText(heading) {
  if (!heading) return ''
  let text = ''
  const nodes = heading.childNodes
  if (nodes && nodes.length > 0) {
    for (let i = 0; i < nodes.length; i += 1) {
      if (nodes[i].nodeType === 3) text += nodes[i].nodeValue || ''
    }
  }
  const trimmed = text.trim()
  return trimmed || String(heading.textContent || '').trim()
}

function mgCloneLabelSafely(doc, labelHost) {
  if (!labelHost) return null
  if (typeof labelHost.cloneNode === 'function') {
    const clone = labelHost.cloneNode(true)
    const strip = (node) => {
      if (!node || node.nodeType !== 1) return
      node.removeAttribute?.('id')
      node.removeAttribute?.('data-provider-id')
      node.removeAttribute?.('data-model-id')
      const children = node.children
      if (children) {
        for (let i = 0; i < children.length; i += 1) strip(children[i])
      }
    }
    strip(clone)
    return clone
  }
  const span = doc.createElement('span')
  span.textContent = String(labelHost.textContent || '').trim()
  return span
}

function mgFindModelGroupsContainer(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return null
  const menus = root.querySelectorAll('div[role="menu"]')
  for (let i = 0; i < menus.length; i += 1) {
    const el = menus[i]
    if (el.hidden) continue
    const sections = mgDirectChildren(el, (c) => c.tagName === 'SECTION' && c.hasAttribute?.('data-menu-group'))
    if (sections.length === 0) continue
    if (sections[0].querySelector?.('button[role="menuitemradio"] [data-provider-id][data-model-id]')) {
      return el
    }
  }
  return null
}

function mgFindMenuSurfaceFor(groupsEl) {
  if (!groupsEl) return null
  return groupsEl.closest?.('[data-model-menu], [role="group"], [id$="-menu"]') || groupsEl.parentElement || null
}

function mgReadSearchQuery(menuEl) {
  const input = menuEl?.querySelector?.('input[role="searchbox"]')
  return input && typeof input.value === 'string' ? input.value.trim() : ''
}

function mgEnsureStyles(doc) {
  if (!doc?.head) return
  if (doc.querySelector?.(`style[${MG_STYLE_ATTR}="1"]`)) return
  const style = doc.createElement('style')
  style.setAttribute(MG_STYLE_ATTR, '1')
  style.textContent = MG_CSS
  doc.head.appendChild(style)
}

function mgRemoveStyles(doc) {
  doc?.querySelectorAll?.(`style[${MG_STYLE_ATTR}="1"]`).forEach((el) => el.remove())
}

function mgCleanupEnhancedContainer(groupsEl, boundHeaders) {
  if (!groupsEl) return
  groupsEl.removeAttribute?.(MG_ENHANCED_ATTR)
  groupsEl.removeAttribute?.(MG_KB_MODE_ATTR)
  groupsEl.querySelectorAll?.(`[${MG_FAV_SECTION_ATTR}="1"]`).forEach((el) => {
    const h = el.querySelector?.(`[${MG_FAV_HEADER_ATTR}="1"]`)
    if (h) boundHeaders?.get(h)?.detach?.()
    el.remove()
  })
  groupsEl.querySelectorAll?.(`[${MG_CARET_ATTR}="1"], [${MG_META_ATTR}="1"], [${MG_STAR_ATTR}="1"]`).forEach((el) => el.remove())
  groupsEl.querySelectorAll?.(`[${MG_KB_ACTIVE_ATTR}]`).forEach((el) => el.removeAttribute(MG_KB_ACTIVE_ATTR))
  const sections = mgDirectChildren(groupsEl, (c) => c.tagName === 'SECTION' && c.hasAttribute?.('data-menu-group'))
  for (const sec of sections) {
    sec.removeAttribute?.(MG_PROVIDER_ATTR)
    sec.removeAttribute?.(MG_COLLAPSED_ATTR)
    sec.removeAttribute?.(MG_EXPANDED_ATTR)
    sec.removeAttribute?.(MG_CURRENT_ATTR)
    const heading = mgDirectChildren(sec, (c) => c.hasAttribute?.('data-menu-group-heading'))[0]
    if (heading) {
      boundHeaders?.get(heading)?.detach?.()
      heading.removeAttribute?.(MG_HEADER_BOUND_ATTR)
      heading.removeAttribute?.('role')
      heading.removeAttribute?.('aria-expanded')
      heading.removeAttribute?.('aria-label')
    }
  }
}

/**
 * Install the in-place model-list accordion grouping and favorites engine.
 * Safe no-op when `modelGroupsStore.getSnapshot().enabled !== true`.
 */
export function installModelGroupsEngine(ctx, modelGroupsStore, docOverride) {
  const doc = docOverride ?? (typeof document !== 'undefined' ? document : null)
  if (!doc || !modelGroupsStore) return () => {}

  let disposed = false
  let bodyObserver = null
  let menuObserver = null
  let observedMenuEl = null
  let activeGroupsEl = null
  let activeSearchInput = null
  let syncScheduled = false
  let syncing = false
  let lastSearchQuery = ''
  let docListenersBound = false
  let scanTimer = null

  // Ephemeral per-open state (reset whenever a new model list opens)
  const sessionExpanded = new Set()
  const sessionCollapsed = new Set()
  const searchCollapsed = new Set()
  let kbIndex = -1

  // Listeners attached to the active open menu surface / search input / scroll viewport
  let detachMenuListeners = null
  let detachSearchListeners = null
  let detachScrollListeners = null
  let scrollObservedGroupsEl = null
  const boundHeaders = new WeakMap()

  function updateFavSticky(groupsEl) {
    if (!groupsEl) return
    const favSec = mgDirectChildren(groupsEl, (c) => c.hasAttribute?.(MG_FAV_SECTION_ATTR))[0]
    if (!favSec) return
    const header = mgDirectChildren(favSec, (c) => c.hasAttribute?.(MG_FAV_HEADER_ATTR))[0]
    if (!header) return
    const expanded = favSec.getAttribute(MG_COLLAPSED_ATTR) !== '1'
    const stuck = expanded && Number(groupsEl.scrollTop || 0) > 1
    if (header.hasAttribute?.('data-stuck') !== stuck) {
      if (stuck) header.setAttribute('data-stuck', '')
      else header.removeAttribute('data-stuck')
    }
  }

  function attachGroupsScroll(groupsEl) {
    if (groupsEl === scrollObservedGroupsEl) return
    if (detachScrollListeners) {
      detachScrollListeners()
      detachScrollListeners = null
    }
    scrollObservedGroupsEl = groupsEl || null
    if (!groupsEl || typeof groupsEl.addEventListener !== 'function') return
    const onScroll = () => { updateFavSticky(groupsEl) }
    groupsEl.addEventListener('scroll', onScroll, { passive: true })
    detachScrollListeners = () => {
      groupsEl.removeEventListener('scroll', onScroll)
    }
  }

  function clearKbHighlight(groupsEl) {
    kbIndex = -1
    if (!groupsEl) return
    groupsEl.removeAttribute?.(MG_KB_MODE_ATTR)
    groupsEl.querySelectorAll?.(`[${MG_KB_ACTIVE_ATTR}]`).forEach((el) => el.removeAttribute(MG_KB_ACTIVE_ATTR))
  }

  function getVisibleNavItems(groupsEl) {
    if (!groupsEl || groupsEl.hidden) return []
    const items = []
    const favSec = mgDirectChildren(groupsEl, (c) => c.hasAttribute?.(MG_FAV_SECTION_ATTR))[0]
    if (favSec && !favSec.hidden) {
      const favHeader = favSec.querySelector?.(`[${MG_FAV_HEADER_ATTR}="1"]`)
      if (favHeader) items.push({ kind: 'header', groupId: FAVORITES_GROUP_ID, el: favHeader })
      if (favSec.getAttribute(MG_COLLAPSED_ATTR) !== '1') {
        const rows = mgDirectChildren(favSec, (c) => c.hasAttribute?.(MG_FAV_ROW_ATTR))
        for (const row of rows) items.push({ kind: 'fav-row', el: row })
      }
    }
    const sections = mgDirectChildren(groupsEl, (c) => c.tagName === 'SECTION' && c.hasAttribute?.('data-menu-group'))
    for (const sec of sections) {
      const groupId = sec.getAttribute(MG_PROVIDER_ATTR) || ''
      const heading = mgDirectChildren(sec, (c) => c.hasAttribute?.('data-menu-group-heading'))[0]
      if (heading) items.push({ kind: 'header', groupId, el: heading })
      if (sec.getAttribute(MG_COLLAPSED_ATTR) !== '1') {
        const buttons = mgDirectChildren(sec, (c) => c.tagName === 'BUTTON' && c.getAttribute('role') === 'menuitemradio')
        for (const btn of buttons) items.push({ kind: 'model-row', el: btn })
      }
    }
    return items
  }

  function hasAnyCollapsedGroup(groupsEl) {
    if (!groupsEl) return false
    return Boolean(groupsEl.querySelector?.(`section[${MG_COLLAPSED_ATTR}="1"]`))
  }

  function applyKbHighlight(groupsEl, items, nextIdx) {
    if (!groupsEl || items.length === 0) {
      clearKbHighlight(groupsEl)
      return
    }
    const clamped = ((nextIdx % items.length) + items.length) % items.length
    kbIndex = clamped
    groupsEl.setAttribute(MG_KB_MODE_ATTR, '1')
    groupsEl.querySelectorAll?.(`[${MG_KB_ACTIVE_ATTR}]`).forEach((el) => el.removeAttribute(MG_KB_ACTIVE_ATTR))
    const target = items[clamped].el
    target.setAttribute(MG_KB_ACTIVE_ATTR, '1')
    target.scrollIntoView?.({ block: 'nearest' })
  }

  function toggleGroupById(groupId, currentlyExpanded, isSearching) {
    if (!groupId) return
    const nextExpanded = !currentlyExpanded
    if (isSearching) {
      if (nextExpanded) searchCollapsed.delete(groupId)
      else searchCollapsed.add(groupId)
      syncNow()
      return
    }
    const cfg = modelGroupsStore.getSnapshot()
    if (cfg.rememberState !== false) {
      modelGroupsStore.setGroupExpanded(groupId, nextExpanded)
    } else {
      if (nextExpanded) {
        sessionCollapsed.delete(groupId)
        sessionExpanded.add(groupId)
      } else {
        sessionExpanded.delete(groupId)
        sessionCollapsed.add(groupId)
      }
      syncNow()
    }
  }

  function bindHeaderEvents(heading, getInfo) {
    const prev = boundHeaders.get(heading)
    if (prev) {
      prev.getInfo = getInfo
      return
    }
    const entry = { getInfo }
    const onMouseDown = (event) => {
      // Keep focus on the menu / searchbox so ModelSelect's onBlur does not dismiss the popup.
      event.preventDefault()
    }
    const onClick = (event) => {
      event.preventDefault()
      event.stopPropagation()
      const info = entry.getInfo()
      if (!info) return
      toggleGroupById(info.groupId, info.expanded, info.isSearching)
    }
    heading.addEventListener('mousedown', onMouseDown)
    heading.addEventListener('click', onClick)
    entry.detach = () => {
      heading.removeEventListener('mousedown', onMouseDown)
      heading.removeEventListener('click', onClick)
      boundHeaders.delete(heading)
    }
    boundHeaders.set(heading, entry)
  }

  function ensureStarButton(btn, providerId, modelId, starred, showFavorites) {
    let star = mgDirectChildren(btn, (c) => c.hasAttribute?.(MG_STAR_ATTR))[0] || null
    if (!showFavorites) {
      if (star) star.remove()
      return
    }
    if (!star) {
      star = doc.createElement('span')
      star.setAttribute(MG_STAR_ATTR, '1')
      star.setAttribute('role', 'button')
      star.setAttribute('tabindex', '-1')
      const stopOnly = (e) => {
        e.preventDefault()
        e.stopPropagation()
      }
      star.addEventListener('pointerdown', stopOnly)
      star.addEventListener('mousedown', stopOnly)
      star.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const p = star.getAttribute('data-star-provider') || ''
        const m = star.getAttribute('data-star-model') || ''
        if (p && m) modelGroupsStore.toggleFavorite(p, m)
      })
      btn.appendChild(star)
    }
    star.setAttribute('data-star-provider', providerId)
    star.setAttribute('data-star-model', modelId)
    const nextFlag = starred ? '1' : '0'
    const label = t(starred ? 'modelGroups.starRemove' : 'modelGroups.starAdd')
    if (star.getAttribute('data-starred') !== nextFlag) {
      star.setAttribute('data-starred', nextFlag)
      star.setAttribute('aria-pressed', starred ? 'true' : 'false')
      star.replaceChildren(mgCreateStarGraphic(doc, starred))
    }
    if (star.getAttribute('title') !== label) {
      star.setAttribute('aria-label', label)
      star.setAttribute('title', label)
    }
  }

  function syncProviderHeader(sec, heading, { providerId, providerName, count, isCurrent, expanded, isSearching }) {
    heading.setAttribute(MG_HEADER_BOUND_ATTR, '1')
    heading.setAttribute('role', 'button')
    heading.setAttribute('aria-expanded', expanded ? 'true' : 'false')
    heading.setAttribute(
      'aria-label',
      t(expanded ? 'modelGroups.collapseGroup' : 'modelGroups.expandGroup', { name: providerName }),
    )

    let caret = mgDirectChildren(heading, (c) => c.hasAttribute?.(MG_CARET_ATTR))[0] || null
    if (!caret) {
      caret = doc.createElement('span')
      caret.setAttribute(MG_CARET_ATTR, '1')
      caret.appendChild(mgCreateSvgIcon(doc, '0 0 16 16', 12, MG_CHEVRON_PATH, false))
      heading.insertBefore(caret, heading.firstChild)
    }

    let meta = mgDirectChildren(heading, (c) => c.hasAttribute?.(MG_META_ATTR))[0] || null
    if (!meta) {
      meta = doc.createElement('span')
      meta.setAttribute(MG_META_ATTR, '1')
      heading.appendChild(meta)
    }

    let dot = meta.querySelector?.(`[${MG_DOT_ATTR}="1"]`) || null
    if (isCurrent) {
      if (!dot) {
        dot = doc.createElement('span')
        dot.setAttribute(MG_DOT_ATTR, '1')
        meta.insertBefore(dot, meta.firstChild)
      }
    } else if (dot) {
      dot.remove()
    }

    let countEl = meta.querySelector?.(`[${MG_COUNT_ATTR}="1"]`) || null
    if (!countEl) {
      countEl = doc.createElement('span')
      countEl.setAttribute(MG_COUNT_ATTR, '1')
      meta.appendChild(countEl)
    }
    const countText = String(count)
    if (countEl.textContent !== countText) countEl.textContent = countText

    sec.setAttribute(MG_PROVIDER_ATTR, providerId)
    sec.setAttribute(MG_EXPANDED_ATTR, expanded ? '1' : '0')
    sec.setAttribute(MG_COLLAPSED_ATTR, expanded ? '0' : '1')
    sec.setAttribute(MG_CURRENT_ATTR, isCurrent ? '1' : '0')

    bindHeaderEvents(heading, () => ({ groupId: providerId, expanded, isSearching }))
  }

  function syncFavoritesSection(groupsEl, favEntries, { cfg, isSearching }) {
    let favSec = mgDirectChildren(groupsEl, (c) => c.hasAttribute?.(MG_FAV_SECTION_ATTR))[0] || null
    if (!cfg.showFavorites || favEntries.length === 0) {
      if (favSec) favSec.remove()
      return
    }
    const hasCurrent = favEntries.some((entry) => entry.selected)
    const expanded = resolveGroupExpanded(FAVORITES_GROUP_ID, {
      isCurrent: hasCurrent,
      isSearching,
      settings: cfg,
      sessionExpanded,
      sessionCollapsed,
      searchCollapsed,
    })

    if (!favSec) {
      favSec = doc.createElement('section')
      favSec.setAttribute('role', 'group')
      favSec.setAttribute(MG_FAV_SECTION_ATTR, '1')
      groupsEl.insertBefore(favSec, groupsEl.firstChild)
    } else if (groupsEl.firstChild !== favSec) {
      groupsEl.insertBefore(favSec, groupsEl.firstChild)
    }

    favSec.setAttribute(MG_EXPANDED_ATTR, expanded ? '1' : '0')
    favSec.setAttribute(MG_COLLAPSED_ATTR, expanded ? '0' : '1')
    favSec.setAttribute(MG_CURRENT_ATTR, hasCurrent ? '1' : '0')

    let header = mgDirectChildren(favSec, (c) => c.hasAttribute?.(MG_FAV_HEADER_ATTR))[0] || null
    if (!header) {
      header = doc.createElement('div')
      header.setAttribute(MG_FAV_HEADER_ATTR, '1')
      header.setAttribute('role', 'button')
      const caret = doc.createElement('span')
      caret.setAttribute(MG_CARET_ATTR, '1')
      caret.appendChild(mgCreateSvgIcon(doc, '0 0 16 16', 12, MG_CHEVRON_PATH, false))
      const starBadge = doc.createElement('span')
      starBadge.className = 'dsh-mg-fav-star-badge'
      starBadge.appendChild(mgCreateStarGraphic(doc, true, 14))
      const label = doc.createElement('span')
      label.className = 'dsh-mg-fav-label'
      const meta = doc.createElement('span')
      meta.setAttribute(MG_META_ATTR, '1')
      header.appendChild(caret)
      header.appendChild(starBadge)
      header.appendChild(label)
      header.appendChild(meta)
      favSec.insertBefore(header, favSec.firstChild)
    }

    const favTitle = t('modelGroups.favorites')
    header.setAttribute('aria-expanded', expanded ? 'true' : 'false')
    header.setAttribute(
      'aria-label',
      t(expanded ? 'modelGroups.collapseGroup' : 'modelGroups.expandGroup', { name: favTitle }),
    )
    const labelEl = header.querySelector?.('.dsh-mg-fav-label')
    if (labelEl && labelEl.textContent !== favTitle) labelEl.textContent = favTitle

    const meta = header.querySelector?.(`[${MG_META_ATTR}="1"]`)
    if (meta) {
      let dot = meta.querySelector?.(`[${MG_DOT_ATTR}="1"]`) || null
      if (hasCurrent) {
        if (!dot) {
          dot = doc.createElement('span')
          dot.setAttribute(MG_DOT_ATTR, '1')
          meta.insertBefore(dot, meta.firstChild)
        }
      } else if (dot) {
        dot.remove()
      }
      let countEl = meta.querySelector?.(`[${MG_COUNT_ATTR}="1"]`) || null
      if (!countEl) {
        countEl = doc.createElement('span')
        countEl.setAttribute(MG_COUNT_ATTR, '1')
        meta.appendChild(countEl)
      }
      const countText = String(favEntries.length)
      if (countEl.textContent !== countText) countEl.textContent = countText
    }
    bindHeaderEvents(header, () => ({ groupId: FAVORITES_GROUP_ID, expanded, isSearching }))
    // Rebuild favorite rows only when the signature changes to avoid flicker.
    const unstarLabel = t('modelGroups.starRemove')
    const signature = `${unstarLabel}\n` + favEntries.map((e) => `${e.key}|${e.selected ? 1 : 0}|${e.disabled ? 1 : 0}|${e.providerName}|${e.displayText}`).join('\n')
    if (favSec.getAttribute('data-dsh-mg-fav-sig') === signature) {
      // Keep native button references fresh even when signature matches.
      const existingRows = mgDirectChildren(favSec, (c) => c.hasAttribute?.(MG_FAV_ROW_ATTR))
      for (let i = 0; i < existingRows.length && i < favEntries.length; i += 1) {
        existingRows[i]._dshMgNativeBtn = favEntries[i].nativeBtn
      }
      return
    }
    favSec.setAttribute('data-dsh-mg-fav-sig', signature)

    const oldRows = mgDirectChildren(favSec, (c) => c.hasAttribute?.(MG_FAV_ROW_ATTR))
    for (const r of oldRows) r.remove()

    for (const entry of favEntries) {
      const row = doc.createElement('div')
      row.setAttribute(MG_FAV_ROW_ATTR, '1')
      row.setAttribute('role', 'menuitemradio')
      row.setAttribute('aria-checked', entry.selected ? 'true' : 'false')
      row.setAttribute('data-fav-key', entry.key)
      row.setAttribute('title', `${entry.displayText} · ${entry.providerName}`)
      row._dshMgNativeBtn = entry.nativeBtn

      row.addEventListener('mousedown', (e) => { e.preventDefault() })
      row.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (row._dshMgNativeBtn && !row._dshMgNativeBtn.disabled) {
          row._dshMgNativeBtn.click()
        }
      })

      const copy = doc.createElement('span')
      copy.className = 'dsh-mg-fav-copy'
      const nameEl = doc.createElement('span')
      nameEl.className = 'dsh-mg-fav-name'
      const cloned = mgCloneLabelSafely(doc, entry.labelHost)
      if (cloned) nameEl.appendChild(cloned)
      else nameEl.textContent = entry.displayText
      const provEl = doc.createElement('span')
      provEl.className = 'dsh-mg-fav-provider'
      provEl.textContent = entry.providerName
      copy.appendChild(nameEl)
      copy.appendChild(provEl)
      row.appendChild(copy)

      const unstar = doc.createElement('span')
      unstar.setAttribute(MG_STAR_ATTR, '1')
      unstar.setAttribute('data-starred', '1')
      unstar.setAttribute('role', 'button')
      unstar.setAttribute('tabindex', '-1')
      unstar.setAttribute('aria-label', unstarLabel)
      unstar.setAttribute('title', unstarLabel)
      unstar.setAttribute('aria-pressed', 'true')
      unstar.appendChild(mgCreateStarGraphic(doc, true))
      const stopOnly = (e) => { e.preventDefault(); e.stopPropagation() }
      unstar.addEventListener('pointerdown', stopOnly)
      unstar.addEventListener('mousedown', stopOnly)
      unstar.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        modelGroupsStore.toggleFavorite(entry.providerId, entry.modelId)
      })
      row.appendChild(unstar)

      const check = doc.createElement('span')
      check.className = 'dsh-mg-fav-check'
      if (entry.selected) {
        check.appendChild(mgCreateSvgIcon(doc, '0 0 16 16', 14, MG_CHECK_PATH, false))
      }
      row.appendChild(check)

      favSec.appendChild(row)
    }
  }

  function attachSearchInput(menuEl) {
    const input = menuEl?.querySelector?.('input[role="searchbox"]') || null
    if (input === activeSearchInput) return
    if (detachSearchListeners) {
      detachSearchListeners()
      detachSearchListeners = null
    }
    activeSearchInput = input
    if (!input) return
    const onInput = () => {
      const next = typeof input.value === 'string' ? input.value.trim() : ''
      if (next !== lastSearchQuery) {
        if (!next) searchCollapsed.clear()
        clearKbHighlight(activeGroupsEl)
        lastSearchQuery = next
        scheduleSync()
      }
    }
    input.addEventListener('input', onInput)
    detachSearchListeners = () => {
      input.removeEventListener('input', onInput)
    }
  }

  function attachMenuInteractions(menuEl) {
    if (detachMenuListeners) {
      detachMenuListeners()
      detachMenuListeners = null
    }
    if (!menuEl) return

    const onKeyDown = (event) => {
      if (disposed || modelGroupsStore.getSnapshot().enabled !== true) return
      if (event.isComposing) return
      const groupsEl = activeGroupsEl
      if (!groupsEl || groupsEl.hidden || !groupsEl.isConnected) return

      const isSearching = mgReadSearchQuery(menuEl) !== ''
      if (isSearching) {
        clearKbHighlight(groupsEl)
        return
      }

      const key = event.key
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        const hasFav = Boolean(mgDirectChildren(groupsEl, (c) => c.hasAttribute?.(MG_FAV_SECTION_ATTR))[0])
        if (!hasAnyCollapsedGroup(groupsEl) && !hasFav) return
        const items = getVisibleNavItems(groupsEl)
        if (items.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        const step = key === 'ArrowDown' ? 1 : -1
        let baseIdx = kbIndex
        if (baseIdx < 0) {
          const checkedIdx = items.findIndex((it) => it.el.getAttribute?.('aria-checked') === 'true')
          baseIdx = checkedIdx >= 0 ? checkedIdx : (step > 0 ? -1 : 0)
        }
        applyKbHighlight(groupsEl, items, baseIdx + step)
        return
      }

      if (key === 'Enter') {
        if (kbIndex >= 0) {
          const items = getVisibleNavItems(groupsEl)
          const current = items[kbIndex]
          if (!current) return
          event.preventDefault()
          event.stopPropagation()
          current.el.click()
          return
        }
        // Prevent native Enter from selecting an invisible model inside a collapsed group.
        const hiddenHighlighted = groupsEl.querySelector?.(`section[${MG_COLLAPSED_ATTR}="1"] > button[role="menuitemradio"][data-highlighted]`)
        if (hiddenHighlighted) {
          const sec = hiddenHighlighted.parentElement
          const groupId = sec?.getAttribute?.(MG_PROVIDER_ATTR)
          if (groupId) {
            event.preventDefault()
            event.stopPropagation()
            toggleGroupById(groupId, false, false)
          }
        }
        return
      }

      if ((key === 'ArrowRight' || key === 'ArrowLeft') && kbIndex >= 0) {
        const items = getVisibleNavItems(groupsEl)
        const current = items[kbIndex]
        if (!current || current.kind !== 'header') return
        const expanded = current.el.getAttribute('aria-expanded') === 'true'
        if ((key === 'ArrowRight' && !expanded) || (key === 'ArrowLeft' && expanded)) {
          event.preventDefault()
          event.stopPropagation()
          toggleGroupById(current.groupId, expanded, false)
        }
      }
    }

    const onMouseMove = () => {
      if (kbIndex >= 0 && activeGroupsEl) {
        clearKbHighlight(activeGroupsEl)
      }
    }

    menuEl.addEventListener('keydown', onKeyDown, true)
    menuEl.addEventListener('mousemove', onMouseMove, true)
    detachMenuListeners = () => {
      menuEl.removeEventListener('keydown', onKeyDown, true)
      menuEl.removeEventListener('mousemove', onMouseMove, true)
    }
  }

  function detachObservedMenu() {
    if (menuObserver) {
      menuObserver.disconnect()
      menuObserver = null
    }
    if (detachMenuListeners) {
      detachMenuListeners()
      detachMenuListeners = null
    }
    if (detachSearchListeners) {
      detachSearchListeners()
      detachSearchListeners = null
    }
    if (detachScrollListeners) {
      detachScrollListeners()
      detachScrollListeners = null
    }
    scrollObservedGroupsEl = null
    activeSearchInput = null
    observedMenuEl = null
    activeGroupsEl = null
    lastSearchQuery = ''
    kbIndex = -1
    sessionExpanded.clear()
    sessionCollapsed.clear()
    searchCollapsed.clear()
  }

  function observeMenuSurface(menuEl) {
    if (!menuEl || observedMenuEl === menuEl) return
    detachObservedMenu()
    observedMenuEl = menuEl
    attachMenuInteractions(menuEl)
    attachSearchInput(menuEl)
    if (typeof MutationObserver === 'function') {
      const portal = menuEl.parentElement?.hasAttribute?.('data-document-portal') ? menuEl.parentElement : null
      menuObserver = new MutationObserver(records => {
        if (disposed || syncing) return
        if (!menuEl.isConnected) return scanBodyForMenus()
        if (portal && records.length && records.every(record => record.target === portal)) return
        // A shared portal can also contain unrelated popovers and streaming text.
        if (menuEl.hasAttribute('data-document-portal') && records.length && !activeGroupsEl) {
          const selector = '[data-model-menu], [data-menu-group], [data-model-id], [role="menu"]'
          const relevant = records.some(record => record.type === 'attributes'
            ? record.target.matches(selector)
            : Array.from(record.addedNodes).some(node => node.nodeType === 1 &&
              (node.matches(selector) || node.querySelector(selector))))
          if (!relevant) return
        }
        scheduleSync()
      })
      // Escape can remove the surface while leaving the shared portal mounted.
      if (portal) menuObserver.observe(portal, { childList: true })
      menuObserver.observe(menuEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-checked', 'hidden', 'disabled'],
      })
    }
  }

  function syncNow(knownGroups) {
    syncScheduled = false
    if (disposed) return
    const cfg = modelGroupsStore.getSnapshot()
    if (cfg.enabled !== true) return

    if (observedMenuEl && !observedMenuEl.isConnected) {
      detachObservedMenu()
    }

    const scope = observedMenuEl?.hasAttribute('data-model-menu') ? observedMenuEl : doc
    const groupsEl = knownGroups || mgFindModelGroupsContainer(scope)
    if (!groupsEl) {
      if (activeGroupsEl) {
        attachGroupsScroll(null)
        attachSearchInput(null)
        activeGroupsEl = null
        kbIndex = -1
        sessionExpanded.clear()
        sessionCollapsed.clear()
        searchCollapsed.clear()
        lastSearchQuery = ''
      }
      return
    }

    const menuEl = mgFindMenuSurfaceFor(groupsEl)
    if (menuEl) observeMenuSurface(menuEl)
    const isFreshOpen = activeGroupsEl !== groupsEl
    if (isFreshOpen) {
      sessionExpanded.clear()
      sessionCollapsed.clear()
      searchCollapsed.clear()
      kbIndex = -1
      lastSearchQuery = ''
      activeGroupsEl = groupsEl
    }
    if (menuEl) attachSearchInput(menuEl)
    attachGroupsScroll(groupsEl)

    const query = mgReadSearchQuery(menuEl)
    const isSearching = query !== ''
    if (query !== lastSearchQuery) {
      if (!isSearching) searchCollapsed.clear()
      clearKbHighlight(groupsEl)
      lastSearchQuery = query
    }

    mgEnsureStyles(doc)

    syncing = true
    try {
      groupsEl.setAttribute(MG_ENHANCED_ATTR, '1')
      const favOrder = new Map(cfg.favorites.map((k, idx) => [k, idx]))
      const favEntries = []

      const sections = mgDirectChildren(groupsEl, (c) => c.tagName === 'SECTION' && c.hasAttribute?.('data-menu-group'))
      for (const sec of sections) {
        const heading = mgDirectChildren(sec, (c) => c.hasAttribute?.('data-menu-group-heading'))[0]
        const buttons = mgDirectChildren(sec, (c) => c.tagName === 'BUTTON' && c.getAttribute('role') === 'menuitemradio')
        if (!heading || buttons.length === 0) continue

        let providerId = ''
        let isCurrent = false
        const providerName = mgHeadingText(heading)

        for (const btn of buttons) {
          const labelHost = btn.querySelector?.('[data-provider-id][data-model-id]')
          if (!labelHost) continue
          const pId = labelHost.getAttribute('data-provider-id') || ''
          const mId = labelHost.getAttribute('data-model-id') || ''
          if (!providerId && pId) providerId = pId
          const selected = btn.getAttribute('aria-checked') === 'true'
          if (selected) isCurrent = true
          const favKey = makeModelFavoriteKey(pId, mId)
          const starred = favKey !== '' && favOrder.has(favKey)
          ensureStarButton(btn, pId, mId, starred, cfg.showFavorites)
          if (starred) {
            favEntries.push({
              key: favKey,
              order: favOrder.get(favKey),
              providerId: pId,
              modelId: mId,
              providerName,
              displayText: String(labelHost.textContent || btn.getAttribute('title') || mId).trim(),
              labelHost,
              selected,
              disabled: Boolean(btn.disabled),
              nativeBtn: btn,
            })
          }
        }

        if (!providerId) providerId = providerName
        const expanded = resolveGroupExpanded(providerId, {
          isCurrent,
          isSearching,
          settings: cfg,
          sessionExpanded,
          sessionCollapsed,
          searchCollapsed,
        })
        syncProviderHeader(sec, heading, {
          providerId,
          providerName,
          count: buttons.length,
          isCurrent,
          expanded,
          isSearching,
        })
      }

      favEntries.sort((a, b) => a.order - b.order)
      syncFavoritesSection(groupsEl, favEntries, { cfg, isSearching })

      if (isFreshOpen) {
        const activeBtn = groupsEl.querySelector?.('section[data-menu-group] > button[role="menuitemradio"][aria-checked="true"]')
        if (activeBtn && activeBtn.parentElement?.getAttribute(MG_COLLAPSED_ATTR) !== '1') {
          activeBtn.scrollIntoView?.({ block: 'nearest' })
        }
      }
      // Read scrollTop once the rows and initial scrolling have settled.
      updateFavSticky(groupsEl)
    } finally {
      // Drain mutation records created by our own DOM updates so we never self-trigger.
      menuObserver?.takeRecords?.()
      syncing = false
    }
  }

  function scheduleSync() {
    if (disposed || syncScheduled || modelGroupsStore.getSnapshot().enabled !== true) return
    syncScheduled = true
    const flush = () => { if (syncScheduled) syncNow() }
    if (typeof queueMicrotask === 'function') queueMicrotask(flush)
    else Promise.resolve().then(flush)
  }

  function clearScanTimer() {
    if (scanTimer !== null) {
      clearTimeout(scanTimer)
      scanTimer = null
    }
  }

  function scheduleScan() {
    if (disposed || modelGroupsStore.getSnapshot().enabled !== true) return
    scheduleSync()
    if (scanTimer !== null) clearTimeout(scanTimer)
    scanTimer = setTimeout(() => {
      scanTimer = null
      if (!disposed && modelGroupsStore.getSnapshot().enabled === true) {
        scanBodyForMenus()
      }
    }, 40)
  }

  function onDocInteraction(event) {
    if (isTweakerooPanelEvent(event)) return
    if (menuObserver && observedMenuEl?.isConnected && observedMenuEl.contains?.(event.target)) return
    if (event.type === 'keydown' && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    if (event.type === 'keydown' && event.target?.closest?.('input, textarea, [contenteditable="true"]') &&
        !event.ctrlKey && !event.metaKey && !event.altKey) return
    scheduleScan()
  }

  function findCandidateMenuSurface() {
    // 1. DSH 0.3+ marks ModelSelect's MenuSurface with `data-model-menu` inside `<div data-document-portal>`.
    const explicit = doc.querySelector?.('[data-model-menu]')
    if (explicit) return explicit

    // 2. Look across body direct children AND inside `[data-document-portal]` wrappers (DSH 0.3+).
    const body = doc.body
    if (!body?.children) return null
    let fallbackCandidate = null
    for (let i = body.children.length - 1; i >= 0; i -= 1) {
      const child = body.children[i]
      if (!child) continue
      const candidates = child.hasAttribute?.('data-document-portal')
        ? mgDirectChildren(child, (n) => n.nodeType === 1)
        : [child]
      for (let j = candidates.length - 1; j >= 0; j -= 1) {
        const node = candidates[j]
        const id = node.getAttribute?.('id') || ''
        if (id.endsWith('-menu')) return node
        const role = node.getAttribute?.('role')
        if (!fallbackCandidate && (role === 'menu' || role === 'group') && node.querySelector?.('button[role="menuitem"], [data-menu-group]')) {
          fallbackCandidate = node
        }
      }
      // If an empty `<div data-document-portal>` just mounted before React populated its children,
      // observe the portal layer itself briefly until `[data-model-menu]` renders inside it.
      if (!fallbackCandidate && child.hasAttribute?.('data-document-portal')) {
        fallbackCandidate = child
      }
    }
    return fallbackCandidate
  }

  function scanBodyForMenus() {
    if (disposed || modelGroupsStore.getSnapshot().enabled !== true) return
    if (observedMenuEl && !observedMenuEl.isConnected) {
      detachObservedMenu()
    }
    const groupsEl = mgFindModelGroupsContainer(doc)
    if (groupsEl) {
      syncNow(groupsEl)
      return
    }
    const hasStrongObserved = Boolean(
      observedMenuEl?.isConnected
      && (observedMenuEl.hasAttribute?.('data-model-menu') || observedMenuEl.getAttribute?.('id')?.endsWith('-menu')),
    )
    const candidate = findCandidateMenuSurface()
    if (!candidate) return
    const isStrong = Boolean(candidate.hasAttribute?.('data-model-menu') || candidate.getAttribute?.('id')?.endsWith('-menu'))
    if (isStrong) {
      if (candidate !== observedMenuEl) observeMenuSurface(candidate)
    } else if (!hasStrongObserved && candidate !== observedMenuEl) {
      observeMenuSurface(candidate)
    }
  }

  function teardownActive() {
    clearScanTimer()
    if (docListenersBound && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('click', onDocInteraction, true)
      doc.removeEventListener('keydown', onDocInteraction, true)
      docListenersBound = false
    }
    if (bodyObserver) {
      bodyObserver.disconnect()
      bodyObserver = null
    }
    const prevGroups = activeGroupsEl || mgFindModelGroupsContainer(doc)
    detachObservedMenu()
    if (prevGroups) mgCleanupEnhancedContainer(prevGroups, boundHeaders)
    // Detach any header listeners still alive on enhanced nodes.
    doc.querySelectorAll?.(`[${MG_ENHANCED_ATTR}="1"]`).forEach((el) => mgCleanupEnhancedContainer(el, boundHeaders))
    mgRemoveStyles(doc)
  }

  function syncActivation() {
    if (disposed) return
    const enabled = modelGroupsStore.getSnapshot().enabled === true
    if (!enabled) {
      teardownActive()
      return
    }
    mgEnsureStyles(doc)
    if (!docListenersBound && typeof doc.addEventListener === 'function') {
      doc.addEventListener('click', onDocInteraction, true)
      doc.addEventListener('keydown', onDocInteraction, true)
      docListenersBound = true
    }
    if (!bodyObserver && typeof MutationObserver === 'function' && doc.body) {
      bodyObserver = new MutationObserver(scanBodyForMenus)
      bodyObserver.observe(doc.body, { childList: true })
    }
    scanBodyForMenus()
  }

  const unsubStore = modelGroupsStore.subscribe(() => {
    if (disposed) return
    if (modelGroupsStore.getSnapshot().enabled === true) {
      syncActivation()
    } else {
      teardownActive()
    }
  })

  // Also re-translate injected UI when locale switches (resolve via serviceOf so strict Cordis proxy never throws).
  const localeSvc = serviceOf(ctx, 'locale')
  const unsubLocale = typeof localeSvc?.subscribe === 'function'
    ? localeSvc.subscribe(() => {
      if (!disposed && modelGroupsStore.getSnapshot().enabled === true) scheduleSync()
    })
    : null

  syncActivation()

  return () => {
    if (disposed) return
    disposed = true
    unsubStore()
    if (typeof unsubLocale === 'function') {
      try { unsubLocale() } catch { /* ignore */ }
    }
    teardownActive()
  }
}
