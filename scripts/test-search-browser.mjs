// After npm run build: node scripts/test-search-browser.mjs <Chrome or Edge executable>
// Isolated, offline sidebar fixture. Never connects to a DSH profile or reads session logs.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

async function exercise(install) {
  const $ = s => document.querySelector(s)
  const ok = (value, label) => { if (!value) throw new Error(label) }
  const tick = () => new Promise(resolve => setTimeout(resolve, 30))
  const field = $('#query'), native = $('#native')
  const calls = [], jumps = []
  let sync, enabled = false, finishOld, oldSignal
  const store = {
    subscribe(fn) { sync = fn; return () => { sync = null } },
    getSnapshot: () => ({ sessionSearch: { enabled, includeUser: true, highlight: true } }),
  }
  const edit = (value, isComposing = false) => {
    field.tabIndex = 0; field.focus(); field.value = value
    field.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing }))
  }
  field.addEventListener('keydown', e => { if (e.key === 'Escape') { field.value = ''; field.tabIndex = -1; field.blur() } })
  const dispose = install({}, store, {
    page: new URL('dsh-app://app/'),
    delay: 1, createJump: () => ({ open: target => jumps.push(target), dispose() {} }),
    request(body, signal) {
      calls.push(body)
      if (body.query === '旧') return new Promise(resolve => { finishOld = resolve; oldSignal = signal })
      if (body.query === '失败') throw Object.assign(Error('mock'), { status: 405 })
      if (body.query === '目前') return { groups: [{ sessionId: 'one', title: '演示', total: 1,
        hits: [{ seq: 1, role: 'user', snippet: '目前 支持搜索历史消息' }] }] }
      const hits = [1, 2].map(seq => ({ seq, role: 'user', snippet: `<b>图片[1]</b> ${seq}`, hasImage: true }))
      return { groups: [{ sessionId: 'one', title: '标题', hits, total: 2 }] }
    },
  })
  edit(''); ok(!document.head.querySelector('style'), 'disabled')
  enabled = true; sync()
  edit('拼', true); await tick(); ok(!calls.length, 'IME')
  edit('目前'); await tick()
  ok([...document.querySelectorAll('[data-mode]')].map(el => el.dataset.mode).join(',') === 'all,title,user,assistant,image', 'desktop filter bar')
  ok($('[data-mode=all][aria-pressed=true]') && $('[data-hit] mark')?.textContent === '目前' && getComputedStyle(native).display === 'none', 'desktop default user hit')
  edit('旧'); await tick(); edit('图片[1]'); await tick()
  ok(oldSignal.aborted, 'cancel')
  finishOld({ groups: [] }); await tick()
  ok($('[data-hit] mark')?.textContent === '图片[1]' && !$('[data-hit] b'), 'literal snippets and stale response')
  ok(getComputedStyle(native).display === 'none', 'hide native')
  $('[aria-expanded]').click(); ok(document.querySelectorAll('[data-hit]').length === 2, 'expand group')
  $('[data-mode=image]').click(); await tick(); ok(calls.at(-1).mode === 'image', 'image filter')
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await tick()
  ok(jumps[0]?.seq === 1 && !field.value && !$('[data-twk-history]'), 'enter and dismiss')
  edit('失败'); await tick(); ok(getComputedStyle(native).display !== 'none', 'native fallback')
  ok($('[role=status]').textContent.includes('重启 DSH') && $('[role=status]').textContent.includes('原生'), 'visible fallback reason')
  $('[data-mode=user]').click(); await tick()
  ok(getComputedStyle(native).display === 'none' && !$('[role=status]').textContent.includes('原生'), 'no fallback for a specific role')
  edit('muqian', true); await tick()
  const before = calls.length, area = native.parentNode, parent = area.parentNode
  area.remove(); await tick()
  const next = area.cloneNode(false); next.append(native); parent.append(next); await tick()
  ok(calls.length === before && !$('[data-twk-history]'), 'no incomplete IME query during remount')
  field.value = '目前'; field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })); await tick()
  ok($('[data-mode=user][aria-pressed=true]') && calls.at(-1).mode === 'user' && $('[data-hit] mark')?.textContent === '目前', 'Chinese query and filter preserved')
  next.replaceChildren(native); await tick()
  ok($('[data-hit] mark')?.textContent === '目前' && calls.length === before + 1, 'native list refresh restores panel without requerying')
  edit('中文'); await tick(); field.value = ''; field.tabIndex = -1; await tick()
  ok(!$('[data-twk-history]'), 'native clear')
  edit('中文'); await tick(); document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  ok(!$('[data-twk-history]') && !field.value, 'outside click')
  edit('中文'); await tick(); enabled = false; sync(); dispose()
  ok(!sync && !$('[data-twk-history]') && !document.head.querySelector('style') && getComputedStyle(native).display !== 'none', 'cleanup')
}

const dir = await mkdtemp(join(tmpdir(), 'twk-browser-'))
try {
  const bundle = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
  await writeFile(join(dir, 'fixture.js'), bundle.replace('    return module.exports;', '    return installSessionSearch;'))
  const html = join(dir, 'fixture.html')
  await writeFile(html, `<!doctype html><meta charset="utf-8"><main style="width:260px">
    <div data-sidebar-workspace-header><input id="query" type="text" maxlength="256"></div>
    <div data-sidebar-list-area><div id="native">Native</div></div></main>
    <script>window.__ModuleLoader__ = { load(module) { window.install = module.factory() } }</script>
    <script src="fixture.js"></script><script>(${exercise.toString()})(window.install).then(() => document.body.textContent='PASS', err => document.body.textContent=err.stack)</script>`)
  const output = execFileSync(process.argv[2] || 'chrome', ['--headless', '--disable-background-networking', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(html).href], { encoding: 'utf8', timeout: 30000 })
  assert.match(output, /<body>PASS<\/body>/)
  console.log('PASS: isolated sidebar, IME, cancellation, snippets, filters, jump, fallback, dismissal and cleanup')
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 4 })
}
