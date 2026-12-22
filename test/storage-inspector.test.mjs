import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, rmdir, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorageInspectorService } from '../src/host/services/storage-inspector.js'

test('open-home accepts only the host directory and reports launcher errors', async t => {
  const dshHome = await mkdtemp(join(tmpdir(), 'home & 目录-'))
  t.after(() => rm(dshHome, { recursive: true, force: true }))
  const calls = []
  const svc = createStorageInspectorService({ dshHome, getWorkspaces: async () => [], openHome: async root => {
    calls.push(root)
    if (calls.length > 1) throw Object.assign(new Error(), { code: 'EACCES' })
  } })
  const request = { action: 'open-home' }
  assert.equal((await svc.handle({ ...request, path: tmpdir() })).ok, false)
  assert.equal((await svc.handle(request)).opened, true)
  assert.deepEqual(calls, [dshHome])
  assert.equal((await svc.handle(request)).code, 'EACCES')
  await rmdir(dshHome)
  assert.equal((await svc.handle(request)).error, 'home_unavailable')
  assert.equal(calls.length, 2)
})

test('storage inspector follows DSH compressed session and projection-cache layout', async () => {
  const base = await mkdtemp(join(tmpdir(), 'storage-inspector-'))
  const home = join(base, 'home')
  const project = join(base, 'project')
  const sessionDir = join(home, 'sessions', '--F-project--', 'chat-1')
  const projectionDir = join(home, 'storages', 'session_projcache', 'sessions')
  await mkdir(sessionDir, { recursive: true })
  await mkdir(projectionDir, { recursive: true })
  await mkdir(join(home, 'attachments'), { recursive: true })
  await mkdir(join(project, 'src'), { recursive: true })
  const sessionLog = join(sessionDir, 'session.v3.jsonl.zstd')
  const sourceFile = join(project, 'src', 'index.js')
  await writeFile(sessionLog, '1234567')
  await writeFile(join(sessionDir, 'metadata.json'), 'meta')
  await writeFile(join(projectionDir, 'chat-1.json'), 'checkpoint')
  await writeFile(join(home, 'attachments', 'file.bin'), '12345')
  await writeFile(sourceFile, 'code')
  const service = createStorageInspectorService({ dshHome: home, getWorkspaces: async () => [{ id: 'project-1', name: 'Project', root: project }] })
  try {
    const listing = await service.handle({ action: 'list' })
    assert.deepEqual(listing, { ok: true, workspaceOptions: [{ id: 'project-1', name: 'Project' }] })
    const frames = []
    const result = await service.handle({ action: 'scan', workspaceId: 'project-1' }, undefined, p => frames.push(p))
    assert.deepEqual([...new Set(frames.map(p => p.phase))], [1, 2])
    assert.equal(frames[0].files, 0)
    assert.equal(frames.find(p => p.phase === 2).totalBytes, 26)
    assert.equal(frames.at(-1).totalBytes, 30)
    assert.equal(frames[0].dshHome.totals.sessions, 0)
    assert.equal(frames.find(p => p.phase === 2).workspace.totals.source, 0)
    assert.deepEqual(frames.at(-1).dshHome.totals, result.dshHome.totals)
    assert.deepEqual(frames.at(-1).workspace.totals, result.workspace.totals)
    assert.ok(frames.every(p => !p.dshHome.largest && !p.dshHome.sessions && !p.workspace?.largest))
    assert.equal(frames.at(-1).files, 5)
    assert.equal(frames.at(-1).directories, result.dshHome.directories + result.workspace.directories)
    assert.ok(frames.every((p, i) => p.phases === 2 && (!i || p.files >= frames[i - 1].files)))
    assert.equal(result.workspace.largest[0].fullPath, sourceFile)
    assert.equal(result.workspace.largest[0].path, join('src', 'index.js'))
    assert.ok(result.dshHome.largest.some(item => item.fullPath === sessionLog))
    assert.equal(result.ok, true)
    assert.equal(result.incomplete, false)
    assert.equal(result.dshHome.totals.sessions, 11)
    assert.equal(result.dshHome.totals.attachments, 5)
    assert.equal(result.dshHome.totals.projectionCache, 10)
    assert.equal(result.dshHome.totalBytes, 26)
    assert.equal(result.dshHome.sessions[0].logBytes, 7)
    assert.equal(result.dshHome.sessions[0].projectionBytes, 10)
    assert.equal(result.dshHome.sessions[0].files, 2)
    assert.equal(result.workspace.name, 'Project')
    assert.equal(result.workspace.totals.source, 4)
    assert.equal(result.workspaceOptions[0].id, 'project-1')
    assert.deepEqual(await readFile(sessionLog, 'utf8'), '1234567')
    assert.deepEqual(await readFile(sourceFile, 'utf8'), 'code')
  } finally { await rm(base, { recursive: true, force: true }) }
})

