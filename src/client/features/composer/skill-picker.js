import { serviceOf } from '../../core/services.js'
import { t, useLocaleRevision } from '../../core/i18n.js'
import { composerCircleCss, syncComposerCircle } from './quick-attach.js'
import { indexSkills, searchSkills } from './skill-search.js'
import { workspacePinSvg, WORKSPACE_PIN_IDLE, WORKSPACE_PIN_HOVER } from '../workspace/pin-ui.js'

export const SKILL_WAND_PATH = 'M1.5 12.5 9 5l2 2-7.5 7.5z M7 7l2 2 M4 1.5v4 M2 3.5h4 M12.5 1v3 M11 2.5h3 M12.5 10v4 M10.5 12h4'

// The slot order (-20, -15, -10) mirrors the visual and keyboard order.
const skillPickerCss = `
div:has(> button.dsh-tk-skill-btn) > .dsh-tk-attach-btn {order:-3}
div:has(> input[type="file"]):has(> button.dsh-tk-skill-btn) > button:first-of-type {order:-4}
.tw-skills {position:fixed;inset:auto;margin:0;border:0;height:auto;z-index:2147483000;box-sizing:border-box;
  width:min(390px,calc(100vw - 24px));display:flex;flex-direction:column;gap:8px;padding:12px;overflow:auto;
  border-radius:var(--dsw-radius-lg,14px);background:var(--dsw-specific-menu,Canvas);backdrop-filter:var(--dsw-menu-backdrop-filter);
  color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent,0 6px 24px #0002);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);
  font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.5}
.tw-skills header,.tw-skills label {display:flex;align-items:center;gap:8px;padding:0 6px;font-weight:500;flex:none}
.tw-skills svg {flex:none}
.tw-skills button {display:grid;place-items:center;margin-left:auto;width:26px;height:26px;background:transparent;border:0;border-radius:6px;color:inherit;cursor:pointer}
.tw-skills label {padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;color:var(--dsw-alias-label-secondary)}
.tw-skills label:focus-within {border-color:var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tw-skills input {background:transparent;color:var(--dsw-alias-label-primary);border:none;outline:none;min-width:0;flex:1;height:34px;font:inherit;font-weight:400}
.tw-skills [role=grid] {overflow:auto;overscroll-behavior:contain;min-height:48px}
.tw-skills [role=row] {display:flex;align-items:center;cursor:pointer;border-radius:8px;padding:0 6px 0 10px;overflow-wrap:anywhere;font-weight:500;transition:background-color .12s}
.tw-skills [role=gridcell]:first-child {flex:1;min-width:0;padding:7px 6px 7px 0}
.tw-skills .tw-skill-pin {width:30px;height:30px;color:${WORKSPACE_PIN_IDLE}}
.tw-skills .tw-skill-pin:is(:hover,:focus-visible) {color:${WORKSPACE_PIN_HOVER}}
.tw-skills button:hover,.tw-skills [aria-selected=true] {background:var(--dsw-alias-interactive-bg-hover-solid,var(--dsw-specific-selector))}
.tw-skills small,.tw-skills [role=status] {font-size:12px;font-weight:400;color:var(--dsw-alias-label-secondary)}
.tw-skills small {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.tw-skills [role=status] {text-align:center;padding:12px}
@media(prefers-reduced-motion:no-preference){.tw-skills{animation:tw-skills-enter .15s ease-out}@keyframes tw-skills-enter{from{opacity:0;transform:translateY(5px)}}}
`

function skillGlyph(d) {
  return React.createElement('svg',{width:15,height:15,viewBox:'0 0 16 16',fill:'none','aria-hidden':true,style:{display:'block',flexShrink:0}},
    React.createElement('path',{d,stroke:'currentColor',strokeWidth:1.5,strokeLinecap:'round',strokeLinejoin:'round'}))
}

export async function sessionSkills(ctx, sessionId, signal) {
  // Accessing remote.skills through the namespace proxy requires an inject
  // declaration. Resolve the optional service directly, only on menu open.
  const sessions = ctx.get('sessions')
  if (sessions?.subagentAddress?.(sessionId) != null) return []
  const load = async () => {
    signal.throwIfAborted()
    const api = ctx.get('remote:skills')
    if (!api?.list) throw new Error('SKILLS_UNAVAILABLE')
    const result = await api.list({sessionId},signal)
    signal.throwIfAborted()
    if (!result.ok) throw new Error(result.error?.code || 'SKILLS_REQUEST_FAILED')
    if (!Array.isArray(result.value?.skills)) throw new Error('SKILLS_INVALID')
    return result.value.skills
  }
  if (!sessions?.using) return load()
  return sessions.using(sessionId,{source:'skillCatalog',signal},reference=>{
    if (reference.binding.session.getSnapshot().openState !== 'open') throw new Error('SESSION_NOT_OPEN')
    return load()
  })
}

