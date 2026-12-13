// Built-in Paste Dock engine for dsh-tweakeroo (inspired by drscrewdriver/dsh-paste-dock).
//
// - Default OFF (`enabled: false`): attaches zero listeners and injects zero DOM until enabled.
// - Intercepts large plain-text pastes in the chat composer, saves them to `pastes/*.txt`,
//   inserts a minimal recognisable badge into the draft, and renders a sleek dock bar above
//   the composer with preview/edit, expand-back-to-inline, and remove actions.

import { apiPost, serviceOf } from '../services.js'
import { t } from '../i18n.js'

export const TWEAKEROO_PASTE_DOCK_KEY = 'dsh-tweakeroo:paste-dock'
const PASTE_DOCK_API = '/plugins/tweakeroo/paste-dock'

export const DEFAULT_PASTE_DOCK_SETTINGS = Object.freeze({
  enabled: false,
  minChars: 800,
  minLines: 15,
  badgeFormat: 'at-path',
})

export function parsePasteDockSettings(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
    const minChars = typeof p.minChars === 'number' && Number.isFinite(p.minChars) && p.minChars >= 50
      ? Math.round(p.minChars)
      : DEFAULT_PASTE_DOCK_SETTINGS.minChars
    const minLines = typeof p.minLines === 'number' && Number.isFinite(p.minLines) && p.minLines >= 2
      ? Math.round(p.minLines)
      : DEFAULT_PASTE_DOCK_SETTINGS.minLines
    return {
      enabled: p.enabled === true,
      minChars,
      minLines,
      badgeFormat: p.badgeFormat === 'bracket' ? 'bracket' : 'at-path',
    }
  } catch {
    return { ...DEFAULT_PASTE_DOCK_SETTINGS }
  }
}

export function createPasteDockStore(storage, win) {
  let current = (() => {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_PASTE_DOCK_SETTINGS }
    try {
      return parsePasteDockSettings(storage.getItem(TWEAKEROO_PASTE_DOCK_KEY))
    } catch {
      return { ...DEFAULT_PASTE_DOCK_SETTINGS }
    }
  })()
  const listeners = new Set()

  function emit() {
    for (const fn of [...listeners]) {
      try { fn() } catch { /* isolate */ }
    }
  }

  function update(patch) {
    if (!patch || typeof patch !== 'object') return
    const next = parsePasteDockSettings(JSON.stringify({ ...current, ...patch }))
    const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
    current = next
    if (storage && typeof storage.setItem === 'function') {
      try { storage.setItem(TWEAKEROO_PASTE_DOCK_KEY, JSON.stringify(current)) } catch { /* ignore */ }
    }
    emit()
  }

  const onStorage = (event) => {
    if (event?.key !== TWEAKEROO_PASTE_DOCK_KEY) return
    const next = parsePasteDockSettings(event.newValue)
    const changed = Object.keys(DEFAULT_PASTE_DOCK_SETTINGS).some((k) => next[k] !== current[k])
    if (!changed) return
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
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

export function shouldInterceptPaste(text, settings) {
  if (!settings || settings.enabled !== true) return false
  if (typeof text !== 'string' || text.length === 0) return false
  const lines = text.split(/\r?\n/).length
  return text.length >= (settings.minChars ?? 800) || lines >= (settings.minLines ?? 15)
}

export function formatPasteBadge(item, badgeFormat) {
  if (badgeFormat === 'bracket') {
    return `[paste: ${item.filename} (${item.lines}L)]`
  }
  return `@${item.relPath}`
}

function currentSessionCwd(ctx) {
  const sessions = serviceOf(ctx, 'sessions')
  const byId = sessions?.list?.getSnapshot?.()?.byId
  if (!byId || typeof byId !== 'object') return ''
  const active = Object.values(byId).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)
  return typeof active?.cwd === 'string' ? active.cwd : ''
}

function isChatComposerTarget(target) {
  if (!target || typeof target.closest !== 'function') return null
  if (target.closest('[role="dialog"], [aria-modal="true"], [data-dsh-tweakeroo-paste-modal]')) return null
  if (target.tagName === 'TEXTAREA') return target
  const editable = target.closest('[contenteditable="true"]')
  if (editable) return editable
  return null
}

