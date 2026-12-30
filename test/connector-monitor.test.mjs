import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnectorMonitor } from '../src/host/services/connector-monitor.js'
import { connectorAvailability, connectorSummary, installConnectorMonitor } from '../src/client/features/connector-monitor.js'
import { filterSettingsSearch } from '../src/client/ui/SettingsApp.js'

test('settings and search follow the connector declaration, not the monitor switch', () => {
  let declared = false, change, visible
  const availability = connectorAvailability({ slots: {
    spec: name => name === 'connectors.actions' && declared ? { kind: 'list' } : undefined,
    subscribe(name, fn) { assert.equal(name, 'connectors.actions'); change = fn; return () => { change = null } },
  } })
  const stop = availability.subscribe(() => { visible = availability.getSnapshot() })
  for (declared of [false, true, false]) {
    change()
    assert.equal(visible, declared)
    assert.equal(filterSettingsSearch('mcp', undefined, visible).some(row => row.id === 'connector-monitor'), declared)
  }
  stop()
  assert.equal(change, null)
  assert.equal(connectorAvailability({}).getSnapshot(), false)
})

test('monitor is opt-in, deduplicates snapshots, redacts errors and bounds per-server logs', async () => {
  let result, signal, dispose
  const rows = [{ name: 'notion', status: { state: 'connected', toolCount: 0 }, authorization: { authorizationUrl: 'secret' } },
    { name: 'LCEDA-MCP', status: { state: 'failed', lastError: '401 https://example.test/?key=secret Bearer secret' } }]
  const monitor = createConnectorMonitor({
    inject(keys, mount) {
      assert.ok(keys.includes('connectors'))
      dispose = mount({ mcpManager: { async *watch(s) {
        signal = s
        yield rows
        yield rows
        await new Promise(resolve => s.addEventListener('abort', resolve, { once: true }))
      } } })
    },
    on(event, cb) { assert.equal(event, 'tools/result'); result = cb },
  })
  const prefs = connectorMonitor => ({ clientPrefs: { 'dsh-tweakeroo:settings': JSON.stringify({ connectorMonitor }) } })
  monitor.sync(prefs(false))
  assert.equal(signal, undefined)
  monitor.sync(prefs(true))
  await new Promise(resolve => setImmediate(resolve))
  const read = name => monitor.read({ name })
  assert.equal(read('notion').lines.length, 1)
  assert.doesNotMatch(JSON.stringify(read('LCEDA-MCP')), /secret/)
  result({ name: 'mcp__LCEDA-MCP__run', arguments: 'secret' }, { isError: true, content: ['secret'] })
  assert.equal(read('LCEDA-MCP').lines.at(-1).tool, 'run')
  assert.equal(read('LCEDA-MCP').lines.at(-1).failed, true)
  assert.doesNotMatch(JSON.stringify(read('LCEDA-MCP')), /secret/)
  for (let i = 0; i < 205; i++) result({ name: `mcp__notion__tool${i}` }, { isError: false })
  assert.equal(read('notion').lines.length, 200)
  assert.equal(read('notion').lines[0].tool, 'tool5')
  assert.deepEqual(monitor.read({ name: 'notion', clear: true }).lines, [])
  assert.equal(read('LCEDA-MCP').lines.length, 2)
  monitor.sync(prefs(false))
  assert.ok(signal.aborted)
  assert.deepEqual(read('LCEDA-MCP').lines, [])
  dispose()
})

test('connector slot follows preferences and releases on teardown', () => {
  let sync, enabled = false, count = 0
  const slots = {
    inject(name, mount) { assert.equal(name, 'connectors.actions'); return mount() },
    register({ name }) { assert.equal(name, 'connectors.actions'); count++; return () => count-- },
  }
  const stop = installConnectorMonitor({ slots }, { getSnapshot: () => ({ connectorMonitor: enabled }), subscribe(fn) { sync = fn; return () => {} } })
  assert.equal(count, 0)
  enabled = true; sync(); sync(); assert.equal(count, 1)
  enabled = false; sync(); assert.equal(count, 0)
  enabled = true; sync(); stop(); assert.equal(count, 0)
  assert.equal(connectorSummary({ state: 'connected', toolCount: 0 }, false), '已连接 · 0 个工具')
  assert.equal(connectorSummary({ state: 'reconnecting', attempt: 2, maxAttempts: 3 }, true), 'Reconnecting · 2/3')
})
