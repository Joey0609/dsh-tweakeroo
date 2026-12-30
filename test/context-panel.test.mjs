import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { contextReading, contextUsagePercent, contextMessageWeights, contextComposition, requestContextWeights } from '../src/client/features/composer/context-meter.js'
import { createContextCache } from '../src/client/features/composer/context-cache.js'
import { CONTEXT_WEIGHTS_ROUTE, CONTEXT_WEIGHT_KEYS, contextSurfaceWeights } from '../src/host/services/context-weights.js'
import { contextReserve, observedContextReport } from '../src/host/services/context-surface.js'
import { registerHttpRoutes } from '../src/host/core/http-router.js'
import { contextDialogIndex, installContextPanel, METER_PALETTE, meterAmount, meterTotal, meterTrack } from '../src/client/features/composer/context-panel.js'
import { createSettingsStore } from '../src/client/core/settings-store.js'
import { createHostSyncedStorage } from '../src/client/core/host-pref-sync.js'
import { requestContextInventory } from '../src/client/ui/tabs/ContextRulesTab.js'
import { LOCALE_ZH } from '../src/client/locales/zh.js'
import { LOCALE_EN } from '../src/client/locales/en.js'
import { createMemoryStorage } from './helpers.mjs'

const breakdown = { systemTokens: 10, toolsTokens: 20, messageTokens: 70 }
const sample = contextReading({ projectedTokens: 500, pressureTokens: 400, contextWindow: 1000 })
const input = (kind, text) => ({ kind, data: { content: [{ type: 'text', text }] } })
const keys = ['system', 'tools', 'user', 'injected', 'skills', 'assistant', 'results']
const byKey = ({ rows }) => Object.fromEntries(rows.map(({ key, tokens }) => [key, tokens]))
const fromChat = (nodes, reading = sample, data = breakdown) => contextComposition(reading, data, contextMessageWeights(nodes))

test('context reading follows projected pressure, preserves zero and rejects absent capacity', () => {
  assert.deepEqual(sample, { used: 500, capacity: 1000, projected: true, free: 500, over: 0 })
  assert.deepEqual(contextReading({ pressureTokens: 52, contextWindow: 100 }),
    { used: 52, capacity: 100, projected: false, free: 48, over: 0 })
  const zero = contextReading({ projectedTokens: 0, pressureTokens: 50, contextWindow: 100 })
  assert.equal(zero.free, 100)
  assert.equal(meterTrack(contextComposition(zero, breakdown), zero), 'none')
  for (const bad of [undefined, null, NaN, Infinity, -1, '100', 1.5]) {
    assert.equal(contextReading({ pressureTokens: bad, contextWindow: 100 }), null)
    assert.equal(contextReading({ pressureTokens: 20, contextWindow: bad }), null)
  }
  assert.equal(contextReading({ pressureTokens: 0, contextWindow: 0 }), null)
  assert.equal(contextReading(undefined), null)
})

test('the report formats the original counts to one decimal without calculating a dock label', () => {
  const reading = contextReading({ projectedTokens: 158376, contextWindow: 258400 })
  assert.equal(Object.hasOwn(reading, 'percent'), false)
  assert.equal(contextUsagePercent(reading), '61.3')
  assert.equal(reading.free, 100024)
  for (const [used, expected] of [[0, '0.0'], [1, '0.1'], [500, '25.0'], [1225, '61.3'], [2000, '100.0'], [3000, '100.0']]) {
    assert.equal(contextUsagePercent(contextReading({ pressureTokens: used, contextWindow: 2000 })), expected)
  }
})

test('current composition uses seven unscaled estimates, and only the bands follow projected pressure', () => {
  const reading = contextReading({ projectedTokens: 158376, contextWindow: 258400 })
  const report = contextComposition(reading, { systemTokens: 6629, toolsTokens: 22535, messageTokens: 110789 },
    { user: 0, injected: 35300, skills: 4100, assistant: 13699, results: 57690 })
  assert.equal(report.total, 139953)
  assert.equal(report.missing, 0)
  assert.deepEqual(report.rows.map(row => row.key), keys)
  assert.deepEqual(report.rows.map(row => row.share), [5, 16, 0, 25, 3, 10, 41])
  const format = new Intl.NumberFormat('zh-CN').format
  assert.deepEqual(report.rows.map(row => meterAmount(row.tokens, format)), [
    '≈6,629 tok', '≈22,535 tok', '≈0 tok', '≈35,300 tok', '≈4,100 tok', '≈13,699 tok', '≈57,690 tok',
  ])
  assert.deepEqual(report.rows.map(row => row.band), [7502, 25501, 0, 39947, 4640, 15502, 65284])
  assert.equal(reading.used + reading.free, 258400)
  assert.equal(contextUsagePercent(reading), '61.3')
})

test('usage-style amounts group all digits and mark only estimated readings', () => {
  for (const locale of ['zh-CN', 'en-US']) {
    const format = new Intl.NumberFormat(locale).format
    assert.deepEqual([0, 999, 1000, 1500000, 1000000000].map(n => meterAmount(n, format)),
      ['≈0 tok', '≈999 tok', '≈1,000 tok', '≈1,500,000 tok', '≈1,000,000,000 tok'])
    assert.equal(meterAmount(104739292, format, false), '104,739,292 tok')
    assert.equal(meterAmount(100024, format, true), '≈100,024 tok')
    assert.equal(meterTotal(sample, format), '≈500 / 1,000 tok')
    assert.equal(meterTotal({ ...sample, projected: false }, format), '500 / 1,000 tok')
  }
})