function setTextareaValue(el, nextValue, cursorPos) {
  const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
  if (proto && typeof proto.set === 'function') {
    proto.set.call(el, nextValue)
  } else {
    el.value = nextValue
  }
  if (typeof cursorPos === 'number' && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(cursorPos, cursorPos) } catch { /* ignore */ }
  }
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function insertTextIntoComposer(composer, snippet) {
  if (!composer) return
  if (composer.tagName === 'TEXTAREA') {
    const start = composer.selectionStart ?? composer.value.length
    const end = composer.selectionEnd ?? composer.value.length
    const before = composer.value.slice(0, start)
    const after = composer.value.slice(end)
    const needsLeadSpace = before.length > 0 && !/\s$/.test(before)
    const inserted = `${needsLeadSpace ? ' ' : ''}${snippet} `
    const nextValue = `${before}${inserted}${after}`
    setTextareaValue(composer, nextValue, start + inserted.length)
    return
  }
  composer.focus()
  try {
    document.execCommand('insertText', false, `${snippet} `)
  } catch {
    composer.textContent = `${composer.textContent || ''}${snippet} `
    composer.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

function replaceBadgeInComposer(composer, badge, replacement) {
  if (!composer) return
  if (composer.tagName === 'TEXTAREA') {
    const val = composer.value || ''
    const idx = val.indexOf(badge)
    if (idx === -1) return
    const next = val.slice(0, idx) + replacement + val.slice(idx + badge.length)
    setTextareaValue(composer, next, idx + replacement.length)
    return
  }
  const text = composer.textContent || ''
  if (!text.includes(badge)) return
  composer.textContent = text.replace(badge, replacement)
  composer.dispatchEvent(new Event('input', { bubbles: true }))
}

function composerTextLength(composer) {
  if (!composer) return 0
  return (composer.tagName === 'TEXTAREA' ? composer.value : composer.textContent || '').trim().length
}

function formatCharCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function installPasteDockEngine(ctx, pasteStore) {
  if (typeof document === 'undefined' || !document.body) return () => {}

  const DOCK_ATTR = 'data-dsh-tweakeroo-paste-dock'
  const MODAL_ATTR = 'data-dsh-tweakeroo-paste-modal'
  let disposed = false
  let listenerBound = false
  let activeComposer = null
  let dockEl = null
  let modalEl = null
  let entries = [] // { id, filename, filePath, relPath, chars, lines, preview, badge, text }

  function closeModal() {
    if (modalEl) {
      modalEl.remove()
      modalEl = null
    }
  }

  function removeDock() {
    if (dockEl) {
      dockEl.remove()
      dockEl = null
    }
    document.querySelectorAll(`[${DOCK_ATTR}]`).forEach((el) => el.remove())
  }

const PASTE_SNIPPET_ICON_SVG = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5H5a2 2 0 0 0-2 2v1.5M13.5 3.5H15a2 2 0 0 1 2 2v1.5M6.5 16.5H5a2 2 0 0 1-2-2V13M13.5 16.5H15a2 2 0 0 0 2-2V13"/><path d="M7.5 8h5M7.5 12h3.5"/></svg>'

function findComposerCard(composer) {
    let cur = composer
    for (let i = 0; i < 6 && cur && cur.parentElement; i++) {
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null
      if (style && (parseFloat(style.borderRadius) >= 12 || (style.borderWidth && parseFloat(style.borderWidth) > 0))) {
        return cur
      }
      cur = cur.parentElement
    }
    return composer?.parentElement || composer
  }

  function openPreviewModal(entry) {
    closeModal()
    const overlay = document.createElement('div')
    overlay.setAttribute(MODAL_ATTR, '1')
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;',
      'background:rgba(0,0,0,0.42);backdrop-filter:blur(3px);padding:20px;',
    ].join('')
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal()
    })

    const panel = document.createElement('div')
    panel.style.cssText = [
      'width:min(680px, 92vw);max-height:80vh;display:flex;flex-direction:column;gap:10px;',
      'padding:16px;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,0.28);',
      'background:var(--ds-surface-card, var(--ds-surface-elevated, #ffffff));',
      'color:var(--ds-text-primary, #111827);',
      'border:1px solid var(--ds-border-subtle, rgba(128,128,128,0.22));',
    ].join('')

    const header = document.createElement('div')
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;'
    const title = document.createElement('div')
    title.style.cssText = 'font-size:14px;font-weight:600;'
    title.textContent = `${entry.filename} (${t('paste.meta', { chars: entry.chars, lines: entry.lines })})`
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.textContent = t('paste.close')
    closeBtn.style.cssText = 'padding:4px 10px;border-radius:7px;border:1px solid var(--ds-border-subtle, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
    closeBtn.addEventListener('click', closeModal)
    header.appendChild(title)
    header.appendChild(closeBtn)

    const textarea = document.createElement('textarea')
    textarea.value = entry.text
    textarea.style.cssText = [
      'width:100%;height:320px;box-sizing:border-box;padding:10px;border-radius:8px;',
      'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;',
      'resize:vertical;color:inherit;background:var(--ds-surface-muted, rgba(128,128,128,0.08));',
      'border:1px solid var(--ds-border-subtle, rgba(128,128,128,0.22));',
    ].join('')

    const footer = document.createElement('div')
    footer.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;'
    const pathInfo = document.createElement('span')
    pathInfo.style.cssText = 'font-size:11.5px;opacity:0.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
    pathInfo.textContent = entry.relPath

    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;gap:8px;'

    const expandBtn = document.createElement('button')
    expandBtn.type = 'button'
    expandBtn.textContent = t('paste.expand')
    expandBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid var(--ds-border-subtle, rgba(128,128,128,0.28));background:transparent;color:inherit;cursor:pointer;font-size:12px;'
    expandBtn.addEventListener('click', () => {
      replaceBadgeInComposer(activeComposer, entry.badge, textarea.value)
      entries = entries.filter((item) => item.id !== entry.id)
      void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
      closeModal()
      renderDock()
    })

    const saveBtn = document.createElement('button')
    saveBtn.type = 'button'
    saveBtn.textContent = t('paste.save')
    saveBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:none;background:var(--ds-accent-primary, #2563eb);color:#fff;cursor:pointer;font-size:12px;font-weight:500;'
    saveBtn.addEventListener('click', async () => {
      const nextText = textarea.value
      const res = await apiPost(PASTE_DOCK_API, { action: 'update', filePath: entry.filePath, text: nextText })
      if (res && res.ok && res.item) {
        entry.text = nextText
        entry.title = res.item.title || entry.title
        entry.chars = res.item.chars
        entry.lines = res.item.lines
        entry.preview = res.item.preview
        renderDock()
        closeModal()
      }
    })

    actions.appendChild(expandBtn)
    actions.appendChild(saveBtn)
    footer.appendChild(pathInfo)
    footer.appendChild(actions)

    panel.appendChild(header)
    panel.appendChild(textarea)
    panel.appendChild(footer)
    overlay.appendChild(panel)
    document.body.appendChild(overlay)
    modalEl = overlay
  }

  function renderDock() {
    if (disposed || pasteStore.getSnapshot().enabled !== true || entries.length === 0 || !activeComposer || !activeComposer.isConnected) {
      removeDock()
      return
    }
    const container = findComposerCard(activeComposer)
    if (!container) return

    if (!dockEl || !dockEl.isConnected) {
      dockEl = document.createElement('div')
      dockEl.setAttribute(DOCK_ATTR, '1')
      dockEl.style.cssText = [
        'display:flex;flex-wrap:wrap;align-items:center;gap:8px;',
        'padding:10px 12px 2px 12px;width:100%;box-sizing:border-box;',
      ].join('')
      if (container.firstChild) {
        container.insertBefore(dockEl, container.firstChild)
      } else {
        container.appendChild(dockEl)
      }
    }

    dockEl.innerHTML = ''
    for (const entry of entries) {
      const card = document.createElement('div')
      card.style.cssText = [
        'position:relative;display:inline-flex;align-items:center;gap:10px;',
        'min-width:176px;max-width:248px;padding:8px 28px 8px 8px;border-radius:12px;',
        'background:var(--ds-surface-card, var(--ds-surface-elevated, #ffffff));',
        'border:1px solid var(--ds-border-subtle, rgba(128,128,128,0.22));',
        'color:var(--ds-text-primary, inherit);cursor:pointer;box-sizing:border-box;',
        'transition:border-color 140ms ease, box-shadow 140ms ease;',
      ].join('')
      card.title = `${entry.filePath}\n${t('paste.meta', { chars: formatCharCount(entry.chars), lines: entry.lines })}\n${entry.preview || ''}`
      card.addEventListener('click', () => openPreviewModal(entry))

      const iconTile = document.createElement('div')
      iconTile.style.cssText = [
        'width:36px;height:36px;border-radius:8px;flex-shrink:0;',
        'display:inline-flex;align-items:center;justify-content:center;',
        'background:var(--ds-surface-muted, rgba(128,128,128,0.09));',
        'color:var(--ds-text-secondary, currentColor);',
      ].join('')
      iconTile.innerHTML = PASTE_SNIPPET_ICON_SVG

      const textCol = document.createElement('div')
      textCol.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;'

      const titleLine = document.createElement('div')
      titleLine.style.cssText = [
        'font-size:13px;font-weight:500;line-height:18px;',
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
        'color:var(--ds-text-primary, inherit);',
      ].join('')
      titleLine.textContent = entry.title || entry.filename

      const subLine = document.createElement('div')
      subLine.style.cssText = [
        'font-size:11.5px;line-height:16px;',
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
        'color:var(--ds-text-secondary, rgba(128,128,128,0.85));',
      ].join('')
      subLine.textContent = entry.ext && entry.ext !== 'txt'
        ? `${t('paste.subtitle')} · .${entry.ext}`
        : t('paste.subtitle')

      textCol.appendChild(titleLine)
      textCol.appendChild(subLine)

      const delBtn = document.createElement('button')
      delBtn.type = 'button'
      delBtn.textContent = '×'
      delBtn.setAttribute('aria-label', t('paste.remove'))
      delBtn.title = t('paste.remove')
      delBtn.style.cssText = [
        'position:absolute;top:6px;right:6px;width:18px;height:18px;padding:0;',
        'border:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;',
        'background:rgba(115,115,125,0.72);color:#ffffff;font-size:12px;line-height:1;',
        'cursor:pointer;transition:background-color 120ms ease;',
      ].join('')
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        replaceBadgeInComposer(activeComposer, `${entry.badge} `, '')
        replaceBadgeInComposer(activeComposer, entry.badge, '')
        entries = entries.filter((item) => item.id !== entry.id)
        void apiPost(PASTE_DOCK_API, { action: 'delete', filePath: entry.filePath })
        renderDock()
      })

      card.appendChild(iconTile)
      card.appendChild(textCol)
      card.appendChild(delBtn)
      dockEl.appendChild(card)
    }
  }

  function onComposerInput() {
    if (entries.length === 0) return
    if (composerTextLength(activeComposer) === 0) {
      // Draft was cleared or submitted: clear the dock UI (keep saved pastes/*.txt on disk).
      entries = []
      removeDock()
    }
  }

  function attachComposer(composer) {
    if (activeComposer === composer) return
    if (activeComposer) {
      activeComposer.removeEventListener('input', onComposerInput)
    }
    activeComposer = composer
    if (activeComposer) {
      activeComposer.addEventListener('input', onComposerInput)
    }
  }

  async function onPaste(event) {
    if (disposed) return
    const settings = pasteStore.getSnapshot()
    if (settings.enabled !== true) return
    const composer = isChatComposerTarget(event.target)
    if (!composer) return
    const cd = event.clipboardData
    if (!cd) return
    // Never intercept image/file pastes.
    if (cd.files && cd.files.length > 0) return
    const text = cd.getData('text/plain')
    if (!shouldInterceptPaste(text, settings)) return

    event.preventDefault()
    event.stopPropagation()

    attachComposer(composer)
    const cwd = currentSessionCwd(ctx)
    const res = await apiPost(PASTE_DOCK_API, { action: 'save', text, cwd })
    if (!res || !res.ok || !res.item) {
      // Fallback: insert raw text if host save fails so the user never loses clipboard data.
      insertTextIntoComposer(composer, text)
      return
    }
    const badge = formatPasteBadge(res.item, settings.badgeFormat)
    entries = [...entries, { ...res.item, badge, text }]
    insertTextIntoComposer(composer, badge)
    renderDock()
  }

  function syncEnabled() {
    if (disposed) return
    const enabled = pasteStore.getSnapshot().enabled === true
    if (enabled && !listenerBound) {
      document.addEventListener('paste', onPaste, true)
      listenerBound = true
    } else if (!enabled && listenerBound) {
      document.removeEventListener('paste', onPaste, true)
      listenerBound = false
      entries = []
      closeModal()
      removeDock()
    }
  }

  const unsub = pasteStore.subscribe(syncEnabled)
  syncEnabled()

  return () => {
    if (disposed) return
    disposed = true
    unsub()
    if (listenerBound) {
      document.removeEventListener('paste', onPaste, true)
      listenerBound = false
    }
    if (activeComposer) {
      activeComposer.removeEventListener('input', onComposerInput)
      activeComposer = null
    }
    entries = []
    closeModal()
    removeDock()
  }
}
