// Only the two user-level instruction roots loaded by dsh-agent-instructions.
import { constants } from 'node:fs'
import { link, lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

const MAX_BYTES = 256 * 1024
const conflict = () => ({ ok: false, conflict: true, error: 'File changed on disk' })
// Service instances in the same Host can share the same user-level files.
const writing = new Set()

async function verifyRoot(root, allowCreate) {
  let info
  try { info = await lstat(root) } catch (error) {
    if (error.code !== 'ENOENT') throw error
    if (!allowCreate) return false
    await mkdir(root, { mode: 0o700 })
    info = await lstat(root)
  }
  if (!info.isDirectory() || info.isSymbolicLink() || relative(root, await realpath(root))) throw new Error('Invalid directory')
  return true
}

async function readDoc(path) {
  let info
  try { info = await lstat(path) } catch (error) {
    if (error.code === 'ENOENT') return { text: '', bytes: 0, revision: null }
    throw error
  }
  if (!info.isFile() || info.isSymbolicLink() || info.nlink > 1) throw new Error('Unsupported file')
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
  try {
    const current = await file.stat()
    if (!current.isFile() || current.dev !== info.dev || current.ino !== info.ino || current.size > MAX_BYTES) throw new Error('Invalid file or size')
    const bytes = await file.readFile()
    if (bytes.length > MAX_BYTES) throw new Error('File exceeds size limit')
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    return { text, bytes: bytes.length, revision: createHash('sha256').update(bytes).digest('hex'), mode: current.mode & 0o777 }
  } finally { await file.close() }
}

export function createInstructionsService({ dshHome = process.env.DSH_HOME || join(homedir(), '.dsh'), agentsHome = process.env.DSH_AGENTS_HOME || join(homedir(), '.agents') } = {}) {
  const scopes = [{ id: 'shared', root: resolve(agentsHome), names: ['AGENTS.md'] }]
  if (relative(scopes[0].root, resolve(dshHome))) scopes.push({ id: 'global', root: resolve(dshHome), names: ['AGENTS.md'] })
  async function handle(body) {
    if (body?.action === 'list') return { ok: true, scopes }
    const scope = scopes.find(s => s.id === body?.scope)
    if (!scope || !scope.names.includes(body.name)) return { ok: false, error: 'Invalid target' }
    const root = scope.root
    const path = join(root, body.name)
    try {
      if (body.action === 'read') {
        await verifyRoot(root, false)
        return { ok: true, ...await readDoc(path) }
      }
      if (body.action !== 'save' || typeof body.text !== 'string' || Buffer.byteLength(body.text) > MAX_BYTES ||
          !(body.revision === null || /^[a-f0-9]{64}$/.test(body.revision))) return { ok: false, error: 'Invalid update' }
      const key = process.platform === 'win32' ? path.toLowerCase() : path
      if (writing.has(key)) return conflict()
      writing.add(key)
      const temp = join(root, `.tweakeroo-${randomUUID()}.tmp`)
      let created = false
      try {
        if (!await verifyRoot(root, body.revision === null)) throw new Error('Missing directory')
        const previous = await readDoc(path)
        if (previous.revision !== body.revision) return conflict()
        const handle = await open(temp, 'wx', previous.mode ?? 0o600)
        created = true
        try { await handle.writeFile(body.text, 'utf8'); await handle.sync() } finally { await handle.close() }
        if (!await verifyRoot(root, false) || (await readDoc(path)).revision !== body.revision) return conflict()
        // link is no-clobber when another writer creates the destination first.
        if (body.revision === null) await link(temp, path)
        else await rename(temp, path)
        return { ok: true, revision: createHash('sha256').update(body.text).digest('hex') }
      } finally {
        if (created) await unlink(temp).catch(() => {})
        writing.delete(key)
      }
    } catch (error) {
      if (error.code === 'EEXIST') return conflict()
      return { ok: false, error: error.message }
    }
  }
  return { handle }
}
