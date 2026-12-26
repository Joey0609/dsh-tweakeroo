import test from 'node:test'
import assert from 'node:assert/strict'
import { createPromptStash, installPromptStash, promptStashBlock } from '../src/client/features/composer/prompt-stash.js'

function fixture(count = 0) {
  const storage = new Map()
  const win = new EventTarget()
  win.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const controller = createPromptStash(win)
  const input = { draft: '', phase: 'plain', attachmentIds: [], occurrences: [] }
  const actions = { setDraft: text => { input.draft = text } }
  const run = (cmd, id, session = 'a') => controller.run(session, cmd, input, actions, id)
  const entries = (session = 'a') => controller.view(session).entries
  for (let n = 0; n < count; n++) {
    input.draft = `  draft ${n}\n`
    assert.equal(run('stash'), true)
  }
  return { win, storage, controller, input, actions, run, entries }
}

test('stash: capacity eviction happens only after the editor succeeds', () => {
  const { win, input, actions, run, entries } = fixture(10)
  const before = entries()
  const draft = '  eleventh draft\n'
  input.draft = draft
  const snapshots = []
  actions.setDraft = text => { snapshots.push(entries()); input.draft = text }
  assert.equal(run('stash'), true)
  assert.equal(snapshots.length, 1)
  assert.equal(snapshots[0][0].text, draft)
  assert.deepEqual(snapshots[0].slice(1), before)
  assert.equal(input.draft, '')
  assert.equal(entries().length, 10)
  assert.equal(entries()[0].text, draft)
  assert.deepEqual(entries().slice(1), before.slice(0, 9))
  assert.deepEqual(createPromptStash(win).view('a').entries, entries())
})

for (const command of ['stash', 'shortcut', 'swap']) {
  for (const mode of ['returns false', 'throws']) {
    test(`stash: full ${command} preserves every saved draft when setDraft ${mode}`, () => {
      const { win, controller, input, actions, run, entries } = fixture(10)
      const before = entries()
      const draft = '  keep this too\n'
      input.draft = draft
      let calls = 0
      actions.setDraft = () => {
        calls++
        if (mode === 'throws') throw new Error('editor unavailable')
        return false
      }
      assert.equal(run(command, command === 'swap' ? before.at(-1).id : undefined), false)
      assert.equal(calls, 1)
      assert.equal(controller.view('a').error, 'editor')
      assert.equal(input.draft, draft)
      assert.equal(entries().length, 11)
      assert.equal(entries()[0].text, draft)
      assert.deepEqual(entries().slice(1), before)
      const reloaded = createPromptStash(win)
      assert.deepEqual(reloaded.view('a').entries, entries())
      // The oldest draft must still be recoverable after a reload.
      input.draft = ''
      assert.equal(reloaded.run('a', 'restore', input, {
        setDraft: text => { input.draft = text },
      }, before.at(-1).id), true)
      assert.equal(input.draft, before.at(-1).text)
      assert.equal(reloaded.view('a').entries.length, 10)
    })
  }
}

test('stash: retrying a full stash after failures and reload evicts only one old draft', () => {
  const { win, input, actions, run, entries } = fixture(10)
  const before = entries()
  const setDraft = actions.setDraft
  input.draft = 'eleventh'
  actions.setDraft = () => false
  assert.equal(run('shortcut'), false)
  const saved = entries()
  assert.equal(run('stash'), false)
  assert.deepEqual(entries(), saved)
  const reloaded = createPromptStash(win)
  assert.equal(reloaded.run('a', 'stash', input, { setDraft }), true)
  assert.equal(input.draft, '')
  assert.equal(entries()[0].text, 'eleventh')
  assert.deepEqual(entries().slice(1), before.slice(0, 9))
  // An intentional second stash of identical text is a separate draft.
  input.draft = 'eleventh'
  assert.equal(reloaded.run('a', 'stash', input, { setDraft }), true)
  assert.deepEqual(entries().slice(0, 2).map(row => row.text), ['eleventh', 'eleventh'])
  assert.notEqual(entries()[0].id, entries()[1].id)
})

test('stash: retrying the last slot does not displace older drafts', () => {
  const { win, input, run, entries } = fixture(9)
  const before = entries()
  input.draft = 'last slot'
  assert.equal(createPromptStash(win).run('a', 'stash', input, { setDraft: () => false }), false)
  assert.equal(run('stash'), true)
  assert.equal(entries()[0].text, 'last slot')
  assert.deepEqual(entries().slice(1), before)
})

