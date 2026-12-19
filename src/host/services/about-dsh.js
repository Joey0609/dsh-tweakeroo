// Host service for "About DSH" tab: multi-anchor DSH version & desktop runtime detection,
// npm dist-tags update check (npmmirror + npmjs fallback), cached GitHub Releases changelog
// (daily auto-refresh + manual refresh), and optional CLI npm version installation.
// Inspired by YannZhou/dsh-about (MIT License).

import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const DSH_PACKAGE_NAME = '@deepseek-ai/dsh'
export const DSH_GITHUB_REPO = 'deepseek-ai/deepseek-harness'
export const DSH_GITHUB_URL = `https://github.com/${DSH_GITHUB_REPO}`
export const DSH_RELEASES_API_URL = `https://api.github.com/repos/${DSH_GITHUB_REPO}/releases?per_page=10`
export const NPM_REGISTRY_HOSTS = Object.freeze([
  'https://registry.npmmirror.com',
  'https://registry.npmjs.org',
])
export const MAX_CACHED_RELEASES = 10

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/

export function normalizeVersionString(raw) {
  if (typeof raw !== 'string') return ''
  let s = raw.trim()
  if (!s) return ''
  s = s.replace(/^dsh-/i, '')
  if (/^\d+\.\d+\.\d+/.test(s)) return `v${s}`
  return s
}

export function stripLeadingV(raw) {
  return normalizeVersionString(raw).replace(/^v/i, '')
}

export function parseSemver(raw) {
  const clean = stripLeadingV(raw)
  const m = clean.match(SEMVER_RE)
  if (!m) return null
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
  }
}

export function prereleaseKind(raw) {
  const clean = stripLeadingV(raw)
  const dash = clean.indexOf('-')
  if (dash === -1) return 'stable'
  const head = clean.slice(dash + 1).split('.')[0].toLowerCase()
  if (head.startsWith('alpha')) return 'alpha'
  if (head.startsWith('beta')) return 'beta'
  return 'rc'
}

export function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa && !pb) return 0
  if (!pa) return -1
  if (!pb) return 1
  if (pa.major !== pb.major) return pa.major - pb.major
  if (pa.minor !== pb.minor) return pa.minor - pb.minor
  if (pa.patch !== pb.patch) return pa.patch - pb.patch
  const aPre = pa.prerelease
  const bPre = pb.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1
  const len = Math.max(aPre.length, bPre.length)
  for (let i = 0; i < len; i++) {
    if (i >= aPre.length) return -1
    if (i >= bPre.length) return 1
    const av = aPre[i]
    const bv = bPre[i]
    if (av === bv) continue
    if (typeof av === 'number' && typeof bv === 'number') return av - bv
    if (typeof av === 'number') return -1
    if (typeof bv === 'number') return 1
    return String(av).localeCompare(String(bv))
  }
  return 0
}

function newestVersionOf(candidates) {
  let best = ''
  for (const item of candidates) {
    if (typeof item !== 'string' || !parseSemver(item)) continue
    const norm = normalizeVersionString(item)
    if (!best || compareSemver(norm, best) > 0) best = norm
  }
  return best
}

function readPackageVersion(pkgPath, expectedName) {
  try {
    if (!pkgPath || !existsSync(pkgPath)) return ''
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8'))
    if (expectedName && parsed?.name !== expectedName) return ''
    return typeof parsed?.version === 'string' ? parsed.version.trim() : ''
  } catch {
    return ''
  }
}

