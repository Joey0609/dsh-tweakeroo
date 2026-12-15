// Native-Pipeline Attachment Cards UI for dsh-tweakeroo (MIT).
// - Default OFF (`claudeAttachmentCards: false`): zero listeners, zero CSS, zero DOM changes.
// - When ON:
//   1. In Electron Desktop (`__DSH_HOST_PATHS__` is frozen by contextBridge), native dropped/picked
//      non-image `File` handles resolve to disk paths via `webUtils.getPathForFile`, which causes
//      DSH to insert inline `@file` text chips instead of attachment cards.
//      By cloning regular non-image `File` objects (`new File([f], f.name, ...)`) in capture-phase
//      `drop` / `change` handlers before DSH's listeners run, `pathFor(clonedFile)` returns `''`,
//      so DSH routes them through its EXACT native `attachments` upload pipeline & `AttachmentRail`
//      side-by-side with images — zero editor placeholders, exact 12px spacing, real file size &
//      progress, and 100% untouched native DropOverlay. Dropped directories pass through untouched.
//   2. Pure CSS styles DSH's native `FileCard` inside `AttachmentRail` for both presets:
//      - `claude`: 88px vertical document cards with color-tinted 44x52 icon tile
//      - `compact`: sleek 56px horizontal pill cards (DeepSeek Chat style)

const ATTACH_CARDS_STYLE_ID = 'dsh-tweakeroo-attach-cards-style'
const ATTACH_CARDS_ATTR = 'data-dsh-tk-ac-style'
const CLONED_DROP_MARK = '__dshTweakerooClonedDrop'

const CODE_EXTS = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'rs', 'java', 'kt',
  'c', 'cc', 'cpp', 'h', 'hpp', 'cs', 'rb', 'php', 'swift', 'html', 'htm',
  'css', 'scss', 'less', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'xml', 'toml',
])
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'])
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'])
const NATIVE_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

export function resolveAttachmentBadge(name) {
  const raw = typeof name === 'string' ? name.trim() : ''
  if (raw.endsWith('/') || raw.endsWith('\\')) return { bg: '#D97706', ext: 'DIR' }
  const dot = raw.lastIndexOf('.')
  const rawExt = dot > 0 && dot < raw.length - 1 ? raw.slice(dot + 1) : ''
  const lower = rawExt.toLowerCase()
  const ext = rawExt.toUpperCase().slice(0, 4)
  if (lower === 'pdf') return { bg: '#C93B2E', ext: 'PDF' }
  if (lower === 'doc' || lower === 'docx' || lower === 'rtf') return { bg: '#2B579A', ext: 'DOC' }
  if (lower === 'xls' || lower === 'xlsx') return { bg: '#217346', ext: 'XLS' }
  if (lower === 'csv' || lower === 'tsv') return { bg: '#217346', ext: lower.toUpperCase() }
  if (lower === 'ppt' || lower === 'pptx') return { bg: '#D24726', ext: 'PPT' }
  if (ARCHIVE_EXTS.has(lower)) return { bg: '#7A5BB0', ext: ext || 'ZIP' }
  if (lower === 'json' || lower === 'jsonl') return { bg: '#B8860B', ext: 'JSON' }
  if (lower === 'yml' || lower === 'yaml') return { bg: '#B8860B', ext: 'YAML' }
  if (lower === 'txt' || lower === 'md' || lower === 'markdown' || lower === 'log') {
    return { bg: '#64748B', ext: lower === 'markdown' ? 'MD' : (ext || 'TXT') }
  }
  if (IMAGE_EXTS.has(lower)) return { bg: '#2E7D6B', ext: 'IMG' }
  if (CODE_EXTS.has(lower)) return { bg: '#2563EB', ext: ext || 'CODE' }
  return { bg: '#5B7DB1', ext: ext || 'FILE' }
}