for (const cmd of ['swap', 'shortcut']) {
  test(`stash: retrying a ${cmd} restores the target once and keeps the intended order`, () => {
    const { input, actions, run, entries } = fixture(10)
    if (cmd === 'shortcut') assert.equal(run('shortcut'), true)
    else input.draft = 'replacement'
    const draft = input.draft
    const before = entries()
    const target = cmd === 'shortcut' ? before[0] : before.at(-1)
    const setDraft = actions.setDraft
    actions.setDraft = () => false
    const id = cmd === 'swap' ? target.id : undefined
    assert.equal(run(cmd, id), false)
    actions.setDraft = setDraft
    assert.equal(run(cmd, id), true)
    assert.equal(input.draft, target.text)
    const rest = before.filter(item => item.id !== target.id).map(item => item.text)
    assert.deepEqual(entries().map(item => item.text),
      cmd === 'shortcut' ? [...rest, draft] : [draft, ...rest])
  })
}

test('stash: a throw after clearing the editor leaves all drafts recoverable', () => {
  const { input, actions, run, entries } = fixture(10)
  const before = entries()
  input.draft = 'recover even after a partial update'
  actions.setDraft = text => { input.draft = text; throw new Error('editor unavailable') }
  assert.equal(run('stash'), false)
  assert.equal(input.draft, '')
  assert.equal(entries()[0].text, 'recover even after a partial update')
  assert.deepEqual(entries().slice(1), before)
})

test('stash: capacity cleanup does not overwrite a concurrent deletion', () => {
  const { win, controller, input, actions, run, entries } = fixture(10)
  const other = createPromptStash(win)
  const removed = entries()[1]
  input.draft = 'eleventh'
  let concurrent
  actions.setDraft = text => {
    input.draft = text
    other.run('a', 'delete', null, null, removed.id)
    concurrent = entries()
  }
  assert.equal(run('stash'), false)
  assert.equal(controller.view('a').error, 'changed')
  assert.equal(concurrent.some(row => row.id === removed.id), false)
  assert.deepEqual(entries(), concurrent)
})

test('stash: full staging write failure leaves storage and editor unchanged', () => {
  const { win, storage, controller, input, actions, run, entries } = fixture(10)
  const before = entries()
  const rawBefore = [...storage]
  input.draft = 'keep in editor'
  let calls = 0
  actions.setDraft = () => { calls++ }
  win.localStorage.setItem = () => { throw new Error('quota exceeded') }
  assert.equal(run('stash'), false)
  assert.equal(controller.view('a').error, 'storage')
  assert.equal(calls, 0)
  assert.equal(input.draft, 'keep in editor')
  assert.deepEqual(entries(), before)
  assert.deepEqual([...storage], rawBefore)
})

test('stash: failed capacity cleanup keeps all drafts and a later stash can finish', () => {
  const { win, controller, input, run, entries } = fixture(10)
  const before = entries()
  const setItem = win.localStorage.setItem
  let writes = 0
  win.localStorage.setItem = (key, value) => {
    if (++writes === 2) throw new Error('cleanup unavailable')
    return setItem(key, value)
  }
  input.draft = 'eleventh'
  assert.equal(run('stash'), false)
  assert.equal(writes, 2)
  assert.equal(controller.view('a').error, 'duplicate')
  assert.equal(input.draft, '')
  assert.equal(entries()[0].text, 'eleventh')
  assert.deepEqual(entries().slice(1), before)
  assert.deepEqual(createPromptStash(win).view('a').entries, entries())
  win.localStorage.setItem = setItem
  input.draft = 'twelfth'
  assert.equal(run('stash'), true)
  assert.equal(controller.view('a').error, null)
  assert.equal(input.draft, '')
  assert.equal(entries().length, 10)
  assert.deepEqual(entries().map(item => item.text), ['twelfth', 'eleventh', ...before.slice(0, 8).map(item => item.text)])
})

test('stash: browser-local, per-session, bounded LIFO with exact text and persistence', () => {
  const { win, input, run, entries } = fixture()
  for (let n = 0; n < 12; n++) {
    input.draft = `  draft ${n}\n`
    assert.equal(run('stash'), true)
    assert.equal(input.draft, '')
  }
  assert.equal(entries().length, 10)
  assert.equal(entries().at(-1).text, '  draft 2\n')
  assert.deepEqual(entries('b'), [])
  assert.deepEqual(createPromptStash(win).view('a').entries, entries())
  assert.equal(run('restore'), true)
  assert.equal(input.draft, '  draft 11\n')
  assert.equal(entries().length, 9)
})

test('stash: shortcut restores and rotates untouched drafts, edits push instead', () => {
  const { input, run, entries } = fixture()
  for (const text of ['alpha', 'beta', 'gamma']) {
    input.draft = text
    run('shortcut')
  }
  for (const text of ['gamma', 'beta', 'alpha', 'gamma']) {
    assert.equal(run('shortcut'), true)
    assert.equal(input.draft, text)
    assert.equal(entries().length, 2)
  }
  input.draft += '!'
  run('shortcut')
  assert.equal(input.draft, '')
  assert.equal(entries()[0].text, 'gamma!')
})

