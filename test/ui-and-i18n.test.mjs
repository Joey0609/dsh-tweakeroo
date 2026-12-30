import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createFakeReact, createMemoryStorage, loadClientModule } from './helpers.mjs'

const {
  TWEAKEROO_SETTINGS_STORAGE_KEY,
  LOCALE_NS,
  bindLocale,
  t,
  normalizeDirPath,
  getTempDirButtonStates,
  apply,
} = loadClientModule()

test('apply registers "更多设置" settings.section, plugins.bundle.config, and workspace pin context menu', () => {
  const registeredSlots = []
  const registeredMenus = []
  const slots = {
    inject(slotName, register) {
      register()
    },
    register(opts, component) {
      registeredSlots.push({ opts, component })
      return () => {}
    },
  }
  const contextMenus = {
    register(def) {
      registeredMenus.push(def)
      return () => {}
    },
  }
  const effects = []
  const ctx = {
    workspaces: {
      list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} },
    },
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} },
    },
    slots,
    contextMenus,
    effect(fn) {
      effects.push(fn())
    },
  }

  apply(ctx)

  const settingsSlot = registeredSlots.find(entry => entry.opts.name === 'settings.section')
  assert.ok(settingsSlot, 'must register settings.section')
  assert.equal(settingsSlot.opts.id, 'tweakeroo')
  assert.equal(settingsSlot.opts.locale, LOCALE_NS)
  assert.equal(typeof settingsSlot.opts.label, 'function')
  assert.equal(settingsSlot.opts.label(), '更多设置')
  const rendered = settingsSlot.component()
  assert.equal(rendered.type, 'div')
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const text = node => typeof node === 'string' ? node : node?.children?.map(text).join('') ?? ''
  assert.ok(text(rendered).includes(`powered by dsh-tweakeroo v${version}`))

  const bundleSlot = registeredSlots.find(entry => entry.opts.name === 'plugins.bundle.config')
  assert.ok(bundleSlot, 'must register plugins.bundle.config')
  assert.equal(bundleSlot.opts.key, 'dsh-tweakeroo')
  assert.equal(bundleSlot.component({ view: 'summary' }), null)
  assert.ok(bundleSlot.component({ view: 'detail' }))

  const pinMenu = registeredMenus.find(m => m.id === 'tweakeroo.workspace-pin')
  assert.ok(pinMenu, 'must register workspace pin context menu')
  assert.equal(pinMenu.target, 'workspace')
  // Default OFF: context menu returns empty array when workspacePinButton is false.
  assert.deepEqual(pinMenu.resolve({ workspaceId: 'ws-1' }), [])

  for (const cleanup of effects) cleanup()
})