export function insertSkill(actions, name) {
  // DSH resolves leading /name. Never overwrite a selection or replace the
  // document: attachments, reference chips and the current text must survive.
  const span = actions.captureInsertion()
  return actions.insertText(`/${name} `,{...span,start:0,end:0})
}

const skillPinKey = 'dsh-tweakeroo:pinned-skills'
export function createSkillPins(storage,win) {
  const listeners = new Set()
  function readPins() {
    try {
      const names = JSON.parse(storage?.getItem(skillPinKey) || '[]')
      return new Set(Array.isArray(names) ? names.filter(n=>typeof n==='string' && n) : [])
    } catch { return new Set() }
  }
  let current = readPins()
  function publish(next) {
    current = next
    for (const fn of listeners) fn()
  }
  function changed(e) { if (e.key === skillPinKey) publish(readPins()) }
  return {
    getSnapshot:()=>current,
    subscribe(fn) {
      if (!listeners.size) {
        win?.addEventListener('storage',changed)
        current = readPins()
      }
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
        if (!listeners.size) win?.removeEventListener('storage',changed)
      }
    },
    toggle(name) {
      const next = new Set(current)
      if (!next.delete(name)) next.add(name)
      storage?.setItem(skillPinKey,JSON.stringify([...next]))
      publish(next)
    },
  }
}

function SkillMenu({anchor,ctx,sessionId,inputActions,close,pins}) {
  const R = React, h = R.createElement
  const id = R.useId(), panel = R.useRef(null), field = R.useRef(null), list = R.useRef(null)
  const [query,setQuery] = R.useState(''), [active,setActive] = R.useState(0)
  const [catalog,setCatalog] = R.useState(null), [error,setError] = R.useState('')
  const pinned = R.useSyncExternalStore(pins.subscribe,pins.getSnapshot)
  const results = R.useMemo(() => searchSkills(catalog || [],query).sort((a,b)=>
    Number(pinned.has(b.name))-Number(pinned.has(a.name))),[catalog,query,pinned])
  const label = key => t(`skillPicker.${key}`)
  R.useEffect(() => {
    const request = new AbortController()
    sessionSkills(ctx,sessionId,request.signal).then(skills => {
      if (request.signal.aborted) return
      try { setCatalog(indexSkills(skills)) }
      catch (cause) {
        console.warn('[dsh-tweakeroo] skill search index:',cause)
        setError('indexError')
      }
    },cause => {
      if (request.signal.aborted) return
      console.warn('[dsh-tweakeroo] skills/list:',cause)
      setError(/^[A-Z][A-Z0-9_]{1,48}$/.test(cause?.message) ? `error:${cause.message}` : 'error')
    })
    return () => request.abort()
  },[ctx,sessionId])
  R.useLayoutEffect(() => {
    const doc = anchor.ownerDocument, win = doc.defaultView, box = panel.current
    const card = anchor.closest('[data-composer-card]') || anchor
    // Portals escape the composer, but only the top layer also clears native popovers.
    if (typeof box.showPopover === 'function') {
      box.popover = 'manual'
      box.showPopover()
    }
    function place() {
      const rect = anchor.getBoundingClientRect()
      if (!anchor.isConnected || !rect.width) { close(); return }
      const top = Math.max(12,parseFloat(win.getComputedStyle(box).getPropertyValue('--dsh-frame-overlay-top')) || 0)
      const edge = card.getBoundingClientRect().top - 8
      const bottom = Math.min(win.innerHeight-12,edge-top >= 172 ? edge : Math.max(top+172,rect.top-8))
      box.style.bottom = `${win.innerHeight-bottom}px`
      box.style.maxHeight = `${Math.max(0,Math.min(440,bottom-top))}px`
      box.style.left = `${Math.max(12,Math.min(rect.left,doc.documentElement.clientWidth-box.offsetWidth-12))}px`
    }
    const outside = e => { if (!box.contains(e.target) && !anchor.contains(e.target)) close() }
    const scroll = e => { if (!box.contains(e.target)) place() }
    place()
    field.current.focus({preventScroll:true})
    doc.addEventListener('pointerdown',outside,true)
    doc.addEventListener('focusin',outside,true)
    doc.addEventListener('scroll',scroll,true)
    win.addEventListener('resize',place)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    observer?.observe(card)
    return () => {
      observer?.disconnect()
      if (box.hidePopover && box.matches(':popover-open')) box.hidePopover()
      doc.removeEventListener('pointerdown',outside,true)
      doc.removeEventListener('focusin',outside,true)
      doc.removeEventListener('scroll',scroll,true)
      win.removeEventListener('resize',place)
    }
  },[anchor,close])
  R.useLayoutEffect(() => { list.current?.children[active]?.scrollIntoView({block:'nearest'}) },[active,results])
  function pick(skill) {
    if (!skill) return
    if (!insertSkill(inputActions,skill.name)) { setError('locked'); return }
    close()
    anchor.closest('[data-composer-card]')?.querySelector('[contenteditable="true"]')?.focus({preventScroll:true})
  }
  function cancel() { close(); anchor.focus({preventScroll:true}) }
  function onKeyDown(e) {
    e.stopPropagation()
    if (e.nativeEvent?.isComposing || e.keyCode === 229) return
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return }
    if (e.target !== field.current) return
    if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) pick(results[active]) }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
    }
  }
  const status = error || (!catalog ? 'loading' : !catalog.length ? 'empty' : !results.length ? 'none' : '')
  return h('div',{className:'tw-skills',ref:panel,role:'dialog','aria-label':label('title'),onKeyDown,onClick:e=>e.stopPropagation()},
    h('header',null,skillGlyph(SKILL_WAND_PATH),label('title'),h('button',{type:'button','aria-label':label('close'),onClick:cancel},skillGlyph('M3 3l10 10 M13 3 3 13'))),
    h('label',null,skillGlyph('M11.5 6.75a4.75 4.75 0 1 1-9.5 0 4.75 4.75 0 0 1 9.5 0 M10.25 10.25 14 14'),
      h('input',{ref:field,role:'combobox','aria-haspopup':'grid','aria-expanded':true,'aria-controls':id,'aria-label':label('search'),autoComplete:'off',
        'aria-activedescendant':results[active] ? `${id}-${active}` : undefined,placeholder:label('search'),value:query,
        onChange:e=>{setQuery(e.target.value);setActive(0)}})),
    status && h('div',{role:'status'},status.startsWith('error:') ? `${label('error')} · ${status.slice(6)}` : label(status)),
    h('div',{ref:list,id,role:'grid','aria-label':label('title'),hidden:!results.length},results.map((skill,i)=>{
      const isPinned = pinned.has(skill.name), title = label(isPinned ? 'unpin' : 'pin')
      return h('div',{role:'row',id:`${id}-${i}`,key:skill.name,'aria-selected':active===i,onMouseMove:()=>setActive(i),
        onMouseDown:e=>e.preventDefault(),onClick:()=>pick(skill)},
        h('div',{role:'gridcell'},skill.name,h('small',{title:skill.description},skill.description)),
        h('div',{role:'gridcell'},h('button',{type:'button',className:'tw-skill-pin',title,'aria-label':`${title} ${skill.name}`,'aria-pressed':isPinned,
          onClick:e=>{e.stopPropagation();pins.toggle(skill.name);setActive(0);field.current.focus({preventScroll:true})},
          dangerouslySetInnerHTML:{__html:workspacePinSvg(isPinned,anchor.ownerDocument)}})))
    })))
}

