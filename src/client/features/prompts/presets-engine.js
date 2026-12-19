// Clean-room Prompt Presets engine & circular composer toolbar button for dsh-tweakeroo (MIT).
// Built-in 24 templates adapted from FeatherHunter/dsh-prompt (MIT).
// - Default OFF (`enabled: false`): zero slot registrations, zero style tags, zero listeners.
// - Registers a circular icon button in `conversation.input.left` sized identically
//   to DSH's `+` attach button and placed right beside `+`, opening an animated frosted-glass
//   popover picker for built-in and custom prompt presets with FLIP reorder animations.

import { serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'

export const TWEAKEROO_PROMPT_PRESETS_KEY = 'dsh-tweakeroo:prompt-presets'

const PRESET_STYLE_ID = 'dsh-tweakeroo-prompt-presets-style'
const PRESET_GLOBAL_CLEANUP_KEY = '__dshTweakerooPromptPresetsCleanup'

import { PROMPT_PRESET_CATEGORIES, BUILTIN_PROMPT_PRESETS } from './builtin-presets.js'

function normalizeCustomPreset(raw, idx) {
  if (!raw || typeof raw !== 'object') return null
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : ''
  const body = typeof raw.body === 'string' ? raw.body.trim().slice(0, 12000) : ''
  if (!name || !body) return null
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 80)
    : `custom:${Date.now()}-${idx}`
  const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'custom'
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
    ? raw.createdAt
    : Date.now()
  return { id, name, category, body, builtin: false, createdAt }
}

function normalizePromptPresetsSettings(parsed) {
  const defaults = {
    enabled: false,
    showBuiltins: true,
    insertMode: 'append',
    customPresets: [],
    pinnedIds: [],
  }
  if (!parsed || typeof parsed !== 'object') return defaults
  const customPresets = Array.isArray(parsed.customPresets)
    ? parsed.customPresets.map(normalizeCustomPreset).filter(Boolean).slice(0, 200)
    : []
  const pinnedIds = Array.isArray(parsed.pinnedIds)
    ? [...new Set(parsed.pinnedIds.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))].slice(0, 200)
    : []
  return {
    enabled: parsed.enabled === true,
    showBuiltins: parsed.showBuiltins !== false,
    insertMode: VALID_INSERT_MODES.has(parsed.insertMode) ? parsed.insertMode : 'append',
    customPresets,
    pinnedIds,
  }
}

/**
 * Parse serialized prompt-presets preferences, falling back to defaults.
 */
export function parsePromptPresetsSettings(raw) {
  if (!raw || typeof raw !== 'string') return normalizePromptPresetsSettings(null)
  try {
    return normalizePromptPresetsSettings(JSON.parse(raw))
  } catch {
    return normalizePromptPresetsSettings(null)
  }
}