test('i18n registers zh/en dictionaries with ctx.locale and switches reactively', () => {
  const registered = new Map()
  let activeLang = 'zh'
  let revision = 0
  let disposed = false
  const listeners = new Set()

  const locale = {
    register(ns, dicts) {
      registered.set(ns, dicts)
      return () => {
        disposed = true
        registered.delete(ns)
      }
    },
    bind(ns) {
      return (key) => {
        const entry = registered.get(ns)
        return entry?.[activeLang]?.[key] ?? key
      }
    },
    getSnapshot() {
      return { locale: activeLang, revision }
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }

  const cleanup = bindLocale({ locale })
  assert.ok(registered.has(LOCALE_NS), 'must register tweakeroo locale namespace')
  assert.ok(registered.get(LOCALE_NS).zh, 'must include zh dictionary')
  assert.ok(registered.get(LOCALE_NS).en, 'must include en dictionary')

  // Default zh
  assert.equal(t('section.label'), '更多设置')
  assert.equal(t('tab.general'), '基础微调')
  assert.equal(t('tab.context'), '上下文管理')
  assert.equal(t('tab.contextCompact'), '上下文')
  assert.equal(t('context.panelTitle'), '增强上下文面板')
  assert.equal(t('general.paste.linesUnit', { n: 15 }), '15 行')
  assert.equal(t('paste.meta', { chars: '1.2k', lines: 20 }), '1.2k字·20行')

  // Switch to en
  activeLang = 'en'
  revision += 1
  for (const fn of listeners) fn()

  assert.equal(t('section.label'), 'More Settings')
  assert.equal(t('tab.general'), 'General')
  assert.equal(t('tab.context'), 'Context Management')
  assert.equal(t('tab.contextCompact'), 'Context')
  assert.equal(t('context.panelTitle'), 'Enhanced Context Panel')
  assert.equal(t('general.paste.linesUnit', { n: 15 }), '15 lines')
  assert.equal(t('paste.meta', { chars: '1.2k', lines: 20 }), '1.2kch · 20L')
  assert.equal(t('pin.action'), 'Pin workspace')
  assert.equal(t('tempWs.menuItem'), 'Work without workspace')

  // Every key in zh exists in en and vice versa.
  const zhKeys = Object.keys(registered.get(LOCALE_NS).zh).sort()
  const enKeys = Object.keys(registered.get(LOCALE_NS).en).sort()
  assert.deepEqual(enKeys, zhKeys, 'zh and en dictionaries must have identical key sets')

  cleanup()
  assert.equal(disposed, true)
})

test('temp workspace directory buttons disable Save when unchanged and Reset when at default', () => {
  const def = 'C:\\Users\\demo\\.dsh\\tweakeroo\\temp-workspaces'

  // Not yet loaded -> both disabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: '', currentDir: '', defaultDir: '', dirSaving: false, dirLoaded: false }),
    { saveDisabled: true, resetDisabled: true },
  )

  // At default (exact match, or trailing slash / slash direction / Windows drive case)
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: def, currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: true },
  )
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'c:/Users/demo/.dsh/tweakeroo/temp-workspaces/', currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: true },
  )

  // At default, user types a custom path -> Save enabled, Reset enabled (to revert input to default)
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'D:\\tmp-chats', currentDir: def, defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: false, resetDisabled: false },
  )

  // Saved custom path, input unchanged -> Save disabled, Reset enabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'D:\\tmp-chats', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: false },
  )
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'd:/tmp-chats/', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: true, resetDisabled: false },
  )

  // Saved custom path, user edits input to another custom path -> both enabled
  assert.deepEqual(
    getTempDirButtonStates({ dirInput: 'E:\\other', currentDir: 'D:\\tmp-chats', defaultDir: def, dirSaving: false, dirLoaded: true }),
    { saveDisabled: false, resetDisabled: false },
  )

  assert.equal(normalizeDirPath('  C:\\Foo\\Bar\\  '), 'c:/foo/bar')
  assert.equal(normalizeDirPath('/tmp/work///'), '/tmp/work')
})

test('settings search filters across all tabs by zh/en title, description, and aliases', () => {
  const { filterSettingsSearch, SETTINGS_SEARCH_INDEX, t } = loadClientModule()
  // Every indexed titleKey and descKey MUST resolve to a real translated string (never a raw key).
  for (const entry of SETTINGS_SEARCH_INDEX) {
    assert.notEqual(t(entry.titleKey), entry.titleKey, `missing i18n titleKey: ${entry.titleKey}`)
    assert.notEqual(t(entry.descKey), entry.descKey, `missing i18n descKey: ${entry.descKey}`)
  }

  assert.deepEqual(filterSettingsSearch(''), [])

  const removeHits = filterSettingsSearch('移除')
  assert.ok(removeHits.some((item) => item.id === 'time-context'))

  const compactHits = filterSettingsSearch('简化')
  assert.ok(compactHits.some((item) => item.id === 'time-context'))

  const polishHits = filterSettingsSearch('润色')
  assert.ok(polishHits.some((item) => item.id === 'prompt-polish' && item.tab === 'general'))

  for (const label of ['文字渐入', '平滑展开', '思考中', '思考结束后']) {
    assert.ok(filterSettingsSearch(label).some(item => item.id === 'smooth-stream' && item.targetTitle === label))
  }
  for (const term of ['平滑节奏预设', '分段', 'Smoothing Preset']) {
    assert.ok(!filterSettingsSearch(term).some(item => item.id === 'smooth-stream'))
  }

  const lanHits = filterSettingsSearch('3081')
  assert.ok(lanHits.some((item) => item.id === 'lan-access' && item.tab === 'general'))

  const soundHits = filterSettingsSearch('提示音')
  assert.ok(soundHits.some((item) => item.tab === 'notify'))

  const contextHits = filterSettingsSearch('system prompt')
  assert.ok(contextHits.some((item) => item.id === 'context-sections' && item.tab === 'context'))

  const timeHits = filterSettingsSearch('time-context')
  assert.equal(timeHits.filter(item => item.id === 'time-context').length, 1)
  assert.equal(timeHits.find(item => item.id === 'time-context').tab, 'context')
  const panelHits = filterSettingsSearch('增强 上下文 面板')
  assert.ok(panelHits.some(item => item.id === 'context-panel' && item.tab === 'context'))

  const multiToken = filterSettingsSearch('局域网 密码')
  assert.ok(multiToken.some((item) => item.id === 'lan-password'))

  assert.deepEqual(filterSettingsSearch('nonexistent-xyz-999'), [])
})

