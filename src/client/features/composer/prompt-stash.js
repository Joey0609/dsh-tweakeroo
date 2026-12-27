/*
 * Adapted from Wine-Red/dsh-prompt-stash v0.3.2 (model, controller, storage,
 * PromptStashButton and PromptStashList), ported to Tweakeroo's client slots.
 * https://github.com/Wine-Red/dsh-prompt-stash/tree/23e587ae2824eca8ffed7804ee012da7a4a4354e
 *
 * MIT License
 *
 * Copyright (c) 2026 dsh-prompt-stash contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { serviceOf } from '../../core/services.js'
import { useLocaleRevision } from '../../core/i18n.js'

const PROMPT_STASH_PREFIX = 'dsh.tweakeroo.promptStash.v1:'
const PROMPT_STASH_LIMIT = 10

// setDraft removes attachment metadata. Paste Dock also clears its in-memory
// entries when a nonempty draft becomes empty, so never stash its tokens.
export function promptStashBlock(input) {
  if (input?.phase !== 'plain' || typeof input.draft !== 'string') return 'busy'
  if (input.attachmentIds?.length || input.occurrences?.length || input.attachments?.length ||
      /【字段\d+】|\[paste: [^\n]+\(\d+L\)\]/.test(input.draft)) return 'rich'
  if (input.draft && !input.draft.trim()) return 'empty'
  return null
}

// Isolate each session in browser storage, never in the Host-synced settings.
export function createPromptStash(win) {
  const listeners = new Set()
  const rotation = new Map()
  const cards = new Map()
  let revision = 0
  let notice = null
  const notify = (sessionId, error) => {
    notice = error ? { sessionId, error } : null
    revision++
    for (const callback of listeners) callback()
    return !error
  }
  function readRaw(sessionId) {
    return win.localStorage.getItem(PROMPT_STASH_PREFIX + sessionId)
  }
  function parse(raw) {
    const list = raw === null ? [] : JSON.parse(raw)
    if (!Array.isArray(list) || list.some(item => !item || typeof item.id !== 'string' ||
        typeof item.text !== 'string' || !item.text.trim() || !Number.isFinite(item.createdAt))) {
      throw new Error('Invalid prompt stash')
    }
    return list
  }
  function write(sessionId, list) {
    const key = PROMPT_STASH_PREFIX + sessionId
    const raw = list.length ? JSON.stringify(list) : null
    if (raw !== null) win.localStorage.setItem(key, raw)
    else win.localStorage.removeItem(key)
    return raw
  }
  function run(sessionId, command, input, actions, targetId) {
    if (!sessionId) return false
    let failure = 'storage'
    try {
      let snapshot = readRaw(sessionId)
      const entries = parse(snapshot)
      if (command === 'clear' || command === 'delete') {
        write(sessionId, command === 'clear' ? [] : entries.filter(item => item.id !== targetId))
        rotation.delete(sessionId)
        return notify(sessionId)
      }
      const blocked = promptStashBlock(input)
      if (blocked) return notify(sessionId, blocked)
      // A user can remove the text marker while its Paste Dock card is still live.
      if (cards.get(sessionId)?.querySelector?.('[data-dsh-tweakeroo-paste-dock="1"]')) {
        return notify(sessionId, 'rich')
      }
      const draft = input.draft
      const rotate = command === 'shortcut' && entries.length && rotation.get(sessionId) === draft
      if (command === 'shortcut') command = !draft || rotate ? 'restore' : 'stash'
      const target = targetId === undefined ? entries[0] : entries.find(item => item.id === targetId)
      if (command === 'stash' && !draft) return false
      if (command !== 'stash' && !target) return notify(sessionId, 'missing')
      if (command === 'restore' && draft && !rotate) return false // require explicit swap
      if (typeof actions?.setDraft !== 'function') return notify(sessionId, 'editor')
      let staged = entries
      let current
      if (draft) {
        // Only reuse an unfinished copy, never an intentionally repeated draft
        // or the entry that will be removed by a swap.
        const previous = rotate ? entries.at(-1) : entries[0]
        if (previous?.pending === true && previous.text === draft &&
            (command === 'stash' || previous !== target)) {
          current = previous
        } else {
          const createdAt = Date.now()
          const id = win.crypto?.randomUUID?.() ?? `${createdAt}-${Math.random().toString(36).slice(2)}`
          current = { id, text: draft, createdAt, pending: true }
          staged = rotate ? [...entries, current] : [current, ...entries]
          // Persist every draft before setDraft can clear the editor or throw.
          snapshot = write(sessionId, staged)
        }
      }
      failure = 'editor'
      if (actions.setDraft(command === 'stash' ? '' : target.text) === false) return notify(sessionId, failure)
      rotation.delete(sessionId)
      // Only evict or consume entries after success, and never replace a list
      // changed by another editor during setDraft with our stale snapshot.
      failure = 'duplicate'
      if (readRaw(sessionId) !== snapshot) return notify(sessionId, 'changed')
      if (current) delete current.pending
      const committed = command === 'stash'
        ? staged.slice(0, PROMPT_STASH_LIMIT)
        : staged.filter(item => item.id !== target.id)
      write(sessionId, committed)
      if (command !== 'stash' && committed.length) rotation.set(sessionId, target.text)
      return notify(sessionId)
    } catch {
      // Never clear on a failed storage write, or remove an unrestored draft.
      return notify(sessionId, failure)
    }
  }
  const onStorage = event => {
    if (event.key === null || event.key?.startsWith(PROMPT_STASH_PREFIX)) {
      rotation.clear()
      notify()
    }
  }
  win?.addEventListener?.('storage', onStorage)
  return {
    run,
    bindCard(sessionId, card) {
      cards.set(sessionId, card)
      return () => {
        if (cards.get(sessionId) !== card) return
        cards.delete(sessionId)
        rotation.delete(sessionId)
      }
    },
    snapshot: () => revision,
    subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback) },
    view(sessionId) {
      try { return { entries: parse(readRaw(sessionId)), error: notice?.sessionId === sessionId ? notice.error : null } }
      catch { return { entries: [], error: notice?.sessionId === sessionId ? notice.error : null } }
    },
    dismiss: () => notify(),
    dispose() {
      win?.removeEventListener?.('storage', onStorage)
      cards.clear()
      rotation.clear()
      listeners.clear()
    },
  }
}

export const stashArchivePath = 'M5 8h14v11H5zM4 4h16v4H4zM10 12h4'
export const stashTrashPath = 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
const PROMPT_STASH_LABELS = {
  zh: {
    stash: '暂存草稿', restore: '恢复草稿', title: '暂存箱', remove: '删除', clear: '清空',
    confirm: '确认清空', swap: '暂存当前并恢复', cancel: '取消', close: '关闭',
    busy: '输入框暂不可用', empty: '没有可暂存的文字', rich: '仅支持无附件、文件引用和粘贴卡片的纯文本',
    storage: '无法读写本地暂存箱', editor: '输入框更新失败，暂存副本已保留',
    duplicate: '输入框已更新，暂存箱清理失败，草稿副本已保留', missing: '该草稿已移除',
    changed: '输入框已更新，暂存箱内容有变动，请核对草稿。',
  },
  en: {
    stash: 'Stash draft', restore: 'Restore draft', title: 'Stash', remove: 'Delete', clear: 'Clear',
    confirm: 'Confirm clear', swap: 'Stash current and restore', cancel: 'Cancel', close: 'Close',
    busy: 'Composer unavailable', empty: 'No text to stash', rich: 'Plain text only, without attachments, file references or paste cards',
    storage: 'Cannot access local stash', editor: 'Editor update failed. Stashed copy retained.',
    duplicate: 'Editor updated, but stash cleanup failed. Draft copies retained.', missing: 'Draft already removed',
    changed: 'Editor updated. The stash changed during the update. Check your drafts.',
  },
}

const PROMPT_STASH_CSS = `
.tk-stash { font-size:13px; color:var(--dsw-alias-label-primary,inherit); min-width:0; }
.tk-stash-panel { --inset:var(--dsh-composer-dock-inset,8px); --edge:var(--dsw-alias-border-l1,#8883);
  box-sizing:border-box;flex:none;width:calc(100% - 2 * (var(--dsh-composer-side-clearance,16px) + var(--inset)));
  max-width:calc(var(--dsh-composer-card-max-width,100%) - 2 * var(--inset));padding:0 var(--inset);
  margin:0 auto calc(-3px - var(--dsh-composer-stack-gap,6px)) }
.tk-stash-surface { background:var(--dsw-specific-menu,Canvas);backdrop-filter:var(--dsw-menu-backdrop-filter,none);border:1px solid var(--edge);border-bottom:0;border-radius:var(--dsw-radius-lg,12px) var(--dsw-radius-lg,12px) 0 0;overflow:hidden;padding-bottom:3px }
.tk-stash-panel[data-queued=true] .tk-stash-surface {border-radius:0}
.tk-stash button { border:0; color:inherit; font:inherit; background:transparent; border-radius:9px; padding:5px 8px; min-height:30px; cursor:pointer; transition:background-color .15s ease; }
.tk-stash button:focus-visible { outline:2px solid var(--dsw-focus-ring-color,currentColor); outline-offset:-2px; }
.tk-stash button:disabled { opacity:.5; cursor:default; }
.tk-stash .tk-stash-action { display:inline-flex;align-items:center;gap:5px;white-space:nowrap;height:30px;padding:0 11px;border-radius:16px;background:var(--dsw-specific-selector,#8882) }
.tk-stash button:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover-solid,rgba(128,128,128,.19)); }
.tk-stash-row { display:flex;align-items:center;gap:3px;padding:2px 5px;flex-wrap:wrap }
.tk-stash-row button {box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:28px;line-height:18px;padding:3px 7px;border-radius:6px}
.tk-stash-row .tk-stash-grow {justify-content:flex-start}
.tk-stash-row svg {flex:none;color:var(--dsw-alias-label-secondary,inherit)}
.tk-stash-row .tk-stash-heading {font-weight:600;gap:6px}
.tk-stash-row .tk-stash-icon {width:28px;padding:0}
.tk-stash-row .tk-stash-entry {gap:10px;padding:3px 8px;position:relative}
.tk-stash-entry time {flex:none;width:min(30%,60px);font-size:12px;color:var(--dsw-alias-label-secondary,inherit);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tk-stash-entry span {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tk-stash-list .tk-stash-row:first-child .tk-stash-entry:before {content:'';position:absolute;left:0;top:50%;transform:translateY(-50%);height:16px;width:2px;border-radius:2px;background:var(--ds-accent-primary,#78a6ff)}
.tk-stash-list {border-top:1px solid var(--edge);padding-block:2px}
.tk-stash-list .tk-stash-row {padding-block:1px}
.tk-stash-grow { flex:1; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-align:start; }
.tk-stash-list { max-height:min(30vh,240px); overflow:auto; animation:tk-stash-enter .16s ease-out; }
@keyframes tk-stash-enter { from { opacity:0; transform:translateY(3px); } }
@media (pointer:coarse) { .tk-stash button { min-height:44px; } .tk-stash-row .tk-stash-icon {width:44px} }
@media (prefers-reduced-motion:reduce) { .tk-stash-list { animation:none; } .tk-stash button { transition:none; } }`

function PromptStashCell({ sessionId, inputActions, useInput, controller, locale, dock }) {
  const h = React.createElement
  const input = useInput(state => state)
  useLocaleRevision(React)
  const lang = locale?.getSnapshot?.()
  const text = PROMPT_STASH_LABELS[/^en/i.test(lang?.locale ?? lang?.active ?? lang?.language) ? 'en' : 'zh']
  const revision = React.useSyncExternalStore(controller.subscribe, controller.snapshot)
  const [open, setOpen] = React.useState(true)
  const { entries, entryCount, error } = React.useMemo(() => {
    const { entries, error } = controller.view(sessionId)
    // Only the expanded list needs to retain the full draft strings.
    return { entries: dock && open ? entries : null, entryCount: entries.length, error }
  }, [revision, sessionId, controller, dock, open])
  const en = text === PROMPT_STASH_LABELS.en
  const [now, setNow] = React.useState(Date.now)
  const ticking = dock && open && entryCount > 0
  React.useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [ticking])
  const age = stamp => {
    const minutes = Math.floor((now - stamp) / 60000)
    if (minutes < 1) return en ? 'Just now' : '刚刚'
    if (minutes < 60) return en ? `${minutes}m ago` : `${minutes} 分钟前`
    if (minutes < 1440) return en ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 60)} 小时前`
    return en ? `${Math.floor(minutes / 1440)}d ago` : `${Math.floor(minutes / 1440)} 天前`
  }
  const [pending, setPending] = React.useState(null)
  const ref = React.useRef(null)
  const blocked = promptStashBlock(input)
  const execute = (command, id) => {
    setPending(null)
    return controller.run(sessionId, command, input, inputActions, id)
  }
  // Rotation belongs to the mounted editor, not to each keystroke's listener.
  React.useEffect(() => {
    if (dock) return
    const card = ref.current?.closest('[data-composer-card]')
    if (card) return controller.bindCard(sessionId, card)
  }, [controller, dock, sessionId])
  React.useEffect(() => {
    if (dock) return
    const card = ref.current?.closest('[data-composer-card]')
    if (!card) return
    const listener = event => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.shiftKey || event.altKey ||
          !(event.ctrlKey || event.metaKey) || event.key?.toLowerCase() !== 's' ||
          !event.target?.closest?.('[contenteditable="true"]') || (!input?.draft && !entryCount)) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) controller.run(sessionId, 'shortcut', input, inputActions)
    }
    card.addEventListener('keydown', listener, true)
    return () => card.removeEventListener('keydown', listener, true)
  }, [controller, dock, input, inputActions, sessionId, entryCount])
  const button = (label, onClick, props = {}) => h('button', { type: 'button', onClick, ...props }, label)
  const icon = path => h('svg', { width:16, height:16, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:1.6, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':true }, h('path', { d:path }))
  const box = icon(stashArchivePath)
  if (!dock) {
    const label = blocked ? text[blocked] : input.draft ? text.stash : entryCount ? text.restore : text.empty
    return h('span', { ref, className: 'tk-stash' }, h('style', null, PROMPT_STASH_CSS),
      button(h(React.Fragment, null, box, !input.draft && entryCount ? (en ? 'Restore' : '恢复') : (en ? 'Stash' : '暂存')),
      () => execute(input.draft ? 'stash' : 'restore'), {
        className: 'tk-stash-action', 'aria-label': label, title: `${label} (Ctrl/Cmd+S)`, disabled: !!blocked || (!input.draft && !entryCount),
      }))
  }
  if (!entryCount && !error) return null
  const count = en ? `${entryCount} stashed prompt${entryCount === 1 ? '' : 's'}` : `已暂存 ${entryCount} 条提示词`
  const toggle = () => { setOpen(!open); setPending(null) }
  return h('section', { className: 'tk-stash tk-stash-panel', 'aria-label': text.title, 'data-queued': !!(input.queue?.length || input.pendingQueue?.length) },
    h('div', { className:'tk-stash-surface' },
    error && h('div', { className: 'tk-stash-row', role: 'alert' }, text[error], button(text.close, controller.dismiss)),
    entryCount > 0 && h('div', { className: 'tk-stash-row' },
      button(h(React.Fragment, null, box, count), toggle, { className: 'tk-stash-grow tk-stash-heading', 'aria-expanded': open }),
      button(text.clear, () => { setOpen(true); setPending('clear') }),
      button(icon(open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'), toggle, {className:'tk-stash-icon', 'aria-label':count, 'aria-expanded':open})),
    entries?.length > 0 && h('div', { className: 'tk-stash-list' },
      pending === 'clear' && h('div', { className: 'tk-stash-row' }, button(text.confirm, () => execute('clear')), button(text.cancel, () => setPending(null))),
      entries.map(entry => h('div', { key: entry.id, className: 'tk-stash-row' },
        button(h(React.Fragment, null, h('time', {title:new Date(entry.createdAt).toLocaleString()}, age(entry.createdAt)), h('span', null, entry.text)), () => input.draft ? setPending(entry.id) : execute('restore', entry.id), {
          className: 'tk-stash-grow tk-stash-entry', title: blocked ? text[blocked] : entry.text, disabled: !!blocked,
          'aria-label': `${text.restore}: ${entry.text}`,
        }),
        pending === entry.id ? h(React.Fragment, null,
          button(text.swap, () => execute('swap', entry.id), { disabled: !!blocked }), button(text.cancel, () => setPending(null)))
          : button(icon(stashTrashPath), () => execute('delete', entry.id), { className:'tk-stash-icon', title:text.remove, 'aria-label': `${text.remove}: ${entry.text}` }))))))
}

export function installPromptStash(ctx, settingsStore) {
  const slots = serviceOf(ctx, 'slots')
  if (!slots?.register || !settingsStore) return () => {}
  const locale = serviceOf(ctx, 'locale')
  let release = null
  function sync() {
    if (!settingsStore.getSnapshot().promptStash) {
      release?.()
      release = null
      return
    }
    if (release) return
    const controller = createPromptStash(globalThis.window)
    const disposers = [controller.dispose]
    release = () => { for (const dispose of disposers.splice(0).reverse()) dispose?.() }
    try {
      for (const dock of [false, true]) {
        const name = dock ? 'conversation.input.dock' : 'conversation.input.left'
        const register = () => slots.register({ name, id: 'tweakeroo-prompt-stash', order: dock ? 30 : 20 },
          props => props.sessionId && props.useInput && props.inputActions?.setDraft
            ? React.createElement(PromptStashCell, { ...props, key: props.sessionId, controller, locale, dock }) : null)
        disposers.push(slots.inject ? slots.inject(name, register) : register())
      }
    } catch (error) {
      release()
      release = null
      ctx.logger?.warn?.('tweakeroo: prompt stash unavailable', error)
    }
  }
  const unsubscribe = settingsStore.subscribe(sync)
  sync()
  return () => { unsubscribe(); release?.(); release = null }
}
