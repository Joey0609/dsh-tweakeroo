import test from 'node:test'
import assert from 'node:assert/strict'
import { loadClientModule } from './helpers.mjs'

function makeMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
  }
}

test('matchComposerEasterEgg matches swarm it, zerg it, and megacook with word boundaries', () => {
  const mod = loadClientModule()
  const { matchComposerEasterEgg } = mod

  assert.deepEqual(matchComposerEasterEgg('swarm it'), { effect: 'swarm', text: 'swarm it', start: 0, end: 8 })
  assert.deepEqual(matchComposerEasterEgg('please SWARM\u00a0IT'), { effect: 'swarm', text: 'SWARM\u00a0IT', start: 7, end: 15 })
  assert.deepEqual(matchComposerEasterEgg('lets zerg it'), { effect: 'zerg', text: 'zerg it', start: 5, end: 12 })
  assert.deepEqual(matchComposerEasterEgg('(MegaCook'), { effect: 'megacook', text: 'MegaCook', start: 1, end: 9 })

  // Word boundary & trailing text checks
  assert.equal(matchComposerEasterEgg('aswarm it'), null)
  assert.equal(matchComposerEasterEgg('supermegacook'), null)
  assert.equal(matchComposerEasterEgg('swarm it!'), null)
  assert.equal(matchComposerEasterEgg('swarm  it'), null)
  assert.equal(matchComposerEasterEgg(''), null)
})

test('installComposerEasterEggs defaults OFF and registers conversation.input.overlay only when enabled', () => {
  const mod = loadClientModule()
  const storage = makeMemoryStorage()
  const store = mod.createSettingsStore(storage)
  assert.equal(store.getSnapshot().composerEasterEggs, false)

  const registered = new Map()
  let injectCalls = 0
  const ctx = {
    slots: {
      inject(name, factory) {
        injectCalls++
        return factory()
      },
      register(meta, comp) {
        registered.set(meta.id, { meta, comp })
        return () => { registered.delete(meta.id) }
      },
    },
  }

  const dispose = mod.installComposerEasterEggs(ctx, store)
  assert.equal(registered.size, 0)
  assert.equal(injectCalls, 0)

  store.setSetting('composerEasterEggs', true)
  assert.equal(registered.has('tweakeroo-easter-eggs'), true)
  assert.equal(registered.get('tweakeroo-easter-eggs').meta.name, 'conversation.input.overlay')

  store.setSetting('composerEasterEggs', false)
  assert.equal(registered.size, 0)

  store.setSetting('composerEasterEggs', true)
  assert.equal(registered.size, 1)
  dispose()
  assert.equal(registered.size, 0)
  store.dispose()
})
