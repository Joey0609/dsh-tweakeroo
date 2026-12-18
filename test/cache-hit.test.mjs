import assert from 'node:assert/strict'
import test from 'node:test'
import { preciseCachePercent, createPreciseUsagePill, installCacheHitPrecision } from '../src/client/features/composer/cache-hit.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { createMemoryStorage } from './helpers.mjs'

const usage = { uncachedInputTokens: 200, cacheReadTokens: 9635, cacheWriteTokens: 165, outputTokens: 90000 }
const R = {
  cloneElement(node, props, ...children) {
    return { ...node, props: { ...node.props, ...props, children: children.length === 1 ? children[0] : children } }
  },
}

test('cache rate uses all three input buckets and exact rounding without counting output', () => {
  assert.equal(preciseCachePercent(usage), '96.35')
  const rate = (read, miss) => preciseCachePercent({ cacheReadTokens: read, uncachedInputTokens: miss, cacheWriteTokens: 0 })
  assert.equal(rate(0, 4), '0.00')
  assert.equal(rate(1, 2), '33.33')
  assert.equal(rate(1, 31), '3.13')
  assert.equal(rate(100000, 1), '99.99')
  assert.equal(rate(1, 0), '100.00')
  assert.equal(rate(0, 0), null)
  assert.equal(rate(-1, 3), null)
  assert.equal(preciseCachePercent(undefined), null)
  assert.equal(preciseCachePercent({ cacheReadTokens: 100 }), null)
})

test('one session projection drives localized compact text, accessible label and dialog', () => {
  const other = { type: 'dd', props: { children: '9,635 tokens' } }
  const render = createPreciseUsagePill(R, ({ useProjection, t, compact }) => {
    if (!useProjection('tokenUsage')) return null
    const text = t('stats.cacheHit', { percent: '96' })
    const pair = [{ type: 'dt' }, { type: 'dd', props: { children: '96%' } }]
    const list = { type: 'dl', props: { 'data-session-stats-usage': true, children: [{ props: { children: pair } }, other] } }
    return { props: { text, children: compact ? null : list, title: t('stats.dialog.usageTitle') } }
  })
  const props = {
    useProjection(key) { assert.equal(key, 'tokenUsage'); return usage },
    t(key, params) { return key === 'stats.cacheHit' ? `缓存命中 ${params.percent}%` : 'Token 用量' },
  }
  assert.equal(render({ ...props, compact: true }).props.text, '缓存命中 96.35%')
  const { text, children, title } = render(props).props
  assert.equal(text, '缓存命中 96.35%')
  assert.equal(title, 'Token 用量')
  assert.equal(children.props.children[0].props.children[1].props.children, '96.35%')
  assert.equal(children.props.children[1], other)
  assert.equal(render({ ...props, useProjection: () => undefined }), null)
})

test('usage override follows late registration, preference changes and plugin unload', () => {
  const { storage } = createMemoryStorage()
  const store = createSettingsStore(storage)
  const native = { options: { id: 'usage', order: 1 }, locale: 'chat', inject: () => ({}), component: { type: () => null } }
  const entries = [{ ...native, options: { id: 'activity' } }]
  let update
  const slots = {
    entries: () => entries,
    subscribe(name, callback) {
      assert.equal(name, 'conversation.composer.dock')
      update = callback
      return () => { update = null }
    },
    register(options, component) {
      const entry = { options, component }
      entries.unshift(entry)
      return () => entries.splice(entries.indexOf(entry), 1)
    },
  }
  const dispose = installCacheHitPrecision({ slots }, store, R)
  store.setSetting('preciseCacheHit', true)
  assert.equal(entries.length, 1)
  entries.push(native)
  update()
  update()
  assert.equal(entries.length, 3)
  assert.equal(entries[0].options.inject, native.inject)
  assert.equal(entries[0].options.priority, -1)
  assert.equal(createSettingsStore(storage).getSnapshot().preciseCacheHit, true)
  store.setSetting('preciseCacheHit', false)
  assert.equal(entries.length, 2)
  store.setSetting('preciseCacheHit', true)
  dispose()
  assert.equal(update, null)
  assert.equal(entries.length, 2)
  assert.equal(entries[1], native)
  store.dispose()
})