test('stash: rotating drafts is scoped to the mounted editor and leaves saved entries intact on unmount', () => {
  const { controller, input, run, entries } = fixture()
  const bind = () => controller.bindCard('a', { querySelector: () => null })
  const old = bind()
  for (const text of ['first', 'second', 'third']) {
    input.draft = text
    run('stash')
  }
  const current = bind()
  run('shortcut')
  old() // late cleanup from a replaced editor must not affect its replacement
  run('shortcut')
  assert.equal(input.draft, 'second')
  current()
  assert.deepEqual(entries().map(x => x.text), ['first', 'third'])
  const done = bind()
  run('shortcut')
  assert.equal(input.draft, '')
  assert.deepEqual(entries().map(x => x.text), ['second', 'first', 'third'])
  done()
  controller.dispose()
})

test('stash: busy composer, whitespace, attachments, file references and Paste Dock block both directions', () => {
  const { input, run, entries, controller } = fixture()
  input.draft = 'safe'
  run('stash')
  for (const patch of [{ phase: 'edit' }, { draft: ' ' }, { attachmentIds: ['image'] }, { occurrences: [{}] },
    { attachments: [{}] }, { draft: 'before【字段12】after' }, { draft: '[paste: log.txt (90L)]' }]) {
    const state = { ...input, ...patch }
    assert.ok(promptStashBlock(state))
    for (const cmd of ['stash', 'swap', 'restore', 'shortcut']) {
      let touched = false
      assert.equal(controller.run('a', cmd, state, { setDraft() { touched = true } }), false)
      assert.equal(touched, false)
      assert.equal(entries()[0].text, 'safe')
    }
  }
})

test('stash: a remaining Paste Dock card blocks stash after its inline marker is removed', () => {
  const { controller, input, run } = fixture()
  const unbind = controller.bindCard('a', { querySelector: selector => selector.includes('paste-dock') })
  input.draft = 'keep'
  assert.equal(run('stash'), false)
  assert.equal(input.draft, 'keep')
  unbind()
  assert.equal(run('stash'), true)
})

test('stash: nonempty restore requires explicit swap, full-stack swap keeps every other draft', () => {
  const { input, run, entries, storage } = fixture()
  for (let i = 0; i < 10; i++) { input.draft = String(i); run('stash') }
  const oldest = entries().at(-1)
  input.draft = 'now'
  assert.equal(run('restore', oldest.id), false)
  assert.equal(input.draft, 'now')
  assert.equal(run('swap', oldest.id), true)
  assert.equal(input.draft, '0')
  assert.equal(entries().length, 10)
  assert.equal(entries()[0].text, 'now')
  run('delete', entries()[0].id)
  assert.equal(entries().length, 9)
  run('clear')
  assert.equal(storage.size, 0)
})

test('stash: failed storage never clears composer; failed editor and cleanup preserve target', () => {
  const { input, run, entries, win, actions, controller } = fixture()
  input.draft = 'recover me'
  const original = win.localStorage.setItem
  win.localStorage.setItem = () => { throw new Error('full') }
  assert.equal(run('stash'), false)
  assert.equal(input.draft, 'recover me')
  win.localStorage.setItem = original
  run('stash')
  actions.setDraft = () => { throw new Error('editor unavailable') }
  assert.equal(run('restore'), false)
  assert.equal(entries()[0].text, 'recover me')
  actions.setDraft = text => { input.draft = text }
  win.localStorage.removeItem = () => { throw new Error('unavailable') }
  assert.equal(run('restore'), false)
  assert.equal(controller.view('a').error, 'duplicate')
  assert.equal(input.draft, entries()[0].text)
})

test('stash: corrupt storage cannot be overwritten and storage events stop after disposal', () => {
  const { storage, input, run, win, controller } = fixture()
  input.draft = 'hello'
  run('stash')
  const key = [...storage.keys()][0]
  storage.set(key, '{broken')
  input.draft = 'keep'
  assert.equal(run('stash'), false)
  assert.equal(input.draft, 'keep')
  assert.equal(storage.get(key), '{broken')
  let updates = 0
  controller.subscribe(() => updates++)
  const event = Object.assign(new Event('storage'), { key })
  win.dispatchEvent(event)
  assert.equal(updates, 1)
  controller.dispose()
  win.dispatchEvent(event)
  assert.equal(updates, 1)
})

test('stash: opt-in slots install exactly once and clean up on disable and dispose', () => {
  let promptStash = false
  let listener
  const cells = new Set()
  const slots = {
    inject: (_, register) => register(),
    register({ name }) { assert.ok(!cells.has(name)); cells.add(name); return () => cells.delete(name) },
  }
  const dispose = installPromptStash({ slots }, {
    getSnapshot: () => ({ promptStash }), subscribe(fn) { listener = fn; return () => { listener = null } },
  })
  assert.equal(cells.size, 0)
  promptStash = true
  listener(); listener()
  assert.deepEqual([...cells], ['conversation.input.left', 'conversation.input.dock'])
  promptStash = false
  listener()
  assert.equal(cells.size, 0)
  promptStash = true
  listener()
  dispose()
  assert.equal(cells.size, 0)
  assert.equal(listener, null)
})
