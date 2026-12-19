// Temporary per-session workspace directory allocator.
// Defaults to ~/.dsh/tweakeroo/temp-workspaces/, or a user-specified directory.

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

export function defaultTempWorkspacesRoot(dshHome = join(homedir(), '.dsh')) {
  return join(dshHome, 'tweakeroo', 'temp-workspaces')
}

function formatStamp(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function normalizePathKey(p) {
  if (typeof p !== 'string') return ''
  const trimmed = p.trim()
  if (!trimmed) return ''
  let s = resolve(trimmed).replace(/\\/g, '/')
  while (s.length > 1 && s.endsWith('/') && !/^[a-zA-Z]:\/$/.test(s)) {
    s = s.slice(0, -1)
  }
  if (process.platform === 'win32' || /^[a-zA-Z]:(\/|$)/.test(s)) {
    s = s.toLowerCase()
  }
  return s
}

function isDirectChildOf(target, root) {
  const targetKey = normalizePathKey(target)
  const rootKey = normalizePathKey(root)
  if (!targetKey || !rootKey || targetKey === rootKey) return false
  return normalizePathKey(dirname(resolve(target))) === rootKey
}

function realpathOrNull(p) {
  try {
    return realpathSync(p)
  } catch {
    return null
  }
}

export function createTempWorkspaceService(getSettings, dshHome = join(homedir(), '.dsh')) {
  const defaultRootDir = defaultTempWorkspacesRoot(dshHome)

  function getCustomDir() {
    const raw = typeof getSettings === 'function' ? getSettings()?.tempWorkspaceDir : ''
    return typeof raw === 'string' ? raw.trim() : ''
  }

  function resolveRootDir() {
    const custom = getCustomDir()
    if (!custom) return defaultRootDir
    return isAbsolute(custom) ? custom : resolve(dshHome, custom)
  }

  function allocate() {
    const rootDir = resolveRootDir()
    mkdirSync(rootDir, { recursive: true })
    const id = `chat-${formatStamp(new Date())}-${randomBytes(2).toString('hex')}`
    const cwd = join(rootDir, id)
    mkdirSync(cwd, { recursive: true })
    return { id, cwd, rootDir }
  }

  function ensureDir(dir) {
    if (typeof dir !== 'string' || dir.trim() === '') {
      throw new Error('invalid temp workspace directory')
    }
    const target = resolve(dir.trim())
    const rootDir = resolveRootDir()
    const managedRoot = isDirectChildOf(target, rootDir)
      ? resolve(rootDir)
      : (isDirectChildOf(target, defaultRootDir) ? resolve(defaultRootDir) : null)
    if (!managedRoot) {
      throw new Error('temp workspace directory is outside managed roots')
    }
    const realRoot = realpathOrNull(managedRoot) ?? managedRoot
    if (existsSync(target)) {
      const realTarget = realpathOrNull(target)
      if (!realTarget || !isDirectChildOf(realTarget, realRoot)) {
        throw new Error('temp workspace directory is outside managed roots')
      }
      if (!statSync(realTarget).isDirectory()) {
        throw new Error('temp workspace path is not a directory')
      }
      return { id: basename(target), cwd: target, rootDir: managedRoot, existed: true, created: false }
    }
    mkdirSync(target, { recursive: true })
    return { id: basename(target), cwd: target, rootDir: managedRoot, existed: false, created: true }
  }

  function list() {
    const rootDir = resolveRootDir()
    if (!existsSync(rootDir)) return []
    const items = []
    for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const fullPath = join(rootDir, entry.name)
      try {
        const st = statSync(fullPath)
        items.push({ id: entry.name, cwd: fullPath, createdAt: st.birthtimeMs || st.mtimeMs })
      } catch {
        // Skip disappearing directory.
      }
    }
    items.sort((a, b) => b.createdAt - a.createdAt)
    return items
  }

  function info() {
    return {
      rootDir: resolveRootDir(),
      defaultRootDir,
      customDir: getCustomDir(),
      items: list(),
    }
  }

  return { defaultRootDir, resolveRootDir, allocate, ensureDir, list, info }
}