function SkillTrigger({ctx,sessionId,inputActions,useInput,pins}) {
  const R = React, h = R.createElement, ref = R.useRef(null)
  useLocaleRevision(R)
  const [open,setOpen] = R.useState(false)
  const close = R.useCallback(()=>setOpen(false),[])
  const phase = useInput(s=>s.phase)
  const locked = phase !== 'plain' && phase !== 'claimed'
  R.useLayoutEffect(()=>syncComposerCircle(ref.current),[])
  R.useLayoutEffect(()=>{ if (locked) close() },[locked,close])
  const title = t('skillPicker.title')
  return h(R.Fragment,null,h('button',{ref,type:'button',className:'dsh-tk-skill-btn',title,disabled:locked,
    'aria-label':title,'aria-haspopup':'dialog','aria-expanded':open,onMouseDown:e=>e.preventDefault(),
    onClick:e=>{e.stopPropagation();setOpen(!open)}},skillGlyph(SKILL_WAND_PATH)),
    open && !locked && ReactDOM.createPortal(h(SkillMenu,{ctx,sessionId,inputActions,pins,anchor:ref.current,close}),ref.current.ownerDocument.body))
}

export function installSkillPicker(ctx,store,storage,win) {
  const slots = serviceOf(ctx,'slots'), name = 'conversation.input.left'
  if (!slots?.inject || !slots.register) return () => {}
  let release, style
  const pins = createSkillPins(storage,win)
  const Seat = props => React.createElement(SkillTrigger,{...props,ctx,pins,key:props.sessionId})
  function clear() {
    release?.(); release = undefined
    style?.remove(); style = undefined
  }
  function sync() {
    if (!store.getSnapshot().skillPicker) return clear()
    if (release) return
    release = slots.inject(name,()=>slots.register({name,id:'tweakeroo-skill-picker',order:-15},Seat))
    if (typeof document !== 'undefined' && document.head) {
      style = document.createElement('style')
      style.textContent = composerCircleCss('.dsh-tk-skill-btn',-2) + skillPickerCss
      document.head.appendChild(style)
    }
  }
  const unsubscribe = store.subscribe(sync)
  sync()
  return () => {unsubscribe();clear()}
}