export function formatAttachmentSize(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return ''
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function isLikelyDroppedDirectory(file) {
  if (!file || typeof file !== 'object') return false
  const size = Number(file.size ?? 0)
  const type = typeof file.type === 'string' ? file.type.trim() : ''
  const name = typeof file.name === 'string' ? file.name.trim() : ''
  return size === 0 && type === '' && !/\.[^/\\]+$/.test(name)
}

function hasAnyDirectoryInTransfer(dt) {
  const items = dt?.items
  if (!items) return false
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!item || item.kind !== 'file') continue
    if (typeof item.webkitGetAsEntry === 'function') {
      try {
        if (item.webkitGetAsEntry()?.isDirectory === true) return true
      } catch { /* ignore */ }
    }
  }
  return false
}

export function cloneFileForAttachmentPipeline(file, FileCtor = typeof File !== 'undefined' ? File : null) {
  if (!file || !FileCtor) return file
  if (NATIVE_IMAGE_MIMES.has(file.type)) return file
  if (isLikelyDroppedDirectory(file)) return file
  try {
    return new FileCtor([file], file.name || 'file', {
      type: file.type || '',
      lastModified: typeof file.lastModified === 'number' ? file.lastModified : Date.now(),
    })
  } catch {
    return file
  }
}

function shouldRewriteFileList(files, hostGlobal) {
  if (!files || files.length === 0) return false
  const bridge = hostGlobal && hostGlobal.__DSH_HOST_PATHS__
  const hasDesktopBridge = Boolean(bridge && typeof bridge.pathFor === 'function')
  if (!hasDesktopBridge) return false
  for (let i = 0; i < files.length; i++) {
    const f = files[i]
    if (!f || NATIVE_IMAGE_MIMES.has(f.type) || isLikelyDroppedDirectory(f)) continue
    try {
      if (bridge.pathFor(f)) return true
    } catch { /* ignore */ }
  }
  return false
}

function ensureAttachCardsStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(ATTACH_CARDS_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = ATTACH_CARDS_STYLE_ID
  const cardSel = '[data-composer-card] [role="group"] > div > div[title]'
  style.textContent = [
    // Allow rail items to grow vertically for Claude cards and stay centered in compact mode
    // (DSH's AttachmentRail `.item` hardcodes `height: 64px` with `overflow-y: hidden`).
    `html[${ATTACH_CARDS_ATTR}] [data-composer-card] [role="group"] { align-items: center; padding-top: 2px; padding-bottom: 2px; }`,
    `html[${ATTACH_CARDS_ATTR}] [data-composer-card] [role="group"] > div { height: auto; display: flex; align-items: center; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] { align-items: stretch; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] > div { align-items: flex-start; }`,

    // --- Style 1: Compact Horizontal Pills (DeepSeek Chat style) ---
    `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} {`,
    '  width: auto;',
    '  min-width: 172px;',
    '  max-width: 236px;',
    '  height: 56px;',
    '  padding: 0 12px;',
    '  gap: 10px;',
    '  border-radius: 12px;',
    '  border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.14));',
    '  background: var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.08));',
    '  transition: border-color 140ms ease, background-color 140ms ease;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel}:hover {`,
    '  border-color: var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.28));',
    '}',
    `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) {`,
    '  padding: 6px 0;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) > span:first-child {`,
    '  padding-right: 0;',
    '  font-size: 13px;',
    '  line-height: 18px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="compact"] ${cardSel} > :nth-child(2) > span:last-child {`,
    '  font-size: 11.5px;',
    '  line-height: 15px;',
    '}',

    // --- Style 2: Vertical Document Cards (Claude style) ---
    // Match composer image thumbnail height exactly to the 112px Claude file card height.
    `html[${ATTACH_CARDS_ATTR}="claude"] [data-composer-card] [role="group"] > div > div:not([title]) > button:first-child {`,
    '  width: 112px;',
    '  height: 112px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} {`,
    '  flex-direction: column;',
    '  align-items: center;',
    '  justify-content: flex-start;',
    '  width: 88px;',
    '  height: 112px;',
    '  min-height: 112px;',
    '  padding: 10px 7px 8px;',
    '  gap: 5px;',
    '  border-radius: 12px;',
    '  border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22));',
    '  background: var(--dsw-specific-input-major, var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.08)));',
    '  box-shadow: none;',
    '  text-align: center;',
    '  transition: border-color 140ms ease, background-color 140ms ease;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}:hover {`,
    '  border-color: var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.42));',
    '  background: var(--dsw-alias-surface-2, rgba(127, 127, 127, 0.06));',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > span[aria-hidden] {`,
    '  width: 44px;',
    '  height: 52px;',
    '  border-radius: 8px;',
    '  background: color-mix(in srgb, var(--dsh-tk-ac-tint, #5B7DB1) 14%, var(--dsw-specific-input-major, #ffffff));',
    '  border: 1px solid color-mix(in srgb, var(--dsh-tk-ac-tint, #5B7DB1) 28%, transparent);',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > span[aria-hidden] svg {`,
    '  width: 26px;',
    '  height: 26px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".pdf" i] { --dsh-tk-ac-tint: #C93B2E; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".doc" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".docx" i] { --dsh-tk-ac-tint: #2B579A; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".xls" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".xlsx" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".csv" i] { --dsh-tk-ac-tint: #217346; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".ppt" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".pptx" i] { --dsh-tk-ac-tint: #D24726; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".zip" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".rar" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".7z" i] { --dsh-tk-ac-tint: #7A5BB0; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".json" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".yaml" i], html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel}[title$=".yml" i] { --dsh-tk-ac-tint: #B8860B; }`,
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) {`,
    '  width: 100%;',
    '  padding: 0;',
    '  align-items: center;',
    '  text-align: center;',
    '  gap: 2px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) > span:first-child {`,
    '  width: 100%;',
    '  padding-right: 0;',
    '  font-size: 11.5px;',
    '  line-height: 15px;',
    '  white-space: normal;',
    '  display: -webkit-box;',
    '  -webkit-line-clamp: 2;',
    '  -webkit-box-orient: vertical;',
    '  word-break: break-all;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > :nth-child(2) > span:last-child {`,
    '  font-size: 10.5px;',
    '  line-height: 13px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}="claude"] ${cardSel} > button[aria-label] {`,
    '  top: 4px;',
    '  right: 4px;',
    '}',

    // --- Submitted user message attachments (`[data-message-attachments]`) ---
    // Keep sent file cards compact and flush with adjacent sent image thumbnails.
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] {`,
    '  align-items: center;',
    '}',
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] {`,
    '  width: auto;',
    '  flex: 0 1 auto;',
    '  min-width: 164px;',
    '  max-width: 240px;',
    '  height: 64px;',
    '  min-height: 64px;',
    '  padding: 6px 12px;',
    '  border-radius: 12px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments]:has([data-variant="thumbnail"]) > span[title] {`,
    '  height: 48px;',
    '  min-height: 48px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > svg {`,
    '  width: 24px;',
    '  height: 24px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > span > span:first-child {`,
    '  font-size: 13px;',
    '  line-height: 18px;',
    '}',
    `html[${ATTACH_CARDS_ATTR}] [data-message-attachments] > span[title] > span > span:last-child {`,
    '  font-size: 11.5px;',
    '  line-height: 15px;',
    '}',
  ].join('\n')
  document.head.appendChild(style)
}

function removeAttachCardsStyles() {
  if (typeof document === 'undefined') return
  const el = document.getElementById(ATTACH_CARDS_STYLE_ID)
  if (el) el.remove()
  if (document.documentElement) {
    document.documentElement.removeAttribute(ATTACH_CARDS_ATTR)
  }
}

export function installClaudeAttachmentCards(_ctx, settingsStore, hostGlobal = globalThis) {
  if (!settingsStore || typeof settingsStore.getSnapshot !== 'function') {
    return () => {}
  }

  const doc = hostGlobal && hostGlobal.document ? hostGlobal.document : (typeof document !== 'undefined' ? document : null)
  const DataTransferCtor = hostGlobal && typeof hostGlobal.DataTransfer === 'function'
    ? hostGlobal.DataTransfer
    : (typeof DataTransfer === 'function' ? DataTransfer : null)
  const DragEventCtor = hostGlobal && typeof hostGlobal.DragEvent === 'function'
    ? hostGlobal.DragEvent
    : (typeof DragEvent === 'function' ? DragEvent : null)
  const FileCtor = hostGlobal && typeof hostGlobal.File === 'function'
    ? hostGlobal.File
    : (typeof File === 'function' ? File : null)

  let disposed = false
  let listenersActive = false

  const onDropCapture = (e) => {
    if (!e || e[CLONED_DROP_MARK]) return
    const dt = e.dataTransfer
    if (!dt || !dt.files || dt.files.length === 0) return
    if (hasAnyDirectoryInTransfer(dt)) return
    const files = Array.from(dt.files)
    if (!shouldRewriteFileList(files, hostGlobal)) return
    if (!DataTransferCtor || !FileCtor) return

    try {
      const nextDt = new DataTransferCtor()
      for (const f of files) {
        nextDt.items.add(cloneFileForAttachmentPipeline(f, FileCtor))
      }
      e.preventDefault()
      e.stopImmediatePropagation()

      const target = e.target && typeof e.target.dispatchEvent === 'function' ? e.target : doc
      let synthetic = null
      if (DragEventCtor) {
        try {
          synthetic = new DragEventCtor('drop', {
            bubbles: true,
            cancelable: true,
            dataTransfer: nextDt,
          })
        } catch {
          synthetic = null
        }
      }
      if (!synthetic && typeof Event === 'function') {
        synthetic = new Event('drop', { bubbles: true, cancelable: true })
      }
      if (!synthetic) return
      if (synthetic.dataTransfer !== nextDt) {
        try {
          Object.defineProperty(synthetic, 'dataTransfer', { value: nextDt, configurable: true })
        } catch { /* ignore */ }
      }
      synthetic[CLONED_DROP_MARK] = true
      target.dispatchEvent(synthetic)
    } catch { /* fallback to native drop */ }
  }

  const onChangeCapture = (e) => {
    const input = e?.target
    if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return
    if (typeof input.closest === 'function' && !input.closest('[data-composer-card]')) return
    const files = input.files ? Array.from(input.files) : []
    if (!shouldRewriteFileList(files, hostGlobal)) return
    if (!DataTransferCtor || !FileCtor) return

    try {
      const nextDt = new DataTransferCtor()
      for (const f of files) {
        nextDt.items.add(cloneFileForAttachmentPipeline(f, FileCtor))
      }
      input.files = nextDt.files
    } catch { /* ignore */ }
  }

  function detachListeners() {
    if (!listenersActive || !doc || typeof doc.removeEventListener !== 'function') return
    doc.removeEventListener('drop', onDropCapture, true)
    doc.removeEventListener('change', onChangeCapture, true)
    listenersActive = false
  }

  function attachListeners() {
    if (listenersActive || !doc || typeof doc.addEventListener !== 'function') return
    doc.addEventListener('drop', onDropCapture, true)
    doc.addEventListener('change', onChangeCapture, true)
    listenersActive = true
  }

  function sync() {
    if (disposed) return
    const snap = settingsStore.getSnapshot()
    const enabled = snap.claudeAttachmentCards === true
    if (!enabled) {
      detachListeners()
      removeAttachCardsStyles()
      return
    }
    const style = snap.attachmentCardStyle === 'compact' ? 'compact' : 'claude'
    attachListeners()
    ensureAttachCardsStyles()
    if (doc && doc.documentElement) {
      doc.documentElement.setAttribute(ATTACH_CARDS_ATTR, style)
    }
  }

  const unsubSettings = settingsStore.subscribe(sync)
  sync()

  return () => {
    if (disposed) return
    disposed = true
    unsubSettings()
    detachListeners()
    removeAttachCardsStyles()
  }
}
