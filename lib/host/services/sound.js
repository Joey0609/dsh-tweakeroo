// Host custom notification sound storage (~/.dsh/tweakeroo/sounds/).
// Supports uploading, listing, streaming, and deleting user audio files safely.

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'

export const MAX_SOUND_BYTES = 5 * 1024 * 1024 // 5 MB

const EXT_TO_MIME = Object.freeze({
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
})

const MIME_TO_EXT = Object.freeze({
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/webm': '.webm',
})

/**
 * Return the default directory for uploaded notification sound files.
 */
export function defaultSoundsDir(dshHome = join(homedir(), '.dsh')) {
  return join(dshHome, 'tweakeroo', 'sounds')
}

function sanitizeBaseName(raw) {
  const base = basename(String(raw || 'sound'), extname(String(raw || '')))
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  return base || 'sound'
}

/**
 * Create a file-backed service for listing, uploading, reading, and deleting notification sounds.
 */
export function createSoundService(dshHome = join(homedir(), '.dsh')) {
  const soundsDir = resolve(defaultSoundsDir(dshHome))

  function resolveManagedFile(filename) {
    if (typeof filename !== 'string' || filename.trim() === '') return null
    const clean = basename(filename.trim())
    if (clean !== filename.trim()) return null
    const ext = extname(clean).toLowerCase()
    if (!EXT_TO_MIME[ext]) return null
    const full = resolve(soundsDir, clean)
    if (!full.startsWith(soundsDir)) return null
    return { full, filename: clean, mimeType: EXT_TO_MIME[ext] }
  }

  function list() {
    if (!existsSync(soundsDir)) return []
    const items = []
    for (const entry of readdirSync(soundsDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      const ext = extname(entry.name).toLowerCase()
      const mimeType = EXT_TO_MIME[ext]
      if (!mimeType) continue
      const full = join(soundsDir, entry.name)
      try {
        const st = statSync(full)
        items.push({
          id: `custom:${entry.name}`,
          filename: entry.name,
          mimeType,
          size: st.size,
          createdAt: st.birthtimeMs || st.mtimeMs,
        })
      } catch { /* ignore */ }
    }
    items.sort((a, b) => b.createdAt - a.createdAt)
    return items
  }

  function save({ name, dataBase64, mimeType }) {
    if (typeof dataBase64 !== 'string' || dataBase64.trim() === '') {
      throw new Error('empty audio data')
    }
    const stripped = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim()
    const buf = Buffer.from(stripped, 'base64')
    if (buf.length === 0) throw new Error('empty audio buffer')
    if (buf.length > MAX_SOUND_BYTES) {
      throw new Error(`audio file exceeds ${Math.round(MAX_SOUND_BYTES / 1024 / 1024)} MB limit`)
    }

    const rawExt = extname(String(name || '')).toLowerCase()
    const ext = EXT_TO_MIME[rawExt]
      ? rawExt
      : (MIME_TO_EXT[String(mimeType || '').toLowerCase()] || '')
    if (!ext) {
      throw new Error('unsupported audio format (use mp3, wav, ogg, m4a, or webm)')
    }

    mkdirSync(soundsDir, { recursive: true })
    const stem = sanitizeBaseName(name)
    let filename = `${stem}${ext}`
    if (existsSync(join(soundsDir, filename))) {
      filename = `${stem}-${randomBytes(2).toString('hex')}${ext}`
    }
    const full = join(soundsDir, filename)
    writeFileSync(full, buf)
    return {
      id: `custom:${filename}`,
      filename,
      mimeType: EXT_TO_MIME[ext],
      size: buf.length,
      createdAt: Date.now(),
    }
  }

  function read(filename) {
    const target = resolveManagedFile(filename)
    if (!target || !existsSync(target.full)) {
      throw new Error('sound file not found')
    }
    return {
      filename: target.filename,
      mimeType: target.mimeType,
      buffer: readFileSync(target.full),
    }
  }

  function remove(filename) {
    const target = resolveManagedFile(filename)
    if (!target) {
      throw new Error('invalid sound filename')
    }
    if (existsSync(target.full)) {
      rmSync(target.full, { force: true })
    }
    return { deleted: true, filename: target.filename }
  }

  return { soundsDir, list, save, read, remove }
}
