// Persistent host settings store (~/.dsh/tweakeroo.json).

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const DEFAULT_ARCHIVE_CLEANER = Object.freeze({
  enabled: false,
  dryRun: true,
  graceHours: 24,
  intervalMinutes: 10,
})

export const VALID_TIME_CONTEXT_MODES = Object.freeze(['default', 'compact', 'remove'])

export const DEFAULT_HOST_SETTINGS = Object.freeze({
  removeTimeContext: false,
  timeContextMode: 'default',
  disabledSections: [],
  disabledContexts: [],
  customRules: [],
  disabledSkills: [],
  disabledTools: [],
  tempWorkspaceDir: '',
  autoArchiveCleaner: DEFAULT_ARCHIVE_CLEANER,
  clientPrefs: Object.freeze({}),
})

export function defaultSettingsPath() {
  return join(homedir(), '.dsh', 'tweakeroo.json')
}

function uniqueStringList(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const item of value) {
    if (typeof item === 'string' && item.trim() !== '' && !seen.has(item)) {
      seen.add(item)
      out.push(item)
    }
  }
  return out
}

function normalizeCustomRules(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const id = typeof item.id === 'string' && item.id.trim() !== '' ? item.id.trim() : ''
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const text = typeof item.text === 'string' ? item.text : ''
    if (!id || !name || seen.has(id)) continue
    seen.add(id)
    out.push({
      id,
      name,
      target: item.target === 'system' ? 'system' : 'runtime-context',
      enabled: item.enabled !== false,
      text,
    })
  }
  return out
}

function normalizeArchiveCleaner(value) {
  if (!value || typeof value !== 'object') return { ...DEFAULT_ARCHIVE_CLEANER }
  const graceHours = typeof value.graceHours === 'number' && Number.isFinite(value.graceHours) && value.graceHours >= 0
    ? Math.min(24 * 365, value.graceHours)
    : DEFAULT_ARCHIVE_CLEANER.graceHours
  const intervalMinutes = typeof value.intervalMinutes === 'number' && Number.isFinite(value.intervalMinutes) && value.intervalMinutes >= 1
    ? Math.min(24 * 60, Math.round(value.intervalMinutes))
    : DEFAULT_ARCHIVE_CLEANER.intervalMinutes
  return {
    enabled: value.enabled === true,
    dryRun: typeof value.dryRun === 'boolean' ? value.dryRun : DEFAULT_ARCHIVE_CLEANER.dryRun,
    graceHours,
    intervalMinutes,
  }
}

export function normalizeTimeContextMode(input) {
  if (!input || typeof input !== 'object') return DEFAULT_HOST_SETTINGS.timeContextMode
  if (input.timeContextMode === 'default' || input.timeContextMode === 'compact' || input.timeContextMode === 'remove') {
    return input.timeContextMode
  }
  if (typeof input.removeTimeContext === 'boolean') {
    return input.removeTimeContext ? 'remove' : 'default'
  }
  return DEFAULT_HOST_SETTINGS.timeContextMode
}

const MAX_CLIENT_PREF_KEYS = 32
const MAX_CLIENT_PREF_VALUE_LEN = 200 * 1024

/**
 * Keep only bounded string entries under the `dsh-tweakeroo:` namespace.
 */
function normalizeClientPrefs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out = {}
  let count = 0
  for (const [key, rawVal] of Object.entries(value)) {
    if (count >= MAX_CLIENT_PREF_KEYS) break
    if (typeof key !== 'string' || !key.startsWith('dsh-tweakeroo:')) continue
    if (typeof rawVal !== 'string' || rawVal.length > MAX_CLIENT_PREF_VALUE_LEN) continue
    out[key] = rawVal
    count += 1
  }
  return out
}

/**
 * Normalize raw host settings into a complete, validated configuration object.
 */
export function normalizeHostSettings(input) {
  if (!input || typeof input !== 'object') {
    return {
      removeTimeContext: DEFAULT_HOST_SETTINGS.removeTimeContext,
      timeContextMode: DEFAULT_HOST_SETTINGS.timeContextMode,
      disabledSections: [],
      disabledContexts: [],
      customRules: [],
      disabledSkills: [],
      disabledTools: [],
      tempWorkspaceDir: '',
      autoArchiveCleaner: { ...DEFAULT_ARCHIVE_CLEANER },
      clientPrefs: {},
    }
  }
  const timeContextMode = normalizeTimeContextMode(input)
  return {
/**
 * Load and normalize host settings from disk, falling back to defaults if missing or invalid.
 */
    removeTimeContext: timeContextMode === 'remove',
    timeContextMode,
    disabledSections: uniqueStringList(input.disabledSections),
    disabledContexts: uniqueStringList(input.disabledContexts),
    customRules: normalizeCustomRules(input.customRules),
    disabledSkills: uniqueStringList(input.disabledSkills),
    disabledTools: uniqueStringList(input.disabledTools),
    tempWorkspaceDir: typeof input.tempWorkspaceDir === 'string' ? input.tempWorkspaceDir.trim() : '',
    autoArchiveCleaner: normalizeArchiveCleaner(input.autoArchiveCleaner),
/**
 * Normalize and persist host settings atomically via a temporary file rename.
 */
    clientPrefs: normalizeClientPrefs(input.clientPrefs),
  }
}

export function loadHostSettings(filePath = defaultSettingsPath()) {
  try {
    const raw = readFileSync(filePath, 'utf8')
    return normalizeHostSettings(JSON.parse(raw))
  } catch {
    return normalizeHostSettings(null)
  }
}

export function saveHostSettings(settings, filePath = defaultSettingsPath()) {
  const normalized = normalizeHostSettings(settings)
  mkdirSync(dirname(filePath), { recursive: true })
  const payload = `${JSON.stringify(normalized, null, 2)}\n`
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    writeFileSync(tmpPath, payload, 'utf8')
    renameSync(tmpPath, filePath)
  } catch {
    writeFileSync(filePath, payload, 'utf8')
  }
  return normalized
}
