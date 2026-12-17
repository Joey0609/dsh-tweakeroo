import test from 'node:test'
import assert from 'node:assert/strict'
import { link, mkdtemp, mkdir, readFile, rm, symlink, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInstructionsService } from '../src/host/services/instructions.js'
import { instructionPreview } from '../src/client/ui/tabs/InstructionsTab.js'
import { createFakeReact } from './helpers.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(), 'tweakeroo-instructions-'))
  const home = join(base, 'dsh')
  const workspace = join(base, 'workspace')
  await mkdir(home); await mkdir(workspace)
  t.after(() => rm(base, { recursive: true, force: true }))
  const service = createInstructionsService({ dshHome: home, agentsHome: join(base, '.agents'), getWorkspaces: async () => [{ id: 'w1', name: 'Demo', root: workspace }] })
  const request = (action, options = {}) => service.handle({ scope: 'global', name: 'AGENTS.md', action, ...options })
  return { base, home, workspace, request }
}

test('opening an absent instruction file does not create it or its parent', async t => {
  const { base, request } = await fixture(t)
  const { scopes } = await request('list')
  assert.deepEqual(scopes.map(s => [s.id, s.names]), [['shared', ['AGENTS.md']], ['global', ['AGENTS.md']]])
  assert.equal(scopes[0].root, join(base, '.agents'))
  assert.equal((await request('read', { scope: 'shared' })).revision, null)
  assert.deepEqual((await readdir(base)).sort(), ['dsh', 'workspace'])
  const result = await request('save', { scope: 'shared', revision: null, text: '# global' })
  assert.equal(result.ok, true)
  assert.equal((await request('read', { scope: 'shared' })).revision, result.revision)
})

test('reject stale content, deleted targets, and concurrent updates; preserve original bytes', async t => {
  const { home, request } = await fixture(t)
  const path = join(home, 'AGENTS.md')
  await writeFile(path, '\ufeff# old\r\n')
  const doc = await request('read')
  assert.equal(doc.text, '\ufeff# old\r\n')
  assert.equal(doc.bytes, 10)
  const results = await Promise.all(['a', 'b'].map(text => request('save', { text, revision: doc.revision })))
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.equal(results.filter(r => r.conflict).length, 1)
  assert.equal((await request('save', { text: 'stale', revision: doc.revision })).conflict, true)
  assert.equal((await request('save', { text: 'new', revision: null })).conflict, true)
  assert.deepEqual(await readdir(home), ['AGENTS.md'])
  const { revision } = await request('read')
  await rm(path)
  assert.equal((await request('save', { text: 'deleted', revision })).conflict, true)
})

test('two Host services editing the same instructions cannot both save the same revision', async t => {
  const { base, home, request } = await fixture(t)
  const other = createInstructionsService({ dshHome: home, agentsHome: join(base, '.agents') })
  await writeFile(join(home, 'AGENTS.md'), 'initial')
  const { revision } = await request('read')
  const results = await Promise.all([
    request('save', { text: 'first', revision }),
    other.handle({ scope: 'global', name: 'AGENTS.md', action: 'save', text: 'second', revision }),
  ])
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.equal(results.filter(r => r.conflict).length, 1)
  assert.equal((await request('read')).revision, results.find(r => r.ok).revision)
})

test('exclude registered workspaces and non-AGENTS files, enforce byte limits and revision', async t => {
  const { request, workspace, home } = await fixture(t)
  for (const options of [{ scope: 'workspace:w1' }, { name: '../AGENTS.md' }, { scope: workspace }, { scope: 'global', name: 'CLAUDE.md' }, { scope: 'shared', name: 'AGENTS.local.md' }]) {
    assert.equal((await request('read', options)).ok, false)
    assert.equal((await request('save', { text: 'ok', revision: null, ...options })).ok, false)
  }
  assert.equal((await request('save', { text: '大'.repeat(90000), revision: null })).ok, false)
  assert.equal((await request('save', { text: 'ok' })).ok, false)
  assert.deepEqual(await readdir(home), [])
  assert.deepEqual(await readdir(workspace), [])
})

for (const [kind, createLink] of [['symlink', symlink], ['hard link', link]]) {
  test(`reject instruction targets with a ${kind} without modifying them`, async t => {
    const { base, home, request } = await fixture(t)
    const outside = join(base, 'outside.md')
    await writeFile(outside, 'secret')
    try { await createLink(outside, join(home, 'AGENTS.md')) } catch (error) {
      if (process.platform === 'win32' && createLink === symlink && error.code === 'EPERM') {
        return t.skip('Creating file symlinks requires Windows Developer Mode or symlink privileges')
      }
      throw error
    }
    assert.equal((await request('read')).ok, false)
    assert.equal((await request('save', { revision: null, text: 'changed' })).ok, false)
    assert.equal(await readFile(outside, 'utf8'), 'secret')
  })
}

test('preview handles headings, code and untrusted markup as React text', () => {
  const nodes = instructionPreview(createFakeReact(), '# Demo\n- **One**\n```js\n<script>\n```\n<img src=x>')
  assert.equal(nodes[0].props.style.fontWeight, 600)
  assert.equal(nodes[1].children[1][0].type, 'strong')
  assert.equal(nodes[2].type, 'pre')
  assert.equal(nodes[3].children[1][0], '<img src=x>')
})