test('storage inspector only scans registered roots and skips symlinks', async () => {
  const base = await mkdtemp(join(tmpdir(), 'storage-inspector-links-'))
  const home = join(base, 'home')
  const project = join(base, 'project')
  await mkdir(home); await mkdir(project)
  await writeFile(join(project, 'code.js'), 'secret')
  await symlink(project, join(home, 'project-link'), 'junction')
  const service = createStorageInspectorService({ dshHome: home, getWorkspaces: async () => [{ id: 'w', root: project }] })
  try {
    const denied = await service.handle({ action: 'scan', workspaceId: project })
    assert.equal(denied.error, 'workspace_not_registered')
    const result = await service.handle({ action: 'scan' })
    assert.equal(result.dshHome.files, 0)
    assert.deepEqual(result.dshHome.largest, [])
    assert.equal(result.dshHome.incomplete, false)
    assert.deepEqual(result.dshHome.reasons, { links: 1 })
    assert.equal(result.dshHome.skipped, 1)
  } finally { await rm(base, { recursive: true, force: true }) }
})

test('last scan survives restart, failed and cancelled scans; a new scan replaces it without counting its snapshot', async t => {
  const base = await mkdtemp(join(tmpdir(), 'storage-snapshot-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const home = join(base, 'home'), project = join(base, 'project')
  await mkdir(home); await mkdir(project)
  await writeFile(join(home, 'example.txt'), '1234')
  await writeFile(join(project, '工作区文件.log'), 'first')
  let roots = [{ id: 'w', root: project, name: 'Project' }]
  const create = () => createStorageInspectorService({ dshHome: home, getWorkspaces: () => roots })
  const first = create()
  const report = await first.handle({ action: 'scan', workspaceId: 'w' })
  assert.equal(report.dshHome.fullPath, home)
  assert.equal(report.workspace.fullPath, project)
  assert.equal(report.saved, true)
  first.dispose()
  const service = create()
  const restore = async () => (await service.handle({ action: 'list' })).lastScan
  assert.equal((await restore()).dshHome.fullPath, home)
  assert.deepEqual((await restore()).workspace, report.workspace)
  await writeFile(join(home, 'example.txt'), '123456')
  const controller = new AbortController()
  await assert.rejects(service.handle({ action: 'scan' }, controller.signal, () => controller.abort()), { name: 'AbortError' })
  assert.equal((await restore()).dshHome.totalBytes, 4)
  roots = [{ id: 'w', root: join(base, 'gone') }]
  assert.equal((await restore()).workspace, null)
  assert.equal((await service.handle({ action: 'scan', workspaceId: 'w' })).error, 'workspace_unavailable')
  roots = [{ id: 'w', root: project }]
  assert.equal((await restore()).workspace.totalBytes, 5)
  assert.equal((await restore()).scannedAt, report.scannedAt)
  const next = await service.handle({ action: 'scan' })
  assert.equal(next.dshHome.totalBytes, 6)
  assert.equal(next.dshHome.files, 1)
  assert.equal((await restore()).workspace, null)
  assert.deepEqual((await restore()).dshHome, next.dshHome)
  const path = join(home, 'tweakeroo-storage-v1.json')
  const saved = JSON.parse(await readFile(path, 'utf8'))
  assert.equal(saved.dshHome.largest[0].fullPath, undefined)
  saved.dshHome.largest[0].path = join('..', 'outside')
  await writeFile(path, JSON.stringify(saved))
  assert.equal(await restore(), undefined)
  await writeFile(path, '{')
  assert.equal(await restore(), undefined)
})

test('depth limit reports the precise reason separately from ordinary skips', async t => {
  const base = await mkdtemp(join(tmpdir(), 'storage-depth-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  await mkdir(join(base, ...Array(25).fill('d')), { recursive: true })
  const service = createStorageInspectorService({ dshHome: base, getWorkspaces: () => [] })
  const result = await service.handle({ action: 'scan' })
  assert.equal(result.incomplete, true)
  assert.deepEqual(result.dshHome.reasons, { depth: 1 })
  assert.equal(result.dshHome.skipped, 1)
})

test('a blocked snapshot destination never discards the current report or follows a junction', async t => {
  const base = await mkdtemp(join(tmpdir(), 'storage-nosave-'))
  const home = join(base, 'home'), outside = join(base, 'outside')
  const destination = join(home, 'tweakeroo-storage-v1.json')
  t.after(async () => {
    // Unlink first: removing the target first can leave a dangling junction on Windows.
    const removeLink = process.platform === 'win32' ? rmdir : unlink
    await removeLink(destination).catch(error => { if (error.code !== 'ENOENT') throw error })
    await rm(base, { recursive: true, force: true })
  })
  await mkdir(home); await mkdir(outside)
  await writeFile(join(home, 'example.txt'), '1234')
  await symlink(outside, destination, 'junction')
  const service = createStorageInspectorService({ dshHome: home, getWorkspaces: () => [] })
  const result = await service.handle({ action: 'scan' })
  assert.equal(result.saved, false)
  assert.equal(result.dshHome.totalBytes, 4)
  assert.equal((await service.handle({ action: 'list' })).lastScan, undefined)
})

test('storage inspector prevents overlapping requests', async () => {
  const base = await mkdtemp(join(tmpdir(), 'storage-inspector-busy-'))
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const service = createStorageInspectorService({ dshHome: base, getWorkspaces: async () => { await gate; return [] } })
  try {
    const pending = service.handle({ action: 'scan' })
    await Promise.resolve()
    assert.deepEqual(await service.handle({ action: 'scan' }), { ok: false, error: 'scan_in_progress' })
    release()
    assert.equal((await pending).ok, true)
  } finally { release(); await rm(base, { recursive: true, force: true }) }
})

test('storage inspector respects abort signal', async () => {
  const base = await mkdtemp(join(tmpdir(), 'storage-inspector-abort-'))
  const controller = new AbortController()
  controller.abort()
  const service = createStorageInspectorService({ dshHome: base, getWorkspaces: async () => [] })
  try { await assert.rejects(service.handle({ action: 'scan' }, controller.signal), { name: 'AbortError' }) }
  finally { await rm(base, { recursive: true, force: true }) }
})

test('storage inspector stops when cancelled during a large directory walk', async () => {
  const base = await mkdtemp(join(tmpdir(), 'storage-inspector-cancel-'))
  await mkdir(join(base, 'sessions'), { recursive: true })
  await Promise.all(Array.from({ length: 400 }, (_, index) => writeFile(join(base, 'sessions', `item-${index}.json`), 'x')))
  const controller = new AbortController()
  const service = createStorageInspectorService({ dshHome: base, getWorkspaces: async () => [] })
  const timer = setTimeout(() => controller.abort(), 0)
  try { await assert.rejects(service.handle({ action: 'scan' }, controller.signal), { name: 'AbortError' }) }
  finally { clearTimeout(timer); await rm(base, { recursive: true, force: true }) }
})
