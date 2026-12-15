// Temporary per-session workspace directory allocator.
// Defaults to ~/.dsh/tweakeroo/temp-workspaces/, or a user-specified directory.

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export function defaultTempWorkspacesRoot(dshHome = join(homedir(), '.dsh')) {
  return join(dshHome, 'tweakeroo', 'temp-workspaces')
}

function formatStamp(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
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

  return { defaultRootDir, resolveRootDir, allocate, list, info }
}