function packageRootFromEntry(entry, spec) {
  if (!entry || typeof entry !== 'string') return ''
  try {
    let dir = dirname(realpathSync(entry))
    for (let i = 0; i < 12; i++) {
      const v = readPackageVersion(join(dir, 'package.json'), spec)
      if (v) return dir
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  } catch { /* ignore */ }
  return ''
}

function resolveDshPackageRoot(dshHome) {
  const rootHome = typeof dshHome === 'string' && dshHome.trim()
    ? dshHome.trim()
    : (process.env.DSH_HOME || join(homedir(), '.dsh'))

  // 1. Running entry point (authoritative for both CLI & Electron)
  if (typeof process !== 'undefined' && process.argv?.[1]) {
    const fromArgv = packageRootFromEntry(process.argv[1], DSH_PACKAGE_NAME)
    if (fromArgv) return fromArgv
  }

  // 2. Module graph resolution
  const reqCandidates = []
  try { reqCandidates.push(createRequire(import.meta.url)) } catch { /* ignore */ }
  try {
    if (typeof process !== 'undefined' && process.argv?.[1]) {
      reqCandidates.push(createRequire(resolve(process.argv[1])))
    }
  } catch { /* ignore */ }

  for (const req of reqCandidates) {
    for (const spec of [DSH_PACKAGE_NAME, '@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']) {
      try {
        const resolved = req.resolve(`${spec}/package.json`)
        const dir = dirname(resolved)
        if (readPackageVersion(resolved)) return dir
      } catch { /* try next */ }
    }
  }

  // 3. Electron desktop app.asar paths
  if (typeof process !== 'undefined' && typeof process.resourcesPath === 'string' && process.resourcesPath) {
    const asarDirs = [
      join(process.resourcesPath, 'app.asar', 'dsh'),
      join(process.resourcesPath, 'app.asar', 'node_modules', '@deepseek-ai', 'dsh'),
      join(process.resourcesPath, 'app.asar', 'node_modules', '@deepseek-ai', 'dsh-base'),
      join(process.resourcesPath, 'app.asar'),
      join(process.resourcesPath, 'app.asar.unpacked', 'dsh'),
    ]
    for (const dir of asarDirs) {
      if (readPackageVersion(join(dir, 'package.json'))) return dir
    }
  }

  // 4. Profile & global node_modules probe (Windows %APPDATA%\npm + Unix prefixes)
  const moduleDirs = [
    join(rootHome, 'profiles', 'desktop', 'node_modules'),
    join(rootHome, 'profiles', 'web', 'node_modules'),
    join(rootHome, 'profiles', 'node_modules'),
    join(rootHome, 'node_modules'),
  ]
  try {
    for (const name of readdirSync(join(rootHome, 'profiles'))) {
      moduleDirs.push(join(rootHome, 'profiles', name, 'node_modules'))
    }
  } catch { /* ignore */ }
  if (typeof process !== 'undefined') {
    if (process.env?.APPDATA) moduleDirs.push(join(process.env.APPDATA, 'npm', 'node_modules'))
    if (process.execPath) {
      moduleDirs.push(resolve(dirname(process.execPath), '../lib/node_modules'))
      moduleDirs.push(join(dirname(process.execPath), 'node_modules'))
    }
  }
  moduleDirs.push(join(homedir(), '.npm-global', 'lib', 'node_modules'))

  for (const dir of moduleDirs) {
    const candidate = join(dir, '@deepseek-ai', 'dsh')
    if (readPackageVersion(join(candidate, 'package.json'), DSH_PACKAGE_NAME)) {
      return candidate
    }
  }
  return ''
}
/**
 * Resolve the installed `@deepseek-ai/dsh` version from package metadata or `DSH_VERSION`.
 */

export function detectCurrentDshVersion(dshHome) {
  const root = resolveDshPackageRoot(dshHome)
  if (root) {
    const v = readPackageVersion(join(root, 'package.json'))
    if (v) return normalizeVersionString(v)
  }
  if (typeof process !== 'undefined' && typeof process.env?.DSH_VERSION === 'string' && process.env.DSH_VERSION.trim()) {
    return normalizeVersionString(process.env.DSH_VERSION)
  }
  return ''
}

export function detectDesktopManaged(ctx, dshHome) {
  const electron = typeof process !== 'undefined' && typeof process.versions?.electron === 'string' && process.versions.electron !== ''
  if (!electron) return false
  let profile = null
  try { profile = ctx?.get?.('profileContext') ?? null } catch { /* ignore */ }
  if (profile?.name === 'desktop') return true
  if (profile && typeof profile === 'object' && profile.packageManager != null) return true
  const root = resolveDshPackageRoot(dshHome)
  if (root && /(?:^|[\\/])[^\\/]+\.asar(?:\.unpacked)?(?:[\\/]|$)/i.test(root)) return true
  return true
}

export function normalizeReleaseEntry(raw) {
  if (!raw || typeof raw !== 'object') return null
  const tag = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : (typeof raw.tag === 'string' ? raw.tag.trim() : '')
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : ''
  const version = normalizeVersionString(rawName || tag)
  if (!version) return null
  const publishedAt = typeof raw.published_at === 'string'
    ? raw.published_at
    : (typeof raw.publishedAt === 'string' ? raw.publishedAt : '')
  const date = publishedAt ? publishedAt.slice(0, 10) : ''
  const url = typeof raw.html_url === 'string'
    ? raw.html_url
    : (typeof raw.url === 'string' ? raw.url : `${DSH_GITHUB_URL}/releases/tag/${encodeURIComponent(tag || version)}`)
  const body = typeof raw.body === 'string' ? raw.body : ''
  const kind = prereleaseKind(version)
  const prerelease = raw.prerelease === true || kind !== 'stable'
  return {
    tag: tag || version,
    version,
    prerelease,
    prereleaseKind: kind,
    publishedAt,
    date,
    url,
    body,
  }
}

function localDateStamp(nowFn) {
  const d = typeof nowFn === 'function' ? new Date(nowFn()) : new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function createAboutDshService({
  ctx,
  dshHome,
  fetchFn,
  now,
  currentVersionOverride,
  platformOverride,
  archOverride,
  isDesktopOverride,
  execInstallFn,
} = {}) {
  const rootHome = typeof dshHome === 'string' && dshHome.trim() !== ''
    ? dshHome.trim()
    : (process.env.DSH_HOME || join(homedir(), '.dsh'))
  const cachePath = join(rootHome, 'tweakeroo', 'dsh-releases-cache.json')

  function readCache() {
    try {
      if (!existsSync(cachePath)) return null
      const parsed = JSON.parse(readFileSync(cachePath, 'utf8'))
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.releases)) return null
      return {
        fetchedDate: typeof parsed.fetchedDate === 'string' ? parsed.fetchedDate : '',
        fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : '',
        releases: parsed.releases.map(normalizeReleaseEntry).filter(Boolean).slice(0, MAX_CACHED_RELEASES),
      }
    } catch {
      return null
    }
  }

  function writeCache(releases) {
    try {
      mkdirSync(dirname(cachePath), { recursive: true })
      const payload = {
        fetchedDate: localDateStamp(now),
        fetchedAt: (typeof now === 'function' ? new Date(now()) : new Date()).toISOString(),
        releases: releases.slice(0, MAX_CACHED_RELEASES),
      }
      writeFileSync(cachePath, JSON.stringify(payload, null, 2), 'utf8')
      return payload
    } catch {
      return {
        fetchedDate: localDateStamp(now),
        fetchedAt: new Date().toISOString(),
        releases: releases.slice(0, MAX_CACHED_RELEASES),
      }
    }
  }

  function getRuntimeInfo() {
    const version = typeof currentVersionOverride === 'string' && currentVersionOverride.trim()
      ? normalizeVersionString(currentVersionOverride)
      : detectCurrentDshVersion(rootHome)
    const platform = typeof platformOverride === 'string' && platformOverride
      ? platformOverride
      : (typeof process !== 'undefined' ? process.platform : 'unknown')
    const arch = typeof archOverride === 'string' && archOverride
      ? archOverride
      : (typeof process !== 'undefined' ? process.arch : 'unknown')
    const isDesktop = typeof isDesktopOverride === 'boolean'
      ? isDesktopOverride
      : detectDesktopManaged(ctx, rootHome)
    return {
      version: version || 'unknown',
      platform,
      arch,
      platformLabel: `${platform} ${arch}`,
      repo: DSH_GITHUB_REPO,
      repoUrl: DSH_GITHUB_URL,
      isDesktop,
      desktopManaged: isDesktop,
    }
  }

  function resolveFetcher() {
    return typeof fetchFn === 'function'
      ? fetchFn
      : (typeof fetch === 'function' ? fetch : null)
  }

  async function fetchReleasesFromGithub() {
    const fetcher = resolveFetcher()
    if (!fetcher) throw new Error('Fetch API is unavailable')

    const token = (typeof process !== 'undefined' && (process.env?.GITHUB_TOKEN || process.env?.GH_TOKEN)) || ''
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null
    try {
      const res = await fetcher(DSH_RELEASES_API_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'dsh-tweakeroo',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(controller ? { signal: controller.signal } : {}),
      })
      if (!res || !res.ok) {
        const status = res?.status ?? 'unknown'
        throw new Error(`GitHub API HTTP ${status}`)
      }
      const list = await res.json()
      if (!Array.isArray(list)) {
        throw new Error('Unexpected GitHub releases response')
      }
      const normalized = list
        .filter((item) => item && item.draft !== true)
        .map(normalizeReleaseEntry)
        .filter(Boolean)
        .slice(0, MAX_CACHED_RELEASES)
      return writeCache(normalized)
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  async function fetchNpmDistTags() {
    const fetcher = resolveFetcher()
    if (!fetcher) return null
    for (const host of NPM_REGISTRY_HOSTS) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      const timer = controller ? setTimeout(() => controller.abort(), 8000) : null
      try {
        const res = await fetcher(`${host}/-/package/${DSH_PACKAGE_NAME}/dist-tags`, {
          headers: { Accept: 'application/json' },
          ...(controller ? { signal: controller.signal } : {}),
        })
        if (!res || !res.ok) continue
        const tags = await res.json()
        if (tags && typeof tags === 'object') {
          return {
            registry: host,
            latest: typeof tags.latest === 'string' ? normalizeVersionString(tags.latest) : '',
            next: typeof tags.next === 'string' ? normalizeVersionString(tags.next) : '',
            all: Object.values(tags).filter((v) => typeof v === 'string').map(normalizeVersionString),
          }
        }
      } catch {
        // Try next registry host
      } finally {
        if (timer) clearTimeout(timer)
      }
    }
    return null
  }

  function buildResponse(cache, { error = '', npmTags = null } = {}) {
    const info = getRuntimeInfo()
    const releases = Array.isArray(cache?.releases) ? cache.releases : []
    const githubLatest = releases[0]?.version || ''

    // Desktop-managed builds follow official RC/stable channels (latest/next); CLI considers all dist-tags.
    const npmCandidates = npmTags
      ? (info.desktopManaged
        ? [npmTags.latest, npmTags.next]
        : [npmTags.latest, npmTags.next, ...(npmTags.all || [])])
      : []
    const npmNewest = newestVersionOf(npmCandidates)
    const officialReleases = info.desktopManaged
      ? releases.filter((r) => r.prereleaseKind !== 'alpha')
      : releases
    const targetVersion = npmNewest || officialReleases[0]?.version || githubLatest
    const hasUpdate = Boolean(
      targetVersion
      && info.version !== 'unknown'
      && compareSemver(targetVersion, info.version) > 0,
    )
    const aheadOfNpm = Boolean(
      githubLatest
      && npmNewest
      && compareSemver(githubLatest, npmNewest) > 0,
    )
    return {
      ...info,
      latestVersion: targetVersion,
      npmLatest: npmTags?.latest || '',
      npmNext: npmTags?.next || '',
      npmNewest,
      githubLatest,
      aheadOfNpm,
      hasUpdate,
      fetchedAt: cache?.fetchedAt || '',
      releases,
      error,
    }
  }

  async function getAboutInfo({ forceRefresh = false, includeNpm = false } = {}) {
    const today = localDateStamp(now)
    const cached = readCache()
    let activeCache = cached
    let error = ''

    const shouldFetchGithub = forceRefresh || !cached || cached.fetchedDate !== today || cached.releases.length === 0
    const [ghResult, npmResult] = await Promise.allSettled([
      shouldFetchGithub ? fetchReleasesFromGithub() : Promise.resolve(cached),
      includeNpm ? fetchNpmDistTags() : Promise.resolve(null),
    ])

    if (ghResult.status === 'fulfilled') {
      activeCache = ghResult.value
    } else {
      error = ghResult.reason instanceof Error ? ghResult.reason.message : String(ghResult.reason)
    }

    const npmTags = npmResult.status === 'fulfilled' ? npmResult.value : null
    return buildResponse(activeCache, { error, npmTags })
  }

  async function installVersion(rawVersion) {
    const clean = stripLeadingV(rawVersion)
    if (!SEMVER_RE.test(clean)) {
      throw new Error('Invalid version format')
    }
    const info = getRuntimeInfo()
    if (info.desktopManaged) {
      return {
        installed: false,
        requiresManualDownload: true,
        version: `v${clean}`,
        command: `npm i -g ${DSH_PACKAGE_NAME}@${clean}`,
        releaseUrl: `${DSH_GITHUB_URL}/releases`,
      }
    }
    if (typeof execInstallFn === 'function') {
      const res = await execInstallFn(clean)
      return { installed: true, version: `v${clean}`, output: String(res || '') }
    }
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    const output = await new Promise((resolvePromise, rejectPromise) => {
      execFile(
        npmBin,
        ['install', '-g', `${DSH_PACKAGE_NAME}@${clean}`],
        { timeout: 180000, windowsHide: true },
        (err, stdout, stderr) => {
          if (err) {
            rejectPromise(new Error((stderr || stdout || err.message || 'npm install failed').trim()))
            return
          }
          resolvePromise(String(stdout || '').trim())
        },
      )
    })
    return { installed: true, version: `v${clean}`, output }
  }

  return {
    cachePath,
    getRuntimeInfo,
    getAboutInfo,
    installVersion,
  }
}