export function createPromptPresetsStore(storage, win) {
  const read = () => {
    try {
      return parsePromptPresetsSettings(storage?.getItem?.(TWEAKEROO_PROMPT_PRESETS_KEY) ?? null)
    } catch {
      return parsePromptPresetsSettings(null)
    }
  }

  let current = read()
  const listeners = new Set()

  const emit = () => {
    for (const fn of [...listeners]) {
      try { fn(current) } catch { /* isolate */ }
    }
  }

  const persist = (next) => {
    current = next
    try {
      storage?.setItem?.(TWEAKEROO_PROMPT_PRESETS_KEY, JSON.stringify(current))
    } catch { /* ignore */ }
    emit()
    return current
  }

  const update = (patch) => {
    const merged = normalizePromptPresetsSettings({ ...current, ...(patch || {}) })
    if (JSON.stringify(merged) === JSON.stringify(current)) return current
    return persist(merged)
  }

  const addPreset = ({ name, category, body }) => {
    const clean = normalizeCustomPreset({
      id: `custom:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      category: category || 'custom',
      body,
      createdAt: Date.now(),
    }, 0)
    if (!clean) return null
    update({ customPresets: [clean, ...current.customPresets] })
    return clean
  }

  const updatePreset = (id, patch) => {
    if (!id) return false
    let changed = false
    const nextList = current.customPresets.map((item, idx) => {
      if (item.id !== id) return item
      const next = normalizeCustomPreset({ ...item, ...(patch || {}), id: item.id, createdAt: item.createdAt }, idx)
      if (!next) return item
      changed = true
      return next
    })
    if (changed) update({ customPresets: nextList })
    return changed
  }

  const deletePreset = (id) => {
    if (!id) return false
    const nextList = current.customPresets.filter((item) => item.id !== id)
    if (nextList.length === current.customPresets.length) return false
    const nextPins = current.pinnedIds.filter((pid) => pid !== id)
    update({ customPresets: nextList, pinnedIds: nextPins })
    return true
  }

  const togglePin = (id) => {
    if (!id) return false
    const has = current.pinnedIds.includes(id)
    const nextPins = has
      ? current.pinnedIds.filter((pid) => pid !== id)
      : [id, ...current.pinnedIds]
    update({ pinnedIds: nextPins })
    return !has
  }

  const onStorage = (event) => {
    if (!event || event.key === TWEAKEROO_PROMPT_PRESETS_KEY || event.key === null) {
      const next = read()
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        current = next
        emit()
      }
    }
  }

  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => current,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    update,
    addPreset,
    updatePreset,
    deletePreset,
    togglePin,
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

export function resolvePresetDisplayName(preset, isEn) {
  if (!preset) return ''
  if (preset.builtin) {
    return isEn ? (preset.nameEn || preset.nameZh || '') : (preset.nameZh || preset.nameEn || '')
  }
  return preset.name || ''
}

export function buildMergedPresetList(cfg, isEn = false) {
  const custom = Array.isArray(cfg?.customPresets) ? cfg.customPresets : []
  const builtins = cfg?.showBuiltins !== false ? BUILTIN_PROMPT_PRESETS : []
  const pinSet = new Set(Array.isArray(cfg?.pinnedIds) ? cfg.pinnedIds : [])
  const combined = [...custom, ...builtins].map((item) => ({
    ...item,
    displayName: resolvePresetDisplayName(item, isEn),
    pinned: pinSet.has(item.id),
  }))
  combined.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.builtin !== b.builtin) return a.builtin ? 1 : -1
    return 0
  })
  return combined
}

export function filterPromptPresets(items, { query = '', tab = 'all' } = {}) {
  const q = String(query || '').trim().toLowerCase()
  return items.filter((item) => {
    if (tab === 'pinned' && !item.pinned) return false
    if (tab === 'mine' && item.builtin) return false
    if (tab !== 'all' && tab !== 'pinned' && tab !== 'mine' && item.category !== tab) return false
    if (!q) return true
    const hay = `${item.displayName || ''} ${item.nameZh || ''} ${item.nameEn || ''} ${item.body || ''}`.toLowerCase()
    return hay.includes(q)
  })
}

function ensurePresetStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(PRESET_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = PRESET_STYLE_ID
  style.textContent = [
    // Keep DSH's `+` button first (-3), optional paperclip at (-2), and Prompt Presets at (-1),
    // before the permission/plan mode chips inside InputBar's `.tools` flex row.
    'div:has(> input[type="file"]):has(.dsh-tk-preset-btn) > button:first-of-type { order: -3; }',
    '.dsh-tk-preset-btn {',
    '  order: -1;',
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
    '  transition: background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, color 140ms ease;',
    '}',
    '@media (hover: hover) {',
    '  .dsh-tk-preset-btn:hover:not(:disabled) {',
    '    background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.2));',
    '  }',
    '}',
    '.dsh-tk-preset-btn:active:not(:disabled) { transform: scale(0.93); }',
    '.dsh-tk-preset-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }',
    '.dsh-tk-preset-btn[data-open="true"] {',
    '  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.22));',
    '  color: var(--dsw-alias-state-business-primary, #2563eb);',
    '  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 22%, transparent);',
    '}',
    '.dsh-tk-preset-pop-list { scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)) transparent; }',
    '.dsh-tk-preset-pop-list::-webkit-scrollbar { width: 6px; }',
    '.dsh-tk-preset-pop-list::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)); border-radius: 999px; }',
    '.dsh-tk-preset-row { position: relative; transition: background-color 140ms ease; will-change: transform; }',
    '.dsh-tk-preset-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1)) !important; }',
    '.dsh-tk-preset-row[data-flash="1"] { background-color: color-mix(in srgb, var(--dsw-static-amber-500, #f59e0b) 14%, transparent) !important; }',
    '.dsh-tk-preset-star {',
    '  transition: background-color 130ms ease, color 160ms ease, transform 160ms cubic-bezier(0.22, 1.35, 0.36, 1);',
    '}',
    '.dsh-tk-preset-star:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14)) !important; transform: scale(1.08); }',
    '.dsh-tk-preset-star:active { transform: scale(0.88); }',
    '@keyframes dsh-tk-star-pop {',
    '  0% { transform: scale(0.75) rotate(-14deg); }',
    '  55% { transform: scale(1.25) rotate(8deg); }',
    '  100% { transform: scale(1) rotate(0deg); }',
    '}',
    '.dsh-tk-preset-star[data-pinned="1"] svg { animation: dsh-tk-star-pop 280ms cubic-bezier(0.22, 1.35, 0.36, 1); }',
    '.dsh-tk-preset-chip { transition: background-color 130ms ease, color 130ms ease, transform 110ms ease; }',
    '.dsh-tk-preset-chip:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)); }',
    '.dsh-tk-preset-chip:active { transform: scale(0.96); }',
  ].join('\n')
  document.head.appendChild(style)
}

function removePresetStyles() {
  if (typeof document === 'undefined') return
  const el = document.getElementById(PRESET_STYLE_ID)
  if (el && el.parentNode) el.parentNode.removeChild(el)
}

export function PresetGlyph(R) {
  const h = R.createElement
  // Clean 15x15 bookmark-lines / prompt template icon matching DSH `+` optical weight.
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
      d: 'M3.5 2.75C3.5 2.06 4.06 1.5 4.75 1.5H11.25C11.94 1.5 12.5 2.06 12.5 2.75V14.1L8 11.45L3.5 14.1V2.75Z',
      stroke: 'currentColor',
      strokeWidth: 1.55,
      strokeLinejoin: 'round',
    }),
    h('path', {
      d: 'M6 5.25H10M6 7.75H8.8',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
    }),
  )
}

export function StarGlyph(R, filled) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 18,
      height: 18,
      viewBox: '0 0 20 20',
      fill: filled ? 'currentColor' : 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M10 2.5L12.32 7.2L17.5 7.96L13.75 11.61L14.64 16.77L10 14.33L5.36 16.77L6.25 11.61L2.5 7.96L7.68 7.2L10 2.5Z',
      stroke: 'currentColor',
      strokeWidth: 1.55,
      strokeLinejoin: 'round',
      strokeLinecap: 'round',
    }),
  )
}

function applyPresetToComposer(inputActions, currentDraft, body, insertMode, savedSpan) {
  if (!inputActions || !body) return false
  const draft = typeof currentDraft === 'string' ? currentDraft : ''
  const isEmpty = draft.trim().length === 0
  if (insertMode === 'replace' || isEmpty) {
    if (typeof inputActions.setDraft === 'function') {
      inputActions.setDraft(body)
      return true
    }
  }
  if (savedSpan && typeof inputActions.insertText === 'function') {
    const prefix = draft.endsWith('\n') || draft.endsWith(' ') ? '' : '\n\n'
    try {
      if (inputActions.insertText(`${prefix}${body}`, savedSpan)) {
        return true
      }
    } catch { /* fall through to setDraft */ }
  }
  if (typeof inputActions.setDraft === 'function') {
    const sep = draft.endsWith('\n') ? '\n' : '\n\n'
    inputActions.setDraft(`${draft}${sep}${body}`)
    return true
  }
  return false
}

export function installPromptPresetsEngine(ctx, presetsStore) {
  if (!ctx || !presetsStore) return () => {}

  if (typeof window !== 'undefined' && typeof window[PRESET_GLOBAL_CLEANUP_KEY] === 'function') {
    try { window[PRESET_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
    window[PRESET_GLOBAL_CLEANUP_KEY] = null
  }

  const slots = serviceOf(ctx, 'slots')
  const createPortal = typeof ReactDOM !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
    ? ReactDOM.createPortal
    : null

  let disposed = false
  let disposeSlotReg = null

  function createToolbarPresetButton() {
    const R = React
    const h = R.createElement

    return function PromptPresetToolbarButton(props) {
      useLocaleRevision(R)
      const cfg = typeof R.useSyncExternalStore === 'function'
        ? R.useSyncExternalStore(presetsStore.subscribe, presetsStore.getSnapshot)
        : presetsStore.getSnapshot()

      const liveDraft = typeof props?.useInput === 'function'
        ? (props.useInput((s) => s?.draft ?? '') || '')
        : ''

      const triggerRef = R.useRef ? R.useRef(null) : { current: null }
      const popRef = R.useRef ? R.useRef(null) : { current: null }
      const listRef = R.useRef ? R.useRef(null) : { current: null }
      const rowElsRef = R.useRef ? R.useRef(new Map()) : { current: new Map() }
      const flipRectsRef = R.useRef ? R.useRef(null) : { current: null }
      const toggledIdRef = R.useRef ? R.useRef(null) : { current: null }
      const flashTimerRef = R.useRef ? R.useRef(null) : { current: null }
      const searchRef = R.useRef ? R.useRef(null) : { current: null }
      const savedSpanRef = R.useRef ? R.useRef(null) : { current: null }
      const closeTimerRef = R.useRef ? R.useRef(null) : { current: null }
      const rafRef = R.useRef ? R.useRef({ a: null, b: null }) : { current: { a: null, b: null } }

      const [open, setOpen] = R.useState(false)
      const [mounted, setMounted] = R.useState(false)
      const [visible, setVisible] = R.useState(false)
      const [query, setQuery] = R.useState('')
      const [activeTab, setActiveTab] = R.useState('all')
      const [editorMode, setEditorMode] = R.useState(null) // null | { id?: string, name, category, body }
      const [pos, setPos] = R.useState({ left: 16, bottom: 72, maxHeight: 420 })
      const [flashId, setFlashId] = R.useState(null)

      const isEn = t('tab.general') === 'General'

      // Sync exact pixel dimensions with DSH's sibling `+` button so both circles match across all versions/DPIs.
      const useEffectOrLayout = typeof R.useLayoutEffect === 'function' ? R.useLayoutEffect : R.useEffect
      if (typeof useEffectOrLayout === 'function') {
        useEffectOrLayout(() => {
          const btn = triggerRef.current
          if (!btn || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return
          const parent = btn.parentElement
          if (!parent) return
          const findPlusButton = () => {
            const buttons = parent.querySelectorAll('button')
            for (const cand of buttons) {
              if (
                cand !== btn
                && !cand.classList.contains('dsh-tk-preset-btn')
                && !cand.classList.contains('dsh-tk-attach-btn')
              ) {
                return cand
              }
            }
            return null
          }
          const syncSize = () => {
            const plusBtn = findPlusButton()
            if (!plusBtn) return
            const cs = window.getComputedStyle(plusBtn)
            const w = parseFloat(cs.width)
            const hPx = parseFloat(cs.height)
            if (Number.isFinite(w) && w >= 20 && w <= 64) btn.style.width = `${w}px`
            if (Number.isFinite(hPx) && hPx >= 20 && hPx <= 64) btn.style.height = `${hPx}px`
            if (cs.borderRadius) btn.style.borderRadius = cs.borderRadius
          }
          syncSize()
          const plusBtn = findPlusButton()
          let ro = null
          if (plusBtn && typeof ResizeObserver === 'function') {
            ro = new ResizeObserver(syncSize)
            ro.observe(plusBtn)
          }
          return () => { if (ro) ro.disconnect() }
        }, [cfg.enabled])
      }

      const computePosition = () => {
        if (typeof window === 'undefined') return
        const btn = triggerRef.current
        if (!btn || typeof btn.getBoundingClientRect !== 'function') return
        const rect = btn.getBoundingClientRect()
        const vw = window.innerWidth || 1024
        const vh = window.innerHeight || 768
        const popW = Math.min(388, vw - 24)
        const left = Math.max(12, Math.min(rect.left, vw - popW - 12))
        const bottom = Math.max(12, vh - rect.top + 8)
        const maxHeight = Math.max(240, Math.min(460, rect.top - 24))
        setPos({ left: Math.round(left), bottom: Math.round(bottom), width: Math.round(popW), maxHeight: Math.round(maxHeight) })
      }

      R.useEffect(() => {
        if (closeTimerRef.current) {
          clearTimeout(closeTimerRef.current)
          closeTimerRef.current = null
        }
        if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
        if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)

        if (open) {
          computePosition()
          setMounted(true)
          if (typeof requestAnimationFrame === 'function') {
            rafRef.current.a = requestAnimationFrame(() => {
              rafRef.current.b = requestAnimationFrame(() => {
                setVisible(true)
                try { searchRef.current?.focus?.() } catch { /* ignore */ }
              })
            })
          } else {
            setVisible(true)
          }
        } else if (mounted) {
          setVisible(false)
          closeTimerRef.current = setTimeout(() => {
            setMounted(false)
            setEditorMode(null)
            closeTimerRef.current = null
          }, 155)
        }

        return () => {
          if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
          if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
          if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)
        }
      }, [open])

      R.useEffect(() => {
        if (!open || typeof document === 'undefined') return
        const onPointerDown = (event) => {
          const target = event.target
          if (triggerRef.current && triggerRef.current.contains(target)) return
          if (popRef.current && popRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (editorMode) {
              setEditorMode(null)
            } else {
              setOpen(false)
            }
          }
        }
        const onResize = () => computePosition()
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onResize)
        }
      }, [open, editorMode])

      const allItems = buildMergedPresetList(cfg, isEn)
      const filteredItems = filterPromptPresets(allItems, { query, tab: activeTab })
      const orderSignature = filteredItems.map((it) => `${it.id}:${it.pinned ? 1 : 0}`).join('|')

      // FLIP animation: smoothly glide rows to their new sorted positions after pinning/unpinning.
      if (typeof useEffectOrLayout === 'function') {
        useEffectOrLayout(() => {
          const prevRects = flipRectsRef.current
          if (!prevRects || prevRects.size === 0) return
          flipRectsRef.current = null
          const toggledId = toggledIdRef.current
          toggledIdRef.current = null
          if (typeof window === 'undefined') return

          const moved = []
          for (const [id, el] of rowElsRef.current.entries()) {
            if (!el || typeof el.getBoundingClientRect !== 'function') continue
            const prevTop = prevRects.get(id)
            if (prevTop === undefined) continue
            const nextTop = el.getBoundingClientRect().top
            const dy = prevTop - nextTop
            if (Math.abs(dy) < 1) continue
            el.style.transition = 'none'
            el.style.transform = `translate3d(0, ${dy}px, 0)`
            if (id === toggledId) el.style.zIndex = '2'
            moved.push(el)
          }
          if (moved.length === 0) return

          // Force layout flush so the inverted position is painted before transitioning to 0.
          void (listRef.current || moved[0]).getBoundingClientRect()

          const play = () => {
            for (const el of moved) {
              el.style.transition = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease'
              el.style.transform = 'translate3d(0, 0, 0)'
            }
            setTimeout(() => {
              for (const el of moved) {
                el.style.transition = ''
                el.style.transform = ''
                el.style.zIndex = ''
              }
            }, 340)
          }

          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(play)
          } else {
            play()
          }
        }, [orderSignature])
      }

      const handleTogglePinAnimated = (id) => {
        const snapshot = new Map()
        for (const [rowId, el] of rowElsRef.current.entries()) {
          if (el && typeof el.getBoundingClientRect === 'function') {
            snapshot.set(rowId, el.getBoundingClientRect().top)
          }
        }
        flipRectsRef.current = snapshot
        toggledIdRef.current = id
        const nowPinned = presetsStore.togglePin(id)
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
        if (nowPinned) {
          setFlashId(id)
          flashTimerRef.current = setTimeout(() => {
            setFlashId(null)
            flashTimerRef.current = null
          }, 420)
        } else {
          setFlashId(null)
        }
      }

      if (!cfg.enabled) return null

      const tabs = [
        { id: 'all', label: t('presets.cat.all') },
        { id: 'pinned', label: t('presets.cat.pinned') },
        { id: 'mine', label: t('presets.cat.mine') },
        { id: 'thinking', label: t('presets.cat.thinking') },
        { id: 'learning', label: t('presets.cat.learning') },
        { id: 'engineering', label: t('presets.cat.engineering') },
        { id: 'execution', label: t('presets.cat.execution') },
      ]

      const handleToggleOpen = () => {
        if (!open) {
          try {
            savedSpanRef.current = props?.inputActions?.captureInsertion?.() ?? null
          } catch {
            savedSpanRef.current = null
          }
          setQuery('')
        }
        setOpen((prev) => !prev)
      }

      const handlePickPreset = (preset) => {
        applyPresetToComposer(props?.inputActions, liveDraft, preset.body, cfg.insertMode, savedSpanRef.current)
        setOpen(false)
        // Return focus to composer contenteditable right after insertion.
        if (typeof document !== 'undefined') {
          setTimeout(() => {
            const composer = triggerRef.current?.closest?.('[class*="card"], [class*="composer"], form')?.querySelector?.('[contenteditable="true"]')
              || document.querySelector('[contenteditable="true"]')
            try { composer?.focus?.() } catch { /* ignore */ }
          }, 30)
        }
      }

      const handleSaveEditor = () => {
        if (!editorMode) return
        const name = (editorMode.name || '').trim()
        const body = (editorMode.body || '').trim()
        if (!name || !body) return
        if (editorMode.id) {
          presetsStore.updatePreset(editorMode.id, { name, category: editorMode.category || 'custom', body })
        } else {
          presetsStore.addPreset({ name, category: editorMode.category || 'custom', body })
        }
        setEditorMode(null)
      }

      const categoryLabel = (cat) => t(`presets.cat.${cat}`) || cat

      const popoverNode = mounted
        ? h(
          'div',
          {
            ref: popRef,
            role: 'dialog',
            'aria-label': t('presets.title'),
            onClick: (e) => e.stopPropagation(),
            style: {
              position: 'fixed',
              left: `${pos.left}px`,
              bottom: `${pos.bottom}px`,
              width: `${pos.width || 360}px`,
              maxHeight: `${pos.maxHeight || 420}px`,
              zIndex: 2147483000,
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 14,
              overflow: 'hidden',
              background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
              backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
              WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
              border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2))',
              boxShadow: 'var(--dsw-elevation-prominent, 0 14px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.06))',
              color: 'var(--dsw-alias-label-primary, inherit)',
              transformOrigin: 'bottom left',
              opacity: visible ? 1 : 0,
              transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 8px, 0) scale(0.95)',
              transition: visible
                ? 'opacity 170ms ease-out, transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1)'
                : 'opacity 135ms ease-in, transform 140ms ease-in',
              pointerEvents: visible ? 'auto' : 'none',
              willChange: 'transform, opacity',
            },
          },
          editorMode
            ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: 12 } },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
                h('span', { style: { fontSize: 13, fontWeight: 600 } }, editorMode.id ? t('presets.editTitle') : t('presets.newTitle')),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setEditorMode(null),
                    style: {
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                      cursor: 'pointer',
                      fontSize: 12,
                      padding: '2px 6px',
                      borderRadius: 6,
                    },
                  },
                  t('presets.cancel'),
                ),
              ),
              h('input', {
                type: 'text',
                value: editorMode.name,
                placeholder: t('presets.namePlaceholder'),
                onChange: (e) => setEditorMode((prev) => ({ ...prev, name: e.target.value })),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '6px 9px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } },
                PROMPT_PRESET_CATEGORIES.map((cat) => {
                  const active = (editorMode.category || 'custom') === cat
                  return h(
                    'button',
                    {
                      key: cat,
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => setEditorMode((prev) => ({ ...prev, category: cat })),
                      style: {
                        padding: '3px 8px',
                        borderRadius: 999,
                        border: 'none',
                        fontSize: 11,
                        fontWeight: active ? 600 : 400,
                        cursor: 'pointer',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 16%, transparent)'
                          : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                        color: active
                          ? 'var(--dsw-alias-state-business-primary, #2563eb)'
                          : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                      },
                    },
                    categoryLabel(cat),
                  )
                }),
              ),
              h('textarea', {
                value: editorMode.body,
                placeholder: t('presets.bodyPlaceholder'),
                rows: 5,
                onChange: (e) => setEditorMode((prev) => ({ ...prev, body: e.target.value })),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '7px 9px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'flex-end', gap: 6 } },
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setEditorMode(null),
                    style: {
                      padding: '5px 11px',
                      borderRadius: 8,
                      fontSize: 12,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                      background: 'transparent',
                      color: 'inherit',
                      cursor: 'pointer',
                    },
                  },
                  t('presets.cancel'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: !editorMode.name.trim() || !editorMode.body.trim(),
                    onClick: handleSaveEditor,
                    style: {
                      padding: '5px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 500,
                      border: 'none',
                      background: 'var(--dsw-static-deepseek-500, #2563eb)',
                      color: '#ffffff',
                      cursor: !editorMode.name.trim() || !editorMode.body.trim() ? 'not-allowed' : 'pointer',
                      opacity: !editorMode.name.trim() || !editorMode.body.trim() ? 0.5 : 1,
                    },
                  },
                  t('presets.save'),
                ),
              ),
            )
            : h(
              R.Fragment || 'div',
              null,
              // Header search + quick new button
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 10px 6px',
                  },
                },
                h('input', {
                  ref: searchRef,
                  type: 'text',
                  value: query,
                  placeholder: t('presets.searchPlaceholder'),
                  onChange: (e) => setQuery(e.target.value),
                  style: {
                    flex: 1,
                    minWidth: 0,
                    padding: '6px 9px',
                    borderRadius: 8,
                    fontSize: 12.5,
                    lineHeight: '18px',
                    color: 'var(--dsw-alias-label-primary, inherit)',
                    backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                    border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                    outline: 'none',
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tk-preset-chip',
                    onClick: () => setEditorMode({ name: '', category: 'custom', body: liveDraft.trim() || '' }),
                    style: {
                      flexShrink: 0,
                      padding: '6px 9px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12,
                      lineHeight: '18px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                      color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                    },
                  },
                  `+ ${t('presets.newBtn')}`,
                ),
              ),
              // Category filter row (flexShrink: 0 + flexWrap: wrap prevents clipping under header)
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 4,
                    padding: '2px 10px 8px',
                    borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                  },
                },
                tabs.map((tab) => {
                  const active = activeTab === tab.id
                  return h(
                    'button',
                    {
                      key: tab.id,
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => setActiveTab(tab.id),
                      style: {
                        flexShrink: 0,
                        padding: '4px 9px',
                        borderRadius: 999,
                        border: 'none',
                        fontSize: 11.5,
                        lineHeight: '16px',
                        fontWeight: active ? 600 : 400,
                        cursor: 'pointer',
                        backgroundColor: active
                          ? 'var(--dsw-alias-button-elevated-fill, rgba(128,128,128,0.18))'
                          : 'transparent',
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                        color: active
                          ? 'var(--dsw-alias-label-primary, inherit)'
                          : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                      },
                    },
                    tab.label,
                  )
                }),
              ),
              // Presets list (minHeight: 0 ensures flex scrolling without crushing header/tabs)
              h(
                'div',
                {
                  ref: listRef,
                  className: 'dsh-tk-preset-pop-list',
                  style: {
                    flex: 1,
                    minHeight: 0,
                    overflowY: 'auto',
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  },
                },
                filteredItems.length === 0
                  ? h(
                    'div',
                    {
                      style: {
                        padding: '22px 12px',
                        textAlign: 'center',
                        fontSize: 12,
                        color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                      },
                    },
                    t('presets.empty'),
                  )
                  : filteredItems.map((item) =>
                    h(
                      'div',
                      {
                        key: item.id,
                        ref: (el) => {
                          if (el) rowElsRef.current.set(item.id, el)
                          else rowElsRef.current.delete(item.id)
                        },
                        className: 'dsh-tk-preset-row',
                        'data-flash': flashId === item.id ? '1' : '0',
                        role: 'button',
                        tabIndex: 0,
                        onClick: () => handlePickPreset(item),
                        onKeyDown: (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            handlePickPreset(item)
                          }
                        },
                        style: {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 8px 7px 10px',
                          borderRadius: 9,
                          cursor: 'pointer',
                          backgroundColor: 'transparent',
                        },
                      },
                      h(
                        'div',
                        { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
                        h(
                          'div',
                          { style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 } },
                          h(
                            'span',
                            {
                              style: {
                                fontSize: 12.5,
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              },
                            },
                            item.displayName,
                          ),
                          h(
                            'span',
                            {
                              style: {
                                flexShrink: 0,
                                fontSize: 10.5,
                                lineHeight: '14px',
                                padding: '1px 5px',
                                borderRadius: 999,
                                backgroundColor: item.builtin
                                  ? 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))'
                                  : 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                                color: item.builtin
                                  ? 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))'
                                  : 'var(--dsw-alias-state-business-primary, #2563eb)',
                              },
                            },
                            item.builtin ? categoryLabel(item.category) : t('presets.cat.mine'),
                          ),
                        ),
                        h(
                          'div',
                          {
                            style: {
                              fontSize: 11.5,
                              lineHeight: '16px',
                              color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            },
                          },
                          String(item.body || '').replace(/\s+/g, ' ').trim(),
                        ),
                      ),
                      h(
                        'div',
                        {
                          style: { display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 },
                          onClick: (e) => e.stopPropagation(),
                        },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-tk-preset-star',
                            'data-pinned': item.pinned ? '1' : '0',
                            'aria-label': item.pinned ? t('presets.unpin') : t('presets.pin'),
                            title: item.pinned ? t('presets.unpin') : t('presets.pin'),
                            onClick: () => handleTogglePinAnimated(item.id),
                            style: {
                              width: 32,
                              height: 32,
                              display: 'grid',
                              placeItems: 'center',
                              border: 'none',
                              borderRadius: 8,
                              background: 'transparent',
                              cursor: 'pointer',
                              padding: 0,
                              color: item.pinned
                                ? 'var(--dsw-static-amber-500, #f59e0b)'
                                : 'var(--dsw-alias-label-caption, rgba(128,128,128,0.72))',
                            },
                          },
                          StarGlyph(R, item.pinned),
                        ),
                        !item.builtin
                          ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-tk-preset-chip',
                              title: t('presets.editBtn'),
                              onClick: () => setEditorMode({ id: item.id, name: item.name, category: item.category, body: item.body }),
                              style: {
                                width: 28,
                                height: 28,
                                display: 'grid',
                                placeItems: 'center',
                                border: 'none',
                                borderRadius: 7,
                                background: 'transparent',
                                cursor: 'pointer',
                                fontSize: 13,
                                color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                              },
                            },
                            '✎',
                          )
                          : null,
                        !item.builtin
                          ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-tk-preset-chip',
                              title: t('presets.deleteBtn'),
                              onClick: () => presetsStore.deletePreset(item.id),
                              style: {
                                width: 28,
                                height: 28,
                                display: 'grid',
                                placeItems: 'center',
                                border: 'none',
                                borderRadius: 7,
                                background: 'transparent',
                                cursor: 'pointer',
                                fontSize: 15,
                                color: 'var(--dsw-alias-state-error-primary, #dc2626)',
                              },
                            },
                            '×',
                          )
                          : null,
                      ),
                    ),
                  ),
              ),
              // Compact footer
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                    fontSize: 11,
                    color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                  },
                },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tk-preset-chip',
                    onClick: () => presetsStore.update({
                      insertMode: cfg.insertMode === 'replace' ? 'append' : 'replace',
                    }),
                    style: {
                      padding: '2px 7px',
                      borderRadius: 6,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 11,
                      cursor: 'pointer',
                    },
                  },
                  cfg.insertMode === 'replace' ? t('presets.mode.replace') : t('presets.mode.append'),
                ),
                h(
                  'div',
                  { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => presetsStore.update({ showBuiltins: !cfg.showBuiltins }),
                      style: {
                        padding: '2px 7px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        fontSize: 11,
                        cursor: 'pointer',
                      },
                    },
                    cfg.showBuiltins ? t('presets.hideBuiltins') : t('presets.showBuiltins'),
                  ),
                  h('span', null, t('presets.count', { n: filteredItems.length })),
                ),
              ),
            ),
        )
        : null

      const portalPop = popoverNode
        ? (createPortal && typeof document !== 'undefined' && document.body
          ? createPortal(popoverNode, document.body)
          : popoverNode)
        : null

      return h(
        R.Fragment || 'div',
        null,
        h(
          'button',
          {
            ref: triggerRef,
            type: 'button',
            className: 'dsh-tk-preset-btn',
            'data-open': open ? 'true' : 'false',
            'aria-label': t('presets.title'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            title: t('presets.title'),
            onMouseDown: (e) => e.preventDefault(),
            onClick: handleToggleOpen,
          },
          PresetGlyph(R),
        ),
        portalPop,
      )
    }
  }

  function installSlot() {
    if (disposeSlotReg || !slots || typeof slots.register !== 'function' || !React) return
    ensurePresetStyles()
    const Btn = createToolbarPresetButton()
    const registerNow = () => {
      try {
        return slots.register(
          {
            name: 'conversation.input.left',
            id: 'tweakeroo-prompt-presets',
            order: -10,
          },
          Btn,
        )
      } catch {
        return () => {}
      }
    }
    if (typeof slots.inject === 'function') {
      disposeSlotReg = slots.inject('conversation.input.left', registerNow)
    } else {
      disposeSlotReg = registerNow()
    }
  }

  function uninstallSlot() {
    if (disposeSlotReg) {
      const d = disposeSlotReg
      disposeSlotReg = null
      try { d() } catch { /* ignore */ }
    }
    removePresetStyles()
  }

  const sync = () => {
    if (disposed) return
    if (presetsStore.getSnapshot().enabled === true) {
      installSlot()
    } else {
      uninstallSlot()
    }
  }

  const unsubStore = presetsStore.subscribe(sync)
  sync()

  const dispose = () => {
    if (disposed) return
    disposed = true
    unsubStore()
    uninstallSlot()
    if (typeof window !== 'undefined' && window[PRESET_GLOBAL_CLEANUP_KEY] === dispose) {
      window[PRESET_GLOBAL_CLEANUP_KEY] = null
    }
  }

  if (typeof window !== 'undefined') {
    window[PRESET_GLOBAL_CLEANUP_KEY] = dispose
  }

  return dispose
}