test('SelectDropdown renders custom animated combobox with grouped options and replaces native select', async () => {
  const { createUiPrimitives } = await import('../src/client/ui/primitives/index.js')
  const stateSlots = []
  let cursor = 0
  const statefulReact = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) }
    },
    useRef(init) {
      const idx = cursor++
      if (!(idx in stateSlots)) stateSlots[idx] = { current: init }
      return stateSlots[idx]
    },
    useState(init) {
      const idx = cursor++
      if (!(idx in stateSlots)) stateSlots[idx] = typeof init === 'function' ? init() : init
      const setter = (next) => {
        stateSlots[idx] = typeof next === 'function' ? next(stateSlots[idx]) : next
      }
      return [stateSlots[idx], setter]
    },
    useEffect() {},
  }
  const { SelectDropdown } = createUiPrimitives(statefulReact, null)

  let selected = 'chime'
  const groups = [
    { label: '', options: [{ value: 'none', label: '无' }, { value: 'chime', label: '清脆叮咚' }] },
    { label: '自定义提示音', options: [{ value: 'custom:ding.mp3', label: 'ding.mp3' }] },
  ]
  const renderTree = () => {
    cursor = 0
    return SelectDropdown({
      value: selected,
      groups,
      ariaLabel: '任务完成提示音',
      onChange: (next) => { selected = next },
    })
  }
  const findAll = (node, pred, acc = []) => {
    if (!node || typeof node !== 'object') return acc
    if (pred(node)) acc.push(node)
    for (const c of node.children || []) findAll(c, pred, acc)
    return acc
  }

  const closedTree = renderTree()
  const trigger = findAll(closedTree, (n) => n.props?.role === 'combobox')[0]
  assert.ok(trigger, 'should render combobox trigger button')
  assert.equal(trigger.props['aria-expanded'], false)
  assert.equal(findAll(closedTree, (n) => n.props?.role === 'listbox').length, 0)

  // Force open + mounted to inspect listbox options and selection
  trigger.props.onClick()
  stateSlots[6] = true // mounted
  stateSlots[7] = true // visible
  const openTree = renderTree()
  const listbox = findAll(openTree, (n) => n.props?.role === 'listbox')[0]
  assert.ok(listbox, 'should render listbox menu when open')
  const options = findAll(listbox, (n) => n.props?.role === 'option')
  assert.equal(options.length, 3)
  assert.equal(options[1].props['aria-selected'], true)

  // Clicking third option selects custom sound
  options[2].props.onClick()
  assert.equal(selected, 'custom:ding.mp3')

  // Verify no native <select> remains in settings UI files
  for (const rel of ['src/client/ui/tabs/NotifySoundTab.js', 'src/client/ui/cards/PromptPolishCard.js', 'src/client/ui/cards/LanAccessCard.js']) {
    const src = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
    assert.equal(src.includes("'select'"), false, `${rel} should not use native <select>`)
  }
})
