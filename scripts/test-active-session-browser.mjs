// After npm run build: node scripts/test-active-session-browser.mjs <Chrome or Edge executable>
// Offline fixture of the DSH session row attributes, no user profile or real session data.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

function exercise(install) {
  const $ = s => document.querySelector(s)
  const [a, b] = ['#a', '#b'].map($)
  const ok = (condition, label) => { if (!condition) throw Error(label) }
  const shadow = el => getComputedStyle(el).boxShadow
  let settings = {}, refresh
  const update = partial => { settings = { ...settings, ...partial }; refresh() }
  const dispose = install({
    getSnapshot: () => settings,
    subscribe(fn) { refresh = fn; return () => { refresh = null } },
  })
  ok(shadow(a) === 'none', 'opt-in defaults off')
  update({ activeSessionHighlight: true })
  for (const dark of [false, true]) {
    document.body.classList.toggle('dark', dark)
    for (const tint of [false, true]) {
      $('#group').classList.toggle('tint', tint)
      $('#group2').classList.toggle('tint2', tint)
      a.setAttribute('aria-selected', 'true')
      b.setAttribute('aria-selected', 'false')
      ok(shadow(a) !== 'none' && shadow(b) === 'none', 'only selected session highlighted')
      ok(getComputedStyle($('#group')).backgroundColor === (tint ? 'rgba(255, 85, 0, 0.12)' : 'rgba(0, 0, 0, 0)'), 'workspace tint unchanged')
      ok(getComputedStyle($('#group2')).backgroundColor === (tint ? 'rgba(30, 130, 255, 0.12)' : 'rgba(0, 0, 0, 0)'), 'second tint unchanged')
      ok(getComputedStyle(a).backgroundColor === (dark ? 'rgb(65, 65, 65)' : 'rgb(230, 230, 230)'), 'native selection background unchanged')
      b.classList.add('hover')
      ok(shadow(b) === 'none' && getComputedStyle(b).backgroundColor === getComputedStyle(a).backgroundColor, 'native hover distinguished from selected')
      b.classList.remove('hover')
      a.focus()
      ok(getComputedStyle(a).outlineStyle === 'solid', 'focus ring preserved')
      a.blur()
      const width = a.offsetWidth
      a.setAttribute('aria-selected', 'false')
      b.setAttribute('aria-selected', 'true')
      ok(shadow(a) === 'none' && shadow(b) !== 'none' && a.offsetWidth === width, 'switch selection without geometry change')
      ok(shadow($('#outside')) === 'none' && shadow($('#workspace')) === 'none', 'no unrelated highlight')
    }
  }
  update({ activeSessionColor: '#ff0044' })
  ok(shadow(b).includes('rgb(255, 0, 68)'), 'custom color')
  update({ activeSessionColor: '' })
  ok(shadow(b).includes('rgb(0, 120, 255)'), 'theme color restored')
  update({ activeSessionHighlight: false })
  ok(shadow(b) === 'none', 'disable')
  update({ activeSessionHighlight: true })
  dispose()
  ok(shadow(b) === 'none' && !refresh && !document.querySelector('[data-tweakeroo-active-session-highlight]'), 'dispose')
}

const dir = await mkdtemp(join(tmpdir(), 'twk-active-session-'))
try {
  const bundle = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
  await writeFile(join(dir, 'fixture.js'), bundle.replace('    return module.exports;', '    return installActiveSessionHighlight;'))
  const html = join(dir, 'fixture.html')
  await writeFile(html, `<!doctype html><meta charset="utf-8"><style>
  body { --dsw-alias-state-business-primary: rgb(0,120,255); --hover: rgb(230,230,230); background:white;color:black; }
  .dark { --hover: rgb(65,65,65); background:#202020;color:white; }
  .tint { background:rgba(255,85,0,0.12); } .tint2 { background:rgba(30,130,255,0.12); }
  .row { width:240px;height:32px;border-radius:8px;border-inline:4px solid transparent;box-sizing:border-box;background-clip:padding-box; }
  .row[aria-selected="true"],.row.hover,.row:hover { background-color:var(--hover); }
  .row:focus-visible { outline:2px solid orange; }
  </style><main data-sidebar-list-area>
  <div id="group"><div id="workspace" class="row" data-row-key="workspace:1" aria-selected="true">Folder</div>
  <div id="a" class="row" tabindex="0" data-row-key="session:a" aria-selected="true">Session A</div></div>
  <div id="group2"><div id="b" class="row" tabindex="0" data-row-key="session:b" aria-selected="false">Session B</div></div></main>
  <div id="outside" class="row" data-row-key="session:outside" aria-selected="true">Outside</div>
  <script>window.__ModuleLoader__={load(m){window.install=m.factory()}}</script><script src="fixture.js"></script>
  <script>try { (${exercise.toString()})(window.install);document.body.textContent='PASS' } catch(err){document.body.textContent=err.stack}</script>`)
  const output = execFileSync(process.argv[2] || 'chrome', ['--headless', '--disable-background-networking', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(dir, 'profile')}`, '--dump-dom', pathToFileURL(html).href], { encoding: 'utf8', timeout: 30000 })
  assert.match(output, />PASS<\/body>/)
  console.log('PASS: light/dark, workspace tint, native hover/selection, focus, scope, custom color, toggle and cleanup')
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 4 })
}
