// Host paste-dock file storage service.
// Saves large pasted text into `~/.dsh/tweakeroo/paste/paste-<stamp>-<rand>.<ext>`
// with automatic content-type extension detection (fallback `.txt`),
// never pollutes project workspaces, and supports safe read / update / delete.

import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'

function formatStamp(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function titleOf(text) {
  const firstLine = String(text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
  if (!firstLine) return ''
  return firstLine.length > 48 ? `${firstLine.slice(0, 48)}…` : firstLine
}

function previewOf(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const joined = lines.slice(0, 2).join(' · ')
  return joined.length > 120 ? `${joined.slice(0, 120)}…` : joined
}

function lineCountOf(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  return text.split(/\r?\n/).length
}

export function detectPasteExtension(text) {
  if (typeof text !== 'string') return 'txt'
  const fullTrimmed = text.trim()
  if (fullTrimmed.length === 0) return 'txt'

  // 1. JSON (exact parse check on full text so >16KB valid JSON still classifies accurately)
  if ((fullTrimmed.startsWith('{') && fullTrimmed.endsWith('}')) || (fullTrimmed.startsWith('[') && fullTrimmed.endsWith(']'))) {
    try {
      JSON.parse(fullTrimmed)
      return 'json'
    } catch {
      // Not valid JSON; continue checking other formats.
    }
  }

  // 2. SVG / HTML / XML (check head+tail on full text so >16KB markup keeps its closing tag)
  if (/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(fullTrimmed) && /<\/svg>\s*$/i.test(fullTrimmed)) {
    return 'svg'
  }
  // Bound heuristic regex window to prevent quadratic backtracking on multi-MB pastes.
  const trimmed = fullTrimmed.slice(0, 16384)
  const tail = fullTrimmed.length > 16384 ? fullTrimmed.slice(-512) : ''
  const htmlOpenRe = /<(?:head|body|div|section|main|header|footer|table|form|script|style|span|p|ul|ol|li|h[1-6])\b[^>]*>/i
  const htmlCloseRe = /<\/(?:html|head|body|div|section|main|header|footer|table|form|script|style|span|p|ul|ol|li|h[1-6])>/i
  if (
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed) ||
    (htmlOpenRe.test(trimmed) && (htmlCloseRe.test(trimmed) || (tail && htmlCloseRe.test(tail))))
  ) {
    return 'html'
  }
  if (/^<\?xml\b/i.test(trimmed)) return 'xml'
  const rootOpenMatch = trimmed.match(/^<([a-zA-Z_][\w:.-]*)(?:\s[^>]*)?>/)
  if (rootOpenMatch) {
    const closeTag = `</${rootOpenMatch[1]}>`
    if (fullTrimmed.endsWith(closeTag)) return 'xml'
  }

  // 3. Shebangs
  const firstLine = trimmed.split(/\r?\n/, 1)[0] || ''
  if (/^#!.*\bpython[23]?\b/i.test(firstLine)) return 'py'
  if (/^#!.*\b(?:bash|sh|zsh)\b/i.test(firstLine)) return 'sh'
  if (/^#!.*\b(?:node|deno|bun)\b/i.test(firstLine)) return 'js'

  // 4. SQL
  if (
    /^\s*(?:SELECT\b[\s\S]+\bFROM\b|INSERT\s+INTO\b|UPDATE\b[\s\S]+\bSET\b|DELETE\s+FROM\b|CREATE\s+(?:TABLE|INDEX|VIEW|DATABASE)\b|ALTER\s+TABLE\b|DROP\s+TABLE\b|WITH\s+\w+\s+AS\s*\()/i.test(trimmed)
  ) {
    return 'sql'
  }

  // 5. Python
  if (
    /(?:^|\n)\s*(?:def\s+\w+\s*\([^)]*\)\s*(?:->\s*[^:]+)?:\s*$|class\s+\w+(?:\([^)]*\))?:\s*$|from\s+[\w.]+\s+import\s+|if\s+__name__\s*==\s*['"]__main__['"]\s*:)/m.test(trimmed)
  ) {
    return 'py'
  }

  // 6. TypeScript / JavaScript
  const hasTsSyntax =
    /(?:^|\n)\s*(?:export\s+)?(?:interface|type)\s+[A-Z]\w*(?:<[^>]+>)?\s*(?:=|\{)/m.test(trimmed) ||
    /(?:^|\n)\s*import\s+type\s+/m.test(trimmed) ||
    /\b(?:function|const|let)\s+\w+\s*(?:\([^)]*:\s*(?:string|number|boolean|unknown|any|void|Record<|Array<)|:\s*(?:string|number|boolean|Record<|Array<))/.test(trimmed)
  if (hasTsSyntax) return 'ts'

  const hasJsSyntax =
    /(?:^|\n)\s*(?:import\s+[^;]{1,200}?\s+from\s+['"]|export\s+(?:default\s+|async\s+)?(?:function|const|let|class)\b|module\.exports\s*=|(?:async\s+)?function\s+\w*\s*\([^)]*\)\s*\{|const\s+\w+\s*=\s*(?:require\(|(?:\([^)]*\)|[\w]+)\s*=>))/m.test(trimmed)
  if (hasJsSyntax) return 'js'

  // 7. CSS
  if (
    /(?:^|\n)\s*(?:@media\b|@keyframes\b|:root\s*\{|[.#]?[a-zA-Z][\w-]*\s*\{[^}]{1,500}:\s*[^;{}]+;)/m.test(trimmed) &&
    !/\b(?:function|const|let|var|return|import|def|class)\b/.test(trimmed)
  ) {
    return 'css'
  }

  // 8. PowerShell / Shell
  if (/(?:^|\n)\s*(?:Write-Host|Get-ChildItem|Set-Location|Invoke-WebRequest|\$PSVersionTable|param\s*\(\s*\$)/im.test(trimmed)) {
    return 'ps1'
  }
  if (/(?:^|\n)\s*(?:set\s+-[euo]+|export\s+[A-Z_][A-Z0-9_]*=|if\s+\[\s+.*\s+\];\s*then\b)/m.test(trimmed)) {
    return 'sh'
  }

  // 9. YAML (frontmatter or >= 3 clean key: value lines)
  const nonEmptyLines = trimmed.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.trim().startsWith('#'))
  if (
    nonEmptyLines.length >= 2 &&
    (firstLine === '---' || nonEmptyLines.slice(0, 6).every((l) => /^\s*(?:-\s+|[a-zA-Z0-9_.-]+\s*:\s*.*)$/.test(l))) &&
    nonEmptyLines.some((l) => /^\s*[a-zA-Z0-9_.-]+\s*:\s*.+/.test(l)) &&
    !/[;{}]/.test(trimmed)
  ) {
    return 'yml'
  }

  // 10. Markdown
  const mdSignals =
    (/(?:^|\n)#{1,6}\s+\S/.test(trimmed) ? 1 : 0) +
    (/(?:^|\n)```[\w-]*\r?\n[\s\S]*?\r?\n```/.test(trimmed) ? 2 : 0) +
    (/\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(trimmed) ? 1 : 0) +
    (/(?:^|\n)\s*[-*+]\s+\S[\s\S]*\n\s*[-*+]\s+\S/.test(trimmed) ? 1 : 0)
  if (mdSignals >= 2) return 'md'

  // 11. Log files
  const logMatches = nonEmptyLines.slice(0, 10).filter((l) =>
    /^(?:\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}|\[(?:INFO|WARN|WARNING|ERROR|DEBUG|TRACE)\])/i.test(l.trim()),
  ).length
  if (nonEmptyLines.length >= 3 && logMatches >= Math.min(3, Math.ceil(nonEmptyLines.slice(0, 10).length * 0.6))) {
    return 'log'
  }

  // 12. CSV
  if (nonEmptyLines.length >= 3) {
    const sample = nonEmptyLines.slice(0, 6)
    const counts = sample.map((l) => l.split(',').length)
    if (counts[0] >= 3 && counts.every((c) => c === counts[0])) {
      return 'csv'
    }
  }

  return 'txt'
}

/**
 * Create a file-backed service storing large pasted snippets under `~/.dsh/tweakeroo/paste`.
 */
export function createPasteDockService(dshHome = join(homedir(), '.dsh')) {
  const pasteDir = resolve(join(dshHome, 'tweakeroo', 'paste'))

  function resolveManagedPath(filePath) {
    if (typeof filePath !== 'string' || filePath.trim() === '') return null
    const resolved = resolve(filePath)
    const parent = dirname(resolved)
    const fileName = basename(resolved)
    const eqPath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)
    if (!eqPath(parent, pasteDir) || !/^paste-[a-zA-Z0-9_-]+\.[a-z0-9]{1,8}$/.test(fileName)) return null
    try {
      const st = lstatSync(resolved)
      if (st.isSymbolicLink() || !st.isFile()) return null
      if (!eqPath(dirname(realpathSync(resolved)), realpathSync(pasteDir))) return null
    } catch (err) {
      // Allow non-existent managed paths (ENOENT), reject dangling symlinks or unreadable entries.
      if (err?.code !== 'ENOENT') return null
    }
    return resolved
  }

  function isManagedPastePath(filePath) {
    return resolveManagedPath(filePath) !== null
  }

  function save({ text }) {
    if (typeof text !== 'string' || text.length === 0) {
      throw new Error('paste text is empty')
    }
    mkdirSync(pasteDir, { recursive: true })
    const ext = detectPasteExtension(text)
    const id = `paste-${formatStamp(new Date())}-${randomBytes(2).toString('hex')}`
    const filename = `${id}.${ext}`
    const filePath = join(pasteDir, filename)
    writeFileSync(filePath, text, 'utf8')
    return {
      id,
      ext,
      filename,
      filePath,
      relPath: filePath,
      title: titleOf(text) || filename,
      chars: text.length,
      lines: lineCountOf(text),
      preview: previewOf(text),
      createdAt: Date.now(),
    }
  }

  function read(filePath) {
    const resolved = resolveManagedPath(filePath)
    if (!resolved) {
      throw new Error('invalid paste file path')
    }
    if (!existsSync(resolved)) {
      throw new Error('paste file not found')
    }
    const text = readFileSync(resolved, 'utf8')
    return {
      filePath: resolved,
      ext: extname(resolved).replace(/^\./, '') || 'txt',
      filename: basename(resolved),
      title: titleOf(text) || basename(resolved),
      text,
      chars: text.length,
      lines: lineCountOf(text),
      preview: previewOf(text),
    }
  }

  function update(filePath, text) {
    const resolved = resolveManagedPath(filePath)
    if (!resolved) {
      throw new Error('invalid paste file path')
    }
    if (typeof text !== 'string') {
      throw new Error('invalid text')
    }
    if (!existsSync(resolved)) {
      throw new Error('paste file not found')
    }
    writeFileSync(resolved, text, 'utf8')
    return {
      filePath: resolved,
      ext: extname(resolved).replace(/^\./, '') || 'txt',
      filename: basename(resolved),
      title: titleOf(text) || basename(resolved),
      chars: text.length,
      lines: lineCountOf(text),
      preview: previewOf(text),
    }
  }

  function remove(filePath) {
    const resolved = resolveManagedPath(filePath)
    if (!resolved) {
      throw new Error('invalid paste file path')
    }
    if (existsSync(resolved)) {
      rmSync(resolved, { force: true })
    }
    return { deleted: true, filePath: resolved }
  }

  return { pasteDir, save, read, update, remove, isManagedPastePath, detectPasteExtension }
}