test('the meter uses only DSH projections and its own local route, without third-party hooks or controls', async () => {
  const modules = ['client/features/composer/context-panel', 'client/features/composer/context-cache',
    'client/features/composer/context-meter', 'host/services/context-surface', 'host/services/context-weights']
  const sources = await Promise.all(modules.map(file => readFile(new URL(`../src/${file}.js`, import.meta.url), 'utf8')))
  const code = sources.join('\n')
  assert.equal(CONTEXT_WEIGHTS_ROUTE, '/plugins/tweakeroo/context-weights')
  assert.deepEqual([...code.matchAll(/\buseProjection(?:\?\.)?\(['"]([^'"]+)['"]\)/g)].map(m => m[1]).sort(),
    ['contextBreakdown', 'contextPressure'])
  assert.doesNotMatch(code, /contextTimeline|contextActivity|modelSelection|['"`]dsh-context['"`/]|\/plugins\/(?:dsh-)?context\b/)
  const [panel] = sources
  assert.doesNotMatch(panel, /tw-meter-(?:dismiss|model)|meter\.(?:lastRequest|nextRequest|close)|meterPaint\(/)
  for (const key of ['lastRequest', 'nextRequest', 'close', 'output']) {
    for (const dict of [LOCALE_ZH, LOCALE_EN]) assert.equal(Object.hasOwn(dict, `meter.${key}`), false)
  }
  assert.match(panel, /'aria-label': reserveLabel/)
  assert.match(panel, /reserve\?\.capacity === capacity/)
})

const panelSource = () => readFile(new URL('../src/client/features/composer/context-panel.js', import.meta.url), 'utf8')

test('DSH alone paints and operates the dock ring, percentage, tooltip and expanded state', async () => {
  const source = await panelSource()
  const css = source.match(/const METER_STYLES = `([^`]+)`/)[1]
  assert.doesNotMatch(css, /data-composer-dock|--dsh-context-|button|aria-expanded|:hover|:focus|conic-gradient/)
  assert.doesNotMatch(source, /tw-meter-(?:button|source)|--tw-(?:arc|used)|reading\.percent|['"](?:button|circle)['"]/)
  assert.doesNotMatch(source.slice(source.indexOf('function useContextDialog')), /['"]svg['"]/)
  assert.doesNotMatch(source, /\bonClick\b|addEventListener|\.click\(|\.focus\(|setAttribute|preventDefault|stopPropagation/)
  assert.match(source, /hidden: true, ref: marker/)
  assert.match(source, /observer\.observe\(dock, .*attributeFilter: \['aria-expanded'\]/)
  assert.match(source, /observer\.disconnect\(\)/)
})

test('the report follows the native usage dialog typography and aligns shares and counts across rows', async () => {
  const source = await panelSource()
  const css = source.match(/const METER_STYLES = `([^`]+)`/)[1]
  assert.match(css, /min-width: min\(300px, calc\(100vw - 24px\)\)/)
  assert.match(css, /max-width: min\(440px, calc\(100vw - 24px\)\)/)
  assert.match(css, /padding: 16px/)
  assert.match(css, /font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums/)
  assert.match(css, /\.tw-meter-title \{[^}]*border-bottom: 0\.5px solid var\(--dsw-alias-border-l2\)[^}]*font-weight: 500/)
  assert.match(source, /'tw-meter-label'[^]*?el\('svg', \{ width: 14, height: 14,[^}]*'aria-hidden': true/)
  assert.match(css, /\.tw-meter-list \{[^}]*gap: 6px 16px/)
  assert.match(css, /grid-template-columns: subgrid/)
  assert.match(css, /\.tw-meter-list dt \{[^}]*--dsw-alias-label-tertiary/)
  assert.match(css, /\.tw-meter-list dd \{[^}]*text-align: end/)
  assert.match(css, /dd:last-child \{ grid-column: 3/)
  assert.match(source, /t\('meter\.ofUsed'\)[^]*?meterAmount\(tokens, format\)/)
  assert.match(source, /t\('meter\.ofWindow'\)[^]*?meterAmount\(remaining, format, projected\)/)
})

test('only the populated report animates on entry, never refreshed legend rows or track widths', async () => {
  const css = (await panelSource()).match(/const METER_STYLES = `([^`]+)`/)[1]
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*\{[^{}]*\.tw-context-popover:not\(:empty\)\s*\{[^}]*animation: tw-meter-arrive /)
  assert.equal(css.match(/\banimation:/g).length, 1)
  assert.doesNotMatch(css, /transition:|scaleX\(|infinite/)
})

test('a native context dialog needs a unique exact anchor, including with several composers open', () => {
  const anchor = '--dsh-context-_r-1_'
  const other = `${anchor}0`
  assert.equal(contextDialogIndex(anchor, [other, '', anchor]), 2)
  assert.equal(contextDialogIndex(other, [other, anchor]), 0)
  assert.equal(contextDialogIndex(anchor, [other]), -1)
  assert.equal(contextDialogIndex(anchor, [anchor, other, anchor]), -1)
  assert.equal(contextDialogIndex(anchor, []), -1)
  for (const invalid of ['', undefined, null, '--other', '--dsh-context-', `${anchor}, ${other}`, `${anchor} extra`]) {
    assert.equal(contextDialogIndex(invalid, [invalid]), -1)
  }
})

test('the seven chips and the window track use the same palette, order and hard boundaries', () => {
  const colors = ['indigo', 'amber', 'green', 'purple', 'orange', 'blue', 'teal']
  const fallbacks = ['58.5% .233 277.117', '76.9% .188 70.08', '72.3% .219 149.579', '62.7% .265 303.9',
    '70.5% .213 47.604', '62.3% .214 259.815', '70.4% .14 182.503']
  const chips = keys.map(key => METER_PALETTE[key])
  assert.deepEqual(chips, colors.map((color, i) => `var(--color-${color}-500, oklch(${fallbacks[i]}))`))
  assert.deepEqual(keys.map(key => LOCALE_ZH[`meter.${key}`]), ['系统提示词', '工具定义', '用户消息', '注入内容', '技能注入', '助手消息', '工具结果'])
  const report = contextComposition(sample, breakdown, { user: 10, injected: 10, skills: 10, assistant: 20, results: 20 })
  const edges = [0, 5, 15, 20, 25, 30, 40, 50]
  assert.equal(meterTrack(report, sample), `linear-gradient(to right, ${chips.map((chip, i) => `${chip} ${edges[i]}% ${edges[i + 1]}%`).join(', ')}, transparent 50%)`)
  const zeroSkill = contextComposition(sample, breakdown, { assistant: 70 })
  assert.equal(zeroSkill.rows[4].tokens, 0)
  assert.equal(meterTrack(zeroSkill, sample).includes('orange'), false)
})

const policy = { auto: true, modelPolicies: [], retainTail: false, thresholdRatio: 0.9, headroomTokens: 32768,
  minSummaryTokens: 16384, maxTokens: 65536, summarizationProvider: '' }
const route = { provider: 'example', model: 'test', contextWindow: 258400 }

test('headroom uses the native pressure limit and exact route overrides, never the output cap', () => {
  const expected = { capacity: 258400, trigger: 225632 }
  assert.deepEqual(contextReserve(policy, route), expected)
  const override = { provider: 'example', model: 'test', thresholdRatio: 0.75, headroomTokens: 4096 }
  const config = { ...policy, modelPolicies: [override] }
  assert.deepEqual(contextReserve(config, route), { capacity: 258400, trigger: 193800 })
  assert.deepEqual(contextReserve(config, { ...route, provider: 'other' }), expected)
  assert.deepEqual(contextReserve(config, { ...route, model: 'other' }), expected)
  assert.deepEqual(contextReserve({ ...policy, retainTail: true, retainRatio: 0.16 }, route), expected)
  assert.deepEqual(contextReserve({ ...policy, minSummaryTokens: 25000, summarizationProvider: 'other' }, route), expected)
})

test('an unavailable, inactive or unusable native engine cannot invent a reserve', () => {
  for (const config of [undefined, {}, { ...policy, auto: false }, { ...policy, modelPolicies: undefined },
    { ...policy, thresholdRatio: NaN }, { ...policy, headroomTokens: -1 }, { ...policy, minSummaryTokens: 25000 },
    { ...policy, retainTail: true, retainTokens: 230000 }, { ...policy, retainTail: true, retainRatio: 0.9 }]) {
    assert.equal(contextReserve(config, route), null)
  }
  for (const missing of [undefined, {}, { ...route, contextWindow: 32768 }, { ...route, model: '' }, { ...route, provider: null }]) {
    assert.equal(contextReserve(policy, missing), null)
  }
})

test('0.4 chat includes hidden injections, counts each root once and excludes dispatch-only child traces', () => {
  const root = { kind: 'tool-result', callId: 'a', call: { name: 'foo', argsRaw: '12' },
    content: [{ type: 'text', text: '1234' }], subCalls: [
      { kind: 'tool-result', parentCallId: 'a', callId: 'b', call: { name: 'bar', argsRaw: '56' }, content: [{ type: 'text', text: '789' }] },
      { phase: 'start', parentCallId: 'a', callId: 'c', name: 'tool', argsRaw: '89' },
    ] }
  const nodes = new Map([
    ['input', input('user', '123')], ['steer', input('steering', '45')],
    ['context', { ...input('context', '123456'), visibility: 'hidden' }], ['wake', input('turn-trigger', '7')],
    ['assistant', { kind: 'assistant-step', data: { status: 'settled', blocks: [
      { kind: 'text', text: '12345' }, { kind: 'reasoning', text: '678' },
      { kind: 'tool-call', callId: 'a', name: 'foo', argsRaw: '12' },
    ] } }],
    ['tools', { kind: 'tool-call', data: { root } }],
    ['duplicate', { kind: 'tool-call', data: { root } }],
    ['child', { kind: 'tool-call', data: { root: root.subCalls[0] } }],
    ['tail', { kind: 'turn-tail', data: { closing: { blocks: [{ kind: 'text', text: '12345' }] } } }],
    ['partial', { kind: 'assistant-step', data: { status: 'running', blocks: [{ kind: 'text', text: 'stream' }] } }],
  ])
  assert.deepEqual(contextMessageWeights(nodes), { user: 18, injected: 19, skills: 0, assistant: 21, results: 9 })
  assert.deepEqual(contextMessageWeights(new Map([...nodes].reverse())), contextMessageWeights(nodes))
  const report = fromChat(nodes)
  assert.deepEqual(report.rows.map(r => r.key), keys)
  assert.equal(report.missing, 3)
  assert.equal(report.rows.reduce((sum, r) => sum + r.band, 0), 485)
  assert.match(meterTrack(report, sample), /48.5% 50%, transparent 50%/)
})

test('only split the message bucket if it can be attributed, without retaining data from another session', () => {
  for (const nodes of [null, new Map(), new Map([['u', input('user', '')]]),
    new Map([['u', input('user', 'old')], ['c', { kind: 'compaction' }]]),
    new Map([['u', input('user', 'old')], ['c', { kind: 'manual-compaction', data: { compaction: {} } }]]),
  ]) {
    const report = fromChat(nodes)
    assert.equal(report.missing, 70)
    assert.deepEqual(report.rows.map(r => r.tokens), [10, 20, null, null, null, null, null])
  }
  const first = new Map([['input', input('user', 'a')]])
  const second = new Map([['input', input('context', 'b')]])
  assert.equal(byKey(fromChat(first)).user, 9)
  assert.equal(byKey(fromChat(second)).injected, 9)
  assert.equal(byKey(fromChat(second)).user, null)
  first.set('input', input('steering', 'update'))
  assert.equal(byKey(fromChat(first)).user, 10)
})

test('partial Chat keeps known categories and reserves the remainder of the reported 44,878 message tokens', () => {
  const reading = contextReading({ projectedTokens: 75187, contextWindow: 258400 })
  const data = { systemTokens: 6890, toolsTokens: 23419, messageTokens: 44878 }
  const nodes = { values: () => [input('user', '1234'), input('context', '12345'), null, { kind: 'user' },
    { kind: 'assistant-step', data: { status: 'settled', blocks: [{ kind: 'text', text: 'ok' }] } },
    { kind: 'tool-call', data: { root: { kind: 'tool-result', callId: 's', call: null, content: [{ type: 'text', text: 'result' }] } } },
  ] }
  const partial = fromChat(nodes, reading, data)
  assert.deepEqual(byKey(partial), { system: 6890, tools: 23419, user: 9, injected: 10, skills: null, assistant: 9, results: 10 })
  assert.equal(partial.missing, 44840)
  const full = { user: 2050, injected: 9758, skills: 0, assistant: 10570, results: 22500 }
  const fromHost = contextComposition(reading, data, full)
  assert.deepEqual(byKey(fromHost), { system: 6890, tools: 23419, ...full })
  for (const { rows, missing } of [partial, fromHost]) {
    assert.equal(rows.slice(2).reduce((sum, r) => sum + r.tokens, missing), 44878)
    assert.equal(rows.reduce((sum, r) => sum + r.band, missing), 75187)
  }
  assert.equal(contextUsagePercent(reading), '29.1')
  assert.equal(reading.free, 183213)
})

test('only landed checkpoints exclude older Chat rows, regardless of order, and shadowed tokens never price the summary', () => {
  const prior = { ...input('user', 'before'), anchorSeq: 5 }
  const latest = { kind: 'assistant-step', anchorSeq: 6, data: { status: 'settled', finalNode: { seq: 12 },
    blocks: [{ kind: 'reasoning', text: 'think' }] } }
  const marker = { kind: 'compaction', seq: 10, shadowedTokenCount: 9000 }
  for (const checkpoint of [{ kind: 'compaction', data: marker }, { kind: 'manual-compaction', data: { compaction: marker } }]) {
    const rows = [latest, { kind: 'compaction', data: { kind: 'compaction', seq: 3 } }, prior,
      input('steering', 'no sequence'), { kind: 'tool-call', data: { root: { seq: 9, kind: 'tool-result', callId: 'old',
        content: [{ type: 'text', text: 'stale' }] } } }, checkpoint]
    const expected = { ...contextSurfaceWeights([]), assistant: 10 }
    assert.deepEqual(contextMessageWeights(rows), expected)
    assert.deepEqual(contextMessageWeights(rows.reverse()), expected)
    assert.equal(fromChat(rows).missing, 60)
  }
  for (const status of ['running', 'interrupted', 'ended']) {
    const progress = { kind: 'compaction', anchorSeq: 10, data: { kind: 'compaction-progress', status } }
    assert.equal(contextMessageWeights([prior, progress, { kind: 'manual-compaction', data: {} }]).user, 10)
  }
})

test('tool heads left in a truncated window are priced once, without invented replies or streaming content', () => {
  const root = { kind: 'tool-result', callId: 't', call: { name: 'find', argsRaw: '{}' }, content: [{ type: 'text', text: 'abc' }] }
  const rows = [root, root, { phase: 'preparing', callId: 'p', name: 'ignore' }].map(item => ({ kind: 'tool-call', data: { root: item } }))
  rows.push({ kind: 'assistant-step', data: { status: 'interrupted', finalNode: { seq: 4.5 }, blocks: [{ kind: 'text', text: 'unfinished' }] } })
  assert.deepEqual(contextMessageWeights(rows), { user: 0, injected: 0, skills: 0, assistant: 10, results: 9 })
})

test('standalone classification groups summaries with injections, calls with assistants and references with their messages', () => {
  const text = { type: 'text', text: '1234' }
  const user = kind => ({ role: 'user', source: { kind }, content: [text] })
  const image = { type: 'image', get attachment() { assert.fail('should not access attachment bytes') } }
  const messages = [{ role: 'system', content: [text] }, user('user'), user('user-question-reply'), user('compact-checkpoint'),
    user('runtime-context'), user('skill-invocation'), { role: 'developer', content: [text] }, { role: 'assistant', content: [
      { type: 'reasoning', text: '12345' }, text, { type: 'tool-call', id: 't', name: 'read', arguments: 'hello' }] },
    { role: 'tool', content: [text, image] }, { role: 'user', source: { kind: 'user' }, content: [{ type: 'file' }] }]
  const meter = { estimateMessage: m => ({ image: 40, file: 24 })[m.content[0].type] }
  assert.deepEqual(contextSurfaceWeights(messages, meter), { user: 33, injected: 36, skills: 9, assistant: 22, results: 45 })
  assert.deepEqual(contextSurfaceWeights(messages), { user: 9, injected: 36, skills: 9, assistant: 22, results: 9 })
  assert.deepEqual(contextSurfaceWeights(messages, { estimateMessage() { throw new Error('unknown reference') } }),
    contextSurfaceWeights(messages))
})

test('hidden skill instructions stay distinct in Chat and the Host meters extension and empty blocks', () => {
  const item = input('context', 'demo')
  item.data.source = { kind: 'skill-invocation', name: 'demo', form: 'instructions' }
  const chat = contextMessageWeights([{ ...item, visibility: 'hidden' }, input('context', 'rules')])
  assert.equal(chat.skills, 9)
  assert.equal(chat.injected, 10)
  const weights = contextSurfaceWeights([
    { role: 'developer', ...item.data }, { role: 'developer', content: [] }, { role: 'assistant', content: [] },
    { role: 'tool', content: [] }, { role: 'tool', content: [{ type: 'extension' }, { type: 'text', text: '' }] },
  ], { estimateMessage: () => 19 })
  assert.deepEqual(weights, { ...contextSurfaceWeights([]), injected: 9, results: 27 })
})

test('unmarked users, source forms, the skill catalog and permission replies follow the current context categories', () => {
  const price = source => contextSurfaceWeights([{ role: 'user', source, content: [{ type: 'text', text: 'abcd' }] }])
  for (const source of [undefined, {}, { kind: '' }, { kind: 'user' }]) assert.equal(price(source).user, 9)
  for (const source of [{ kind: 'user', form: 'notice' }, { form: '' }, { kind: 'user-question-reply' },
    { kind: 'compact-checkpoint' }, { kind: 'session-reference' }]) assert.equal(price(source).injected, 9)
  for (const kind of ['skill-catalog', 'skill-invocation']) assert.equal(price({ kind, form: 'instructions' }).skills, 9)
})

test('only skill loads count as skill results; quoted markup from other tools stays a tool result', async () => {
  const text = '<skill_content name="demo">'
  const cost = 8 + Math.ceil(text.length / 4)
  const result = { role: 'tool', source: { callId: 'a' }, content: [{ type: 'text', text }] }
  assert.equal(contextSurfaceWeights([result]).skills, cost)
  assert.equal(contextSurfaceWeights([{ ...result, content: [{ type: 'text', text: 'read' }, ...result.content] }]).skills, 0)
  for (const name of ['skill', 'read']) {
    const key = name === 'skill' ? 'skills' : 'results'
    const request = { role: 'assistant', content: [{ type: 'tool-call', id: 'a', name, arguments: '{}' }] }
    assert.equal(contextSurfaceWeights([request, result])[key], cost)
    const root = { kind: 'tool-result', callId: 'a', call: { name, argsRaw: '{}' }, content: result.content }
    assert.equal(contextMessageWeights([{ kind: 'tool-call', data: { root } }])[key], cost)
    const events = Array.from({ length: 257 }, (_, seq) => ({ seq, type: 'step/start' }))
    events[0] = { seq: 0, type: 'tool/call', data: { callId: 'a', name } }
    events[256] = { seq: 256, type: 'tool/result', data: { message: result }, surfaceOp: 'append' }
    const observed = await observedContextReport({ observeSession: async id => ({ header: { id }, cursor: 256,
      data: { readEvents: async (a, b) => events.slice(a, b) } }) }, 's', undefined, new AbortController().signal)
    assert.deepEqual(observed.weights, { ...contextSurfaceWeights([]), [key]: cost })
  }
})

test('paged observations retain the current summary and tail after overlapping replacements in surface order', async () => {
  const text = (role, value, kind) => ({ role, source: { kind }, content: [{ type: 'text', text: value }] })
  const events = Array.from({ length: 261 }, (_, seq) => ({ seq, type: 'step/start' }))
  function put(seq, type, message, surfaceOp = 'append') {
    events[seq] = { seq, type, data: type === 'user/message' ? message : { message }, surfaceOp }
  }
  const replace = (startSeq, endSeq) => ({ op: 'replace', startSeq, endSeq })
  put(0, 'system/message', text('system', 'system'))
  put(1, 'user/message', text('user', 'old question', 'user'))
  put(2, 'assistant/message', { role: 'assistant', content: [] })
  put(3, 'tool/result', text('tool', 'discarded'))
  put(4, 'user/message', text('user', 'demo', 'skill-invocation'))
  put(5, 'tool/result', text('tool', 'a large result pruned later'))
  put(6, 'assistant/message', { role: 'assistant', content: [{ type: 'reasoning', text: 'idea' },
    { type: 'tool-call', name: 'tool', arguments: '{}' }, { type: 'text', text: 'ok' }] })
  put(7, 'developer/message', text('developer', 'hint'))
  events[8] = { seq: 8, type: 'tool/result', data: { message: text('tool', 'trace only') } }
  events[255] = { seq: 255, type: 'compaction/summary', data: { shadowedTokenCount: 9000 } }
  put(256, 'user/message', text('user', 'first checkpoint', 'compact-checkpoint'), replace(0, 2))
  events[257] = { seq: 257, type: 'compaction/summary', data: { shadowedTokenCount: 10000 } }
  put(258, 'user/message', text('user', 'new', 'compact-checkpoint'), replace(256, 3))
  events[259] = { seq: 259, type: 'compaction/prune' }
  put(260, 'tool/result', text('tool', 'tiny'), replace(5, 5))
  const signal = new AbortController().signal
  const pages = []
  let disposed = 0
  const { weights } = await observedContextReport({ async observeSession(id, options) {
    assert.equal(id, 'history')
    assert.deepEqual(options, { signal, projectionMode: 'none' })
    return { header: { id }, cursor: 260, inheritedEventCount: 7,
      get events() { assert.fail('do not materialize a synchronous event log') },
      data: { async readEvents(a, b) { pages.push([a, b]); return events.slice(a, b) } },
      [Symbol.dispose]() { disposed++ } }
  } }, 'history', undefined, signal)
  assert.deepEqual(pages, [[0, 256], [256, 261]])
  assert.equal(disposed, 1)
  assert.deepEqual(weights, { user: 0, injected: 18, skills: 9, assistant: 20, results: 9 })
  const report = contextComposition(sample, { ...breakdown, messageTokens: 56 }, weights)
  assert.equal(report.missing, 0)
  assert.equal(report.rows.reduce((n, row) => n + row.tokens, 0), 86)
})

test('incomplete or cancelled observations release the lease without returning a partial history', async () => {
  for (const mode of ['wrong id', 'short', 'gap', 'invalid replacement', 'error', 'abort']) {
    const controller = new AbortController()
    let disposed = 0, reads = 0
    const query = { async observeSession(id) {
      return { header: { id: mode === 'wrong id' ? 'other' : id }, cursor: 0, data: { async readEvents() {
        reads++
        if (mode === 'abort') controller.abort()
        if (mode === 'error') throw new Error('read error')
        if (mode === 'short') return []
        return [{ seq: mode === 'gap' ? 1 : 0, type: 'user/message', data: { role: 'user', content: [] },
          surfaceOp: { op: 'replace', startSeq: 10, endSeq: 20 } }]
      } }, [Symbol.dispose]() { disposed++ } }
    } }
    const result = observedContextReport(query, 'history', null, controller.signal)
    if (mode === 'abort') await assert.rejects(result, { name: 'AbortError' })
    else if (mode === 'error') await assert.rejects(result, /read error/)
    else assert.equal(await result, null, mode)
    assert.equal(reads, mode === 'wrong id' ? 0 : 1)
    assert.equal(disposed, 1, mode)
  }
})

function contextEndpoint(t, services) {
  let route
  const stop = registerHttpRoutes({ register(spec) { if (spec.path === CONTEXT_WEIGHTS_ROUTE) route = spec } }, services)
  t.after(stop)
  assert.equal(route.auth, 'required')
  return async (body, headers) => {
    const req = Readable.from([JSON.stringify(body)])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3000', 'content-type': 'application/json', ...headers }
    req.socket = { remoteAddress: '127.0.0.1' }
    const res = Object.assign(new EventEmitter(), {
      writeHead(status, headers) { this.status = status; this.headers = headers }, end(data) { this.body = JSON.parse(data) },
    })
    await route.handler(req, res)
    return res
  }
}

test('live and historical reports expose only weights and the latest numeric reserve to the cache', async t => {
  const message = { role: 'user', content: [{ type: 'text', text: 'private' }] }
  const data = { ...breakdown, messageTokens: 10 }
  const weights = { ...contextSurfaceWeights([]), user: 10 }
  const reserve = { capacity: 258400, trigger: 225632 }
  const events = [
    { seq: 0, type: 'request/context', data: { ...route, contextWindow: 512000 } },
    { seq: 1, type: 'user/message', data: message, surfaceOp: 'append' },
    { seq: 2, type: 'request/context', data: route },
  ]
  let config = policy
  const observations = []
  const post = contextEndpoint(t, {
    getSession: id => id === 'history' ? null : { deriveMessages: () => [message], requestContext: () => route },
    getSessionQuery: () => ({ async observeSession(id) {
      observations.push(id)
      return { header: { id }, cursor: 2, data: { readEvents: async (a, b) => events.slice(a, b) } }
    } }),
    getCompaction: () => ({ get config() {
      if (!config) throw new Error('never forward engine errors')
      return config
    } }),
  })
  for (const id of ['live', 'history']) {
    const replies = []
    const cache = createContextCache(id, async (_path, body) => {
      const result = (await post(body)).body
      replies.push(result)
      return result
    })
    const frame = await new Promise(resolve => cache.watch(data, resolve))
    assert.deepEqual(replies, [{ ok: true, weights, reserve }])
    assert.deepEqual(frame, { breakdown: data, state: 'ready', covered: 10, weights, reserve })
    assert.equal(cache.peek(data), frame)
  }
  assert.deepEqual(observations, ['history'])
  config = null
  for (const sessionId of ['live', 'history']) {
    assert.deepEqual((await post({ sessionId, messageTokens: 10 })).body, { ok: true, weights })
  }
})

test('a partial live estimate can recover the 39,822 gap from one matching observation', async t => {
  // Synthetic lengths reproduce the rounded gap, not the unknown contents of the screenshots.
  const reading = contextReading({ projectedTokens: 158376, contextWindow: 258400 })
  const estimate = { systemTokens: 6629, toolsTokens: 22535, messageTokens: 110789 }
  const priced = (role, tokens, kind, type = 'text') => ({ role, source: { kind },
    content: [{ type, text: 'x'.repeat((tokens - 8) * 4) }] })
  const live = [priced('user', 1685, 'runtime-context'), priced('user', 4100, 'skill-invocation'),
    priced('assistant', 169), priced('assistant', 657, undefined, 'reasoning'),
    { role: 'assistant', content: [{ type: 'tool-call', name: 'read', arguments: 'x'.repeat((12700 - 9) * 4) }] },
    priced('tool', 56288)]
  const messages = [priced('user', 8000, 'user'), priced('assistant', 173), priced('tool', 1402),
    priced('user', 33615, 'compact-checkpoint'), ...live]
  const events = messages.map((message, seq) => ({ seq,
    type: message.role === 'tool' ? 'tool/result' : `${message.role}/message`,
    data: message.role === 'user' ? message : { message },
    surfaceOp: seq === 3 ? { op: 'replace', startSeq: 0, endSeq: 0 } : 'append',
  }))
  const observations = []
  const post = contextEndpoint(t, {
    getSession: () => ({ deriveMessages: () => live }),
    getSessionQuery: () => ({ async observeSession(id) {
      observations.push(id)
      return { header: { id }, cursor: events.length - 1, data: { readEvents: async (a, b) => events.slice(a, b) } }
    } }),
  })
  const partial = contextComposition(reading, estimate, contextSurfaceWeights(live))
  assert.equal(Math.round(partial.missing * reading.used / partial.total), 39822)
  const cache = createContextCache('sample', async (_path, body) => (await post(body)).body)
  const frame = await new Promise(resolve => cache.watch(estimate, resolve))
  assert.equal(frame.state, 'ready')
  assert.equal(cache.peek(estimate), frame)
  cache.watch(estimate, next => assert.equal(next, frame))
  const report = contextComposition(reading, estimate, frame.weights)
  assert.equal(report.missing, 0)
  assert.deepEqual(observations, ['sample'])
  assert.deepEqual(frame.weights, { user: 0, injected: 35300, skills: 4100, assistant: 13699, results: 57690 })
  assert.equal(report.total, 139953)
  assert.equal(report.rows.reduce((n, row) => n + row.band, 0), 158376)
  assert.equal(contextUsagePercent(reading), '61.3')
})

test('only a better observation within the raw message budget replaces live categories', async t => {
  const observations = []
  const live = { role: 'tool', content: [{ type: 'text', text: 'private' }] }
  const post = contextEndpoint(t, {
    getSession: id => ({ deriveMessages() {
      if (id === 'throws') throw new Error('private')
      return id === 'empty' ? [] : [live]
    } }),
    getSessionQuery: () => ({ async observeSession(id) {
      observations.push(id)
      if (id === 'unavailable') throw new Error('private')
      const text = { smaller: 'x', equal: '12345678', better: '123456789', ahead: 'x'.repeat(17) }[id] ?? 'x'.repeat(16)
      return { header: { id }, cursor: 0, data: { readEvents: async () => [{ seq: 0, type: 'user/message',
        surfaceOp: 'append', data: { role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text }] } }] } }
    } }),
  })
  const read = async (sessionId, messageTokens = 12) => (await post({ sessionId, messageTokens })).body.weights
  const current = contextSurfaceWeights([live])
  assert.deepEqual(await read('complete', 10), current)
  assert.equal(await read('client-behind', 9), null)
  assert.deepEqual(observations, [])
  for (const id of ['unavailable', 'smaller', 'equal', 'ahead']) {
    const weights = await read(id)
    assert.deepEqual(weights, current, id)
    const report = contextComposition({ used: 12 }, { systemTokens: 0, toolsTokens: 0, messageTokens: 12 }, weights)
    assert.equal(byKey(report).results, 10)
    assert.equal(report.missing, 2)
  }
  assert.deepEqual(await read('better'), { ...contextSurfaceWeights([]), injected: 11 })
  for (const id of ['throws', 'empty']) assert.deepEqual(await read(id), { ...contextSurfaceWeights([]), injected: 12 })
  assert.deepEqual(observations, ['unavailable', 'smaller', 'equal', 'ahead', 'better', 'throws', 'empty'])
})

test('local weights endpoint requires authenticated JSON, prefers live data and returns no content', async t => {
  const reads = [], observations = []
  const send = contextEndpoint(t, {
    getSession(id) {
      reads.push(id)
      if (id === 'inactive' || id === 'missing') return undefined
      if (id === 'closed') throw new Error('private details')
      return { deriveMessages: () => [{ role: 'user', source: { kind: 'compact-checkpoint' }, content: [{ type: 'text', text: 'private' }] }],
        readEvents: () => assert.fail('do not load archived or replaced history') }
    },
    getSessionQuery: () => ({ async observeSession(id) {
      observations.push(id)
      if (id === 'missing' || id === 'closed') throw new Error('private location')
      return { header: { id }, cursor: 0, data: { readEvents: async () => [{ seq: 0, type: 'user/message',
        surfaceOp: 'append', data: { role: 'user', source: { kind: 'skill-invocation' }, content: [{ type: 'text', text: 'private' }] } }] } }
    } }),
  })
  const post = (sessionId, headers) => send({ sessionId }, headers)
  assert.equal((await post('s1', { 'x-tweakeroo-lan': '1' })).status, 403)
  assert.equal((await post('s1', { origin: 'https://example.org' })).status, 403)
  assert.equal((await post('s1', { 'content-type': 'text/plain' })).status, 415)
  for (const bad of [undefined, {}, '', '../s', 'a'.repeat(1030)]) assert.equal((await post(bad)).status, 400)
  for (const bad of [null, '10', -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal((await send({ sessionId: 's1', messageTokens: bad })).status, 400)
  }
  assert.deepEqual(reads, [])
  const result = await post('s1')
  assert.equal(result.status, 200)
  assert.equal(result.headers['Cache-Control'], 'no-store')
  assert.deepEqual(result.body, { ok: true, weights: { user: 0, injected: 10, skills: 0, assistant: 0, results: 0 } })
  assert.deepEqual(observations, [])
  assert.deepEqual((await post('inactive')).body, { ok: true, weights: { ...contextSurfaceWeights([]), skills: 10 } })
  for (const id of ['missing', 'closed']) assert.deepEqual((await post(id)).body, { ok: true, weights: null })
  assert.deepEqual(reads, ['s1', 'inactive', 'missing', 'closed'])
  assert.deepEqual(observations, ['inactive', 'missing', 'closed'])
})

test('client accepts only numeric categories, falls back on failure and ignores stale or cancelled replies', async () => {
  const weights = contextMessageWeights([input('user', 'hello')])
  const controller = new AbortController()
  const { signal } = controller
  const fetchWeights = request => requestContextWeights('one', breakdown.messageTokens, signal, request)
  const data = await fetchWeights(async (path, body, _english, token) => {
    assert.equal(path, CONTEXT_WEIGHTS_ROUTE)
    assert.deepEqual(body, { sessionId: 'one', messageTokens: 70 })
    assert.equal(token, signal)
    return { ok: true, weights: { ...weights, extra: 'unexpected' } }
  })
  assert.deepEqual(data, { weights })
  const reserve = { capacity: 258400, trigger: 225632 }
  assert.deepEqual(await fetchWeights(async () => ({ ok: true, weights, reserve: { ...reserve, model: 'private' } })),
    { weights, reserve })
  for (const invalid of [null, {}, { ...reserve, trigger: 0 }, { ...reserve, trigger: 258400 },
    { ...reserve, capacity: 12 }, { ...reserve, capacity: '258400' }, { ...reserve, trigger: 0.5 }]) {
    assert.deepEqual(await fetchWeights(async () => ({ ok: true, weights, reserve: invalid })), { weights })
  }
  const previous = { ...weights }
  delete previous.skills
  assert.deepEqual(await fetchWeights(async () => ({ ok: true, weights: previous })), { weights })
  const older = { ...previous, summary: 5, reasoning: 9, calls: 12, attachments: 1 }
  assert.deepEqual(await fetchWeights(async () => ({ ok: true, weights: older })),
    { weights: { ...weights, injected: 5, assistant: 21 } })
  for (const result of [{ ok: false, weights }, { ok: true, weights: null }, { ok: true, weights: { user: 5 } },
    { ok: true, weights: { ...weights, skills: null } },
    { ok: true, weights: { ...weights, calls: -1 } }, { ok: true, weights: { ...weights, results: '1' } },
    { ok: true, weights: contextSurfaceWeights([]) }]) assert.equal(await fetchWeights(async () => result), null)
  const fallback = await fetchWeights(async () => { throw new Error('unavailable') })
  assert.equal(fallback, null)
  assert.equal(byKey(fromChat([input('context', 'x')])).injected, 9)
  let finish
  const old = fetchWeights(() => new Promise(resolve => { finish = resolve }))
  controller.abort()
  finish({ ok: true, weights })
  assert.equal(await old, null)
  let sent = false
  assert.equal(await fetchWeights(() => { sent = true }), null)
  assert.equal(sent, false)
})

test('missing or invalid breakdown does not fabricate categories or read messages', () => {
  const weights = { get user() { assert.fail('unneeded message access') } }
  for (const data of [null, {}, { ...breakdown, messageTokens: -1 }, { systemTokens: 0, toolsTokens: 0, messageTokens: 0 }]) {
    assert.deepEqual(contextComposition(sample, data, weights), { rows: [], missing: 500, total: 500 })
  }
  const report = contextComposition(sample, { ...breakdown, messageTokens: 0 })
  assert.deepEqual(report.rows.map(row => row.band), [167, 333, 0, 0, 0, 0, 0])
})

test('relative band rounding never changes the raw legend or the actual free/over window counts', () => {
  const weights = { user: 9, injected: 9, skills: 13, assistant: 17, results: 22 }
  for (const used of [0, 1, 2, 3, 17, 50, 99, 100, 101, 140, 9000]) {
    const reading = contextReading({ pressureTokens: used, contextWindow: 100 })
    const report = contextComposition(reading, breakdown, weights)
    assert.equal(report.rows.reduce((sum, r) => sum + r.tokens, 0), 100)
    for (const row of report.rows) assert.equal(row.band, Math.round(row.tokens * (used / 100)))
    const track = meterTrack(report, reading)
    assert.doesNotMatch(track, /NaN|Infinity|undefined/)
    if (used > 100) assert.match(track, /transparent 100%\)$/)
    assert.equal(used + reading.free - reading.over, 100)
    assert.equal(contextUsagePercent(reading), `${Math.min(used, 100)}.0`)
  }
})

const readyWeights = { user: 9, injected: 12, skills: 13, assistant: 17, results: 19 }
const flushCache = () => new Promise(resolve => setImmediate(resolve))

test('reopening an unchanged context synchronously reuses just its numbers; pressure may change independently', async () => {
  const requests = []
  const cache = createContextCache('s', async (path, body) => {
    requests.push([path, body])
    return { ok: true, weights: { ...readyWeights, text: 'sensitive', callId: 'not a count' } }
  })
  assert.equal(cache.peek(breakdown), null)
  let close
  const first = await new Promise(resolve => { close = cache.watch(breakdown, resolve) })
  close()
  assert.deepEqual(first, { breakdown, state: 'ready', weights: readyWeights, covered: 70 })
  assert.equal(cache.peek(breakdown), first)
  const reopened = []
  cache.watch(breakdown, result => reopened.push(result))
  assert.deepEqual(reopened, [first])
  const before = contextComposition(sample, breakdown, first.weights)
  const after = contextComposition({ used: 600 }, breakdown, cache.peek(breakdown).weights)
  assert.deepEqual(byKey(before), byKey(after))
  assert.equal(before.rows[2].band, 45)
  assert.equal(after.rows[2].band, 54)
  assert.deepEqual(requests, [[CONTEXT_WEIGHTS_ROUTE, { sessionId: 's', messageTokens: 70 }]])
})

test('equal-sized replacements and distinct sessions do not share cached data', async () => {
  const ids = []
  const request = async (_path, { sessionId }) => {
    ids.push(sessionId)
    return { ok: true, weights: { ...contextSurfaceWeights([]), [ids.length === 1 ? 'user' : 'skills']: 70 } }
  }
  const first = createContextCache('a', request), next = createContextCache('b', request)
  const replacement = { ...breakdown }
  await new Promise(resolve => first.watch(breakdown, resolve))
  assert.equal(first.peek(breakdown).weights.user, 70)
  assert.equal(first.peek(replacement), null)
  assert.equal(next.peek(breakdown), null)
  await new Promise(resolve => first.watch(replacement, resolve))
  assert.equal(first.peek(replacement).weights.skills, 70)
  assert.equal(first.peek(breakdown), null)
  await new Promise(resolve => next.watch(breakdown, resolve))
  for (const data of [undefined, { ...breakdown, messageTokens: 0 }]) {
    assert.equal(first.peek(data).state, 'aggregate')
    first.watch(data, value => assert.deepEqual(value, { breakdown: data, state: 'aggregate' }))
  }
  assert.equal(first.peek(replacement), null)
  assert.deepEqual(ids, ['a', 'a', 'b'])
})

test('concurrent watches share work, last close aborts, and a previous request cannot overwrite a new revision', async () => {
  const jobs = [], frames = []
  const cache = createContextCache('one', (_path, _body, _english, signal) => new Promise(resolve => jobs.push({ resolve, signal })))
  const closeA = cache.watch(breakdown, () => assert.fail('closed observer'))
  const closeB = cache.watch(breakdown, () => assert.fail('closed observer'))
  assert.equal(jobs.length, 1)
  closeA()
  assert.equal(jobs[0].signal.aborted, false)
  closeB()
  assert.equal(jobs[0].signal.aborted, true)
  const closeOld = cache.watch(breakdown, () => assert.fail('stale revision'))
  const revision = { ...breakdown }
  cache.watch(revision, frame => frames.push(frame))
  assert.equal(jobs[1].signal.aborted, true)
  closeOld()
  assert.equal(jobs[2].signal.aborted, false)
  jobs[2].resolve({ ok: true, weights: readyWeights })
  await flushCache()
  jobs[1].resolve({ ok: true, weights: { ...contextSurfaceWeights([]), results: 70 } })
  jobs[0].resolve({ ok: true, weights: { ...contextSurfaceWeights([]), assistant: 70 } })
  await flushCache()
  assert.equal(frames.length, 1)
  assert.equal(cache.peek(revision), frames[0])
  assert.equal(cache.peek(breakdown), null)
  assert.deepEqual(frames[0].weights, readyWeights)
})

test('a failed read can retry, while a partial hit stays visible until a more complete sample arrives', async () => {
  const responses = [null, 30, 10, null, 70]
  const cache = createContextCache('one', async () => {
    const results = responses.shift()
    if (results === null) throw new Error('offline')
    return { ok: true, weights: { ...contextSurfaceWeights([]), results } }
  })
  assert.deepEqual(await new Promise(resolve => cache.watch(breakdown, resolve)), { breakdown, state: 'chat', timedOut: false })
  assert.equal(cache.peek(breakdown), null)
  const partial = await new Promise(resolve => cache.watch(breakdown, resolve))
  assert.equal(partial.state, 'partial')
  assert.equal(partial.covered, 30)
  for (const covered of [30, 30, 70]) {
    const frames = []
    const stop = cache.watch(breakdown, result => frames.push(result))
    assert.equal(frames[0], partial)
    await flushCache()
    assert.equal(frames.at(-1).covered, covered)
    assert.equal(cache.peek(breakdown), frames.at(-1))
    stop()
  }
  assert.equal(cache.peek(breakdown).state, 'ready')
  assert.deepEqual(responses, [])
})

test('slow reads report a timeout only to the active subscriber and never cache the failure', async t => {
  const deadline = new AbortController()
  t.mock.method(AbortSignal, 'timeout', ms => {
    assert.equal(ms, 10_000)
    return deadline.signal
  })
  const cache = createContextCache('one', (_url, _args, _english, signal) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  const finished = new Promise(resolve => cache.watch(breakdown, resolve))
  deadline.abort()
  assert.deepEqual(await finished, { breakdown, state: 'chat', timedOut: true })
  assert.equal(cache.peek(breakdown), null)
})

test('the screenshot-sized breakdown folds checkpoint, reasoning and calls without adding another token', async () => {
  const cache = createContextCache('sample', async () => ({ ok: true, weights: { user: 45, injected: 7986, skills: 0,
    summary: 40140, assistant: 263, reasoning: 564, calls: 11015, results: 39691, attachments: 0 } }))
  const data = { systemTokens: 7446, toolsTokens: 25310, messageTokens: 99704 }
  const reading = contextReading({ projectedTokens: 132460, contextWindow: 258400 })
  const frame = await new Promise(resolve => cache.watch(data, resolve))
  const report = contextComposition(reading, data, frame.weights)
  assert.equal(frame.state, 'ready')
  assert.deepEqual(report.rows.map(row => row.tokens), [7446, 25310, 45, 48126, 0, 11842, 39691])
  assert.equal(report.missing, 0)
  assert.equal(report.total, reading.used)
  assert.equal(reading.free, 125940)
  assert.equal(contextUsagePercent(reading), '51.3')
})

test('dock entry is opt-in, yields to another meter in either load order and leaves other entries alone', () => {
  const storage = Object.assign(createMemoryStorage().storage, { __isHostSynced: true })
  const store = createSettingsStore(storage)
  const dock = 'conversation.composer.dock'
  const entries = new Map(['activity', 'usage'].map(id => [id, { options: { id } }]))
  const listeners = new Set()
  const publish = () => { for (const notify of listeners) notify() }
  const slots = {
    inject(name, mount) { assert.equal(name, dock); return mount() },
    entries(name) { assert.equal(name, dock); return [...entries.values()] },
    subscribe(name, fn) { assert.equal(name, dock); listeners.add(fn); return () => listeners.delete(fn) },
    register(options, component) {
      assert.equal(options.name, dock)
      assert.ok(!entries.has(options.id))
      entries.set(options.id, { options, component }); publish()
      return () => { assert.ok(entries.delete(options.id)); publish() }
    },
  }
  const id = 'tweakeroo-context-panel'
  const dispose = installContextPanel({ slots }, store.features)
  assert.equal(listeners.size, 0)
  assert.deepEqual([...entries.keys()], ['activity', 'usage'])
  const other = slots.register({ name: dock, id: 'context-insights' }, () => {})
  const before = new Map(entries)
  store.setSetting('contextPanel', true)
  assert.equal(entries.get(id).options.order, 2)
  assert.equal(listeners.size, 1)
  assert.deepEqual([...entries.keys()], [...before.keys(), id])
  const standalone = slots.register({ name: dock, id: 'context-meter' }, () => {})
  assert.deepEqual([...entries.keys()], [...before.keys(), 'context-meter'])
  store.setSetting('contextPanel', false)
  store.setSetting('contextPanel', true)
  assert.deepEqual([...entries.keys()], [...before.keys(), 'context-meter'])
  standalone()
  assert.equal(typeof entries.get(id).component, 'function')
  other()
  assert.deepEqual([...entries.keys()], ['activity', 'usage', id])
  for (const key of ['activity', 'usage']) assert.equal(entries.get(key), before.get(key))
  store.setSetting('contextPanel', false)
  assert.equal(listeners.size, 0)
  assert.deepEqual([...entries.keys()], ['activity', 'usage'])
  store.setSetting('contextPanel', true)
  dispose()
  store.setSetting('contextPanel', false)
  store.setSetting('contextPanel', true)
  assert.equal(listeners.size, 0)
  assert.deepEqual([...entries.keys()], ['activity', 'usage'])
  store.dispose()
})

test('a panel-only preference seeds the host independently of time context', async t => {
  const { storage } = createMemoryStorage()
  const key = 'dsh-tweakeroo:settings'
  storage.setItem(key, JSON.stringify({ contextPanel: true }))
  const writes = []
  const sync = createHostSyncedStorage(storage, null, async (_url, init) => {
    if (init.method === 'POST') writes.push(JSON.parse(init.body))
    return { ok: true, json: async () => ({ ok: true, settings: { clientPrefs: {} } }) }
  })
  t.after(() => sync.dispose())
  await sync.hydrateFromHost()
  assert.equal(writes.length, 1)
  assert.deepEqual(JSON.parse(writes[0].clientPrefsPatch[key]), { contextPanel: true })
})

test('context rule errors keep the last accepted inventory and do not block the independent panel preference', async t => {
  const store = createSettingsStore(Object.assign(createMemoryStorage().storage, { __isHostSynced: true }))
  t.after(() => store.dispose())
  const data = { ok: true, contexts: [{ name: 'one' }] }
  const accepted = await requestContextInventory(undefined, async () => ({ ok: true, json: async () => data }))
  assert.deepEqual(accepted, { status: '', data })
  const offline = requestContextInventory(undefined, async () => { throw new Error('offline') })
  store.setSetting('contextPanel', true)
  assert.deepEqual({ ...accepted, ...await offline }, { status: 'loadFailed', data })
  const rejected = await requestContextInventory({ action: 'toggle-context' }, async () => ({ ok: false }))
  assert.deepEqual({ ...accepted, ...rejected }, { status: 'saveFailed', data })
  assert.equal(store.getSnapshot().contextPanel, true)
})

test('every category and control has Chinese and English text', () => {
  for (const key of ['usage', 'system', 'tools', 'headroom', 'trigger',
    ...CONTEXT_WEIGHT_KEYS, 'pending', 'partial', 'timeout', 'unavailable', 'ofUsed', 'ofWindow', 'free', 'over']) {
    assert.ok(LOCALE_ZH[`meter.${key}`] && LOCALE_EN[`meter.${key}`], key)
  }
})

test('only a mounted report replaces content inside the native dialog, leaving its surface and positioning intact', async () => {
  const source = await panelSource()
  const css = source.match(/const METER_STYLES = `([^`]+)`/)[1]
  assert.match(source, /!win\.CSS\?\.supports\('selector\(:has\(\*\)\)'\)/)
  assert.match(source, /\[aria-haspopup="dialog"\]\[aria-expanded="true"\]/)
  assert.match(source, /nativeContextDialog\(dock\.ownerDocument, anchor\)/)
  assert.match(source, /node\.style\.positionAnchor/)
  assert.match(source, /dialog && ReactDOM\.createPortal\(el\(MeterReport, .*\), dialog\)/)
  assert.doesNotMatch(source, /role: 'dialog'|positionAnchor:|anchorName:|useDocumentPortal/)
  assert.doesNotMatch(css, /backdrop-filter|box-shadow|--dsw-alias-bg-overlay|position: fixed|position-area/)
  for (const rule of css.split('\n').filter(line => line.includes('[role="dialog"]'))) {
    assert.match(rule, /:has\(> \.tw-context-popover/)
  }
  assert.match(css, /:has\(> \.tw-context-popover\) > :is\(div:nth-child\(-n\+2\), dl:first-of-type\) \{ display: none/)
  assert.match(css, /:has\(> \.tw-context-popover:empty\) \{ visibility: hidden/)
  assert.match(source, /if \(waiting && !frame && !slow\) return el\('section', section\)/)
})
