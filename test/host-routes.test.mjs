import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { apply, SETTINGS_ROUTE } from '../lib/index.js'
import { CONTEXT_WEIGHTS_ROUTE } from '../src/host/services/context-weights.js'

test('Host keeps context and archive access without intercepting native sidebar search', async t => {
  const home = await mkdtemp(join(tmpdir(), 'twk-host-routes-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const settingsPath = join(home, 'settings.json')
  const key = 'dsh-tweakeroo:settings'
  const saved = JSON.stringify({ sessionSearch: { enabled: true }, sessionFind: true })
  await writeFile(settingsPath, JSON.stringify({ clientPrefs: { [key]: saved } }))
  const routes = new Map(), injections = new Set(), cleanups = []
  const webServer = { register(r) { routes.set(r.path, r); return () => routes.delete(r.path) } }
  const ctx = {
    effect: fn => cleanups.push(fn()),
    inject(keys, fn) {
      for (const key of keys) injections.add(key)
      if (keys.includes('webServer')) cleanups.push(fn({ webServer }))
    },
  }
  try {
    apply(ctx, { dshHome: home, settingsPath })
    for (const name of ['sessionQuery', 'tokenMeter', 'compaction', 'sessionPersistence']) {
      assert.ok(injections.has(name), name)
    }
    assert.ok(routes.has(CONTEXT_WEIGHTS_ROUTE))
    assert.ok(routes.has('/plugins/tweakeroo/archive-delete'))
    assert.ok(!routes.has('/plugins/tweakeroo/session-search'))
    let payload
    await routes.get(SETTINGS_ROUTE).handler({ method: 'GET' }, {
      writeHead(status) { assert.equal(status, 200) }, end(body) { payload = JSON.parse(body) },
    })
    assert.equal(payload.capabilities?.sessionSearch, undefined)
    assert.equal(payload.settings.clientPrefs[key], saved)
  } finally {
    for (const fn of cleanups.reverse()) if (typeof fn === 'function') fn()
  }
  assert.equal(routes.size, 0)
})
