import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact, loadClientModule, makeDemoHost } from './helpers.mjs'
import { mountFeatureDemo } from '../src/client/ui/demos/player.js'
import { installSkillPicker, sessionSkills, insertSkill, createSkillPins } from '../src/client/features/composer/skill-picker.js'
import { indexSkills, searchSkills } from '../src/client/features/composer/skill-search.js'
import { syncComposerCircle } from '../src/client/features/composer/quick-attach.js'
import { workspacePinSvg } from '../src/client/features/workspace/pin-ui.js'

test('skill picker is opt-in and its offline demo searches, inserts and rewinds', t => {
  const client = loadClientModule()
  assert.equal(client.parseTweakerooSettings(null).skillPicker, false)
  assert.ok(client.filterSettingsSearch('pinyin').some(row => row.id === 'skill-picker'))
  t.mock.method(globalThis, 'fetch', () => assert.fail('skill demo must stay offline'))
  for (const en of [false, true]) {
    const { host, step, motion, pending, visibleText } = makeDemoHost()
    const stop = mountFeatureDemo(host, 'skill-picker', en)
    step(0)
    const initial = visibleText()
    step(1250)
    assert.ok(visibleText().includes(en ? 'Search DSH documentation' : '查询 DSH 文档'))
    step(2250)
    const inserted = visibleText()
    assert.ok(inserted.includes(en ? '/dsh-doc Check the API' : '/dsh-doc 查询接口'))
    assert.notEqual(inserted, initial)
    step(2500)
    assert.equal(visibleText(), initial)
    stop()
    motion.matches = true
    const finish = mountFeatureDemo(host, 'skill-picker', en)
    step(0); step(2500)
    assert.equal(visibleText(), inserted)
    assert.equal(pending(), null)
    finish()
    assert.equal(host.children.length, 0)
  }
})

const skills = [{name:'backup',description:'备份记忆与文档'}, {name:'docs',description:'搜索文档'}, {name:'ui-ux',description:'界面设计 Docs'}]
test('picker searches names, descriptions, initials and pinyin locally, ranking names first',()=>{
  const index = indexSkills(skills)
  const names = q => searchSkills(index,q).map(s=>s.name)
  assert.deepEqual(names(''),['backup','docs','ui-ux'])
  assert.deepEqual(names('/ＤＯＣＳ'),['docs','ui-ux'])
  for (const q of ['记忆','jiyi','ji yi','bfjy','backup 文档']) assert.deepEqual(names(q),['backup'])
  assert.deepEqual(names('jiemian'),['ui-ux'])
  assert.deepEqual(names('unknown'),[])
})

test('resolve the optional skills service without reading a restricted namespace getter',async()=>{
  const signal = new AbortController().signal
  const api = {list:async(args,s)=>{
    assert.equal(s,signal)
    return args.sessionId==='one' ? {ok:true,value:{skills}} : {ok:false,error:{code:'SESSION_CLOSED'}}
  }}
  const ctx = {get:key=>key==='remote:skills' ? api : undefined,
    remote:{get skills(){throw new Error('cannot get property "remote:skills" without inject')}}}
  assert.equal(await sessionSkills(ctx,'one',signal),skills)
  await assert.rejects(sessionSkills(ctx,'two',signal),/SESSION_CLOSED/)
})

test('catalog waits for session readiness and skips closed or cancelled sessions',async()=>{
  const request = new AbortController(), calls = []
  let openState = 'opening'
  const sessions = {using:async(id,options,fn)=>{
    assert.equal(id,'one');assert.equal(options.source,'skillCatalog');assert.equal(options.signal,request.signal)
    await Promise.resolve()
    return fn({binding:{session:{getSnapshot:()=>({openState})}}})
  }}
  const api = {list:async args=>{calls.push(args);return {ok:true,value:{skills}}}}
  const ctx = {get:key=>({'remote:skills':api,sessions})[key]}
  const load = ()=>sessionSkills(ctx,'one',request.signal)
  const ready = load()
  assert.equal(calls.length,0)
  openState='open'
  assert.equal(await ready,skills)
  openState='closed'
  await assert.rejects(load(),/SESSION_NOT_OPEN/)
  openState='open'
  const pending = load();request.abort()
  await assert.rejects(pending,{name:'AbortError'})
  assert.deepEqual(calls,[{sessionId:'one'}])
})

test('insert keeps draft, selection contents and revision, never replaces the document or submits',()=>{
  const span = Object.freeze({start:1,end:5,draftRev:23})
  let draft='hello world'
  const actions = {captureInsertion:()=>span,insertText(text,range){
    assert.deepEqual(range,{start:0,end:0,draftRev:23})
    draft=draft.slice(0,range.start)+text+draft.slice(range.end);return true
  }}
  assert.ok(insertSkill(actions,'docs'))
  assert.equal(draft,'/docs hello world')
  assert.equal(insertSkill({...actions,insertText:()=>false},'docs'),false)
})

test('all optional buttons are excluded from native plus sizing',()=>{
  const buttons = ['skill','preset','attach','plus'].map(name=>({classList:{contains:key=>key===`dsh-tk-${name}-btn`}}))
  const win = {getComputedStyle(btn){assert.equal(btn,buttons[3]);return {width:'29px',height:'29px',borderRadius:'50%'}}}
  for (const btn of [buttons[0],buttons[2]]) {
    Object.assign(btn,{style:{},parentElement:{querySelectorAll:()=>buttons},ownerDocument:{defaultView:win}})
    syncComposerCircle(btn)
    assert.deepEqual(btn.style,{width:'29px',height:'29px',borderRadius:'50%'})
  }
})

test('shared plus class follows host replacement without locking in dimensions or copying state',t=>{
  const saved = globalThis.MutationObserver
  t.after(()=>{if(saved)globalThis.MutationObserver=saved;else delete globalThis.MutationObserver})
  let notify, disconnected=false
  globalThis.MutationObserver=class {constructor(fn){notify=fn} observe(){} disconnect(){disconnected=true}}
  const plus={classList:Object.assign(['Input_add_ab','is-active'],{contains:Array.prototype.includes})}
  const classes = new Set(['dsh-tk-skill-btn'])
  const btn={parentElement:{querySelectorAll:()=>[plus]},classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},
    toggleAttribute(){},removeAttribute(){},style:{}}
  const stop=syncComposerCircle(btn)
  assert.deepEqual([...classes],['dsh-tk-skill-btn','Input_add_ab'])
  plus.classList=['Input_add_cd'];notify()
  assert.deepEqual([...classes],['dsh-tk-skill-btn','Input_add_cd'])
  assert.deepEqual(btn.style,{})
  stop();assert.ok(disconnected);assert.deepEqual([...classes],['dsh-tk-skill-btn'])
})

test('pins persist by name, update from synced settings and clean up subscriptions',()=>{
  let raw='bad json',listener
  const storage={getItem:()=>raw,setItem:(k,v)=>{assert.equal(k,'dsh-tweakeroo:pinned-skills');raw=v}}
  const win={addEventListener:(k,fn)=>{listener=fn},removeEventListener:()=>{listener=null}}
  const pins=createSkillPins(storage,win),off=pins.subscribe(()=>{})
  assert.equal(pins.getSnapshot().size,0)
  pins.toggle('docs');pins.toggle('backup');pins.toggle('docs')
  assert.deepEqual([...createSkillPins(storage,win).getSnapshot()],['backup'])
  raw='["docs",null,"docs"]';listener({key:'dsh-tweakeroo:pinned-skills'})
  assert.deepEqual([...pins.getSnapshot()],['docs'])
  off();assert.equal(listener,null)
})

test('picker toggles cleanly, navigates filtered options and ignores IME confirmation',async t=>{
  const saved = ['React','ReactDOM','document'].map(k=>[k,globalThis[k]])
  t.after(()=>{for (const [key,value] of saved) {if (value===undefined) delete globalThis[key];else globalThis[key]=value}})
  let enabled=false,sync,Seat,css='',calls=0,aborted=false,inserted='',focused=false
  const slots={inject:(_,fn)=>fn(),register(meta,component){
    assert.equal(meta.name,'conversation.input.left'); assert.equal(meta.order,-15)
    assert.equal(Seat,undefined);Seat=component;return ()=>{Seat=undefined}
  }}
  const ctx={slots,get:key=>key==='remote:skills' ? {list:async(_,signal)=>{
    calls++;signal.addEventListener('abort',()=>{aborted=true});return {ok:true,value:{skills}}
  }} : undefined}
  const listeners=new Map(), events={addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)}
  const doc=globalThis.document={...events,head:{appendChild(el){css=el.textContent}},createElement:()=>({remove(){css=''}}),body:{},documentElement:{clientWidth:400},defaultView:{...events,innerHeight:600,getComputedStyle:()=>({getPropertyValue:()=>''})}}
  const dispose=installSkillPicker(ctx,{subscribe(fn){sync=fn;return ()=>{sync=null}},getSnapshot:()=>({skillPicker:enabled})})
  assert.equal(Seat,undefined);assert.equal(css,'')
  enabled=true;sync();sync()
  assert.match(css,/button:first-of-type \{order:-4\}/)
  assert.match(css,/\.dsh-tk-attach-btn \{order:-3\}/)
  assert.match(css,/\.dsh-tk-skill-btn \{\s+order: -2;/)
  assert.doesNotMatch(css,/\.dsh-tk-preset-btn/,'preserve the preset button’s own order of -1')
  const trigger={values:[]},menu={values:[]},layouts=[]
  let frame,pos,fetchEffect
  globalThis.ReactDOM={createPortal:n=>n}
  globalThis.React={...createFakeReact(),useId:()=> 'id',useState(init){
    const values=frame.values,i=pos++
    if (!(i in values)) values[i]=init
    return [values[i],x=>{values[i]=x}]
  },useRef(){return frame.values[pos++]??={current:null}},useLayoutEffect(fn){layouts.push(fn)},useEffect(fn){fetchEffect=fn}}
  const render=(node,f)=>{frame=f;pos=0;layouts.length=0;return node.type(node.props)}
  const seat=Seat({sessionId:'one',useInput:fn=>fn({phase:'plain'}),inputActions:{captureInsertion:()=>({draftRev:1}),insertText:text=>{inserted=text;return true}}})
  const button=render(seat,trigger).children[0]
  let cardTop=405,topLayer=false
  const card={getBoundingClientRect:()=>({top:cardTop}),querySelector:()=>({focus(){focused=true}})}
  button.props.ref.current={ownerDocument:doc,isConnected:true,closest:()=>card,contains:()=>false,focus(){},getBoundingClientRect:()=>({left:330,width:32,top:500})}
  assert.equal(calls,0)
  button.props.onClick({stopPropagation(){}})
  const popup=render(seat,trigger).children[1]
  const draw=()=>render(popup,menu)
  const first=draw(),field=first.children[1].children[1].props.ref.current={focus(){}}
  const panel=first.props.ref.current={contains:()=>false,style:{},offsetWidth:376,
    showPopover(){topLayer=true},matches:()=>topLayer,hidePopover(){topLayer=false}}
  const stop=layouts[0](),abort=fetchEffect()
  assert.equal(panel.style.left,'12px')
  assert.equal(panel.popover,'manual');assert.ok(topLayer)
  assert.equal(panel.style.bottom,'203px')
  cardTop=220;listeners.get('resize')()
  assert.equal(panel.style.bottom,'388px');assert.equal(panel.style.maxHeight,'200px')
  await new Promise(resolve=>setImmediate(resolve))
  const rows=()=>draw().children[3].children[0]
  const pin=i=>rows()[i].children[1].children[0].props
  const clickPin=i=>{let stopped=false;pin(i).onClick({stopPropagation(){stopped=true}});assert.ok(stopped)}
  assert.equal(pin(1).dangerouslySetInnerHTML.__html,workspacePinSvg(false,doc))
  doc.getElementById=id=>id.startsWith('dsw-icon-pin-') ? {} : null
  assert.match(pin(1).dangerouslySetInnerHTML.__html,/#dsw-icon-pin-outline-regular/)
  clickPin(1);assert.equal(rows()[0].props.key,'docs');assert.equal(pin(0)['aria-pressed'],true)
  assert.match(pin(0).dangerouslySetInnerHTML.__html,/#dsw-icon-pin-fill-regular/)
  assert.equal(inserted,'');assert.equal(calls,1)
  draw().children[1].children[1].props.onChange({target:{value:'文档'}})
  assert.equal(draw().children[3].children[0].length,2)
  assert.equal(rows()[0].props.key,'docs');clickPin(0);assert.equal(rows()[0].props.key,'backup')
  assert.equal(pin(1).dangerouslySetInnerHTML.__html,workspacePinSvg(false,doc))
  assert.equal(inserted,'')
  const key=(key,isComposing=false)=>draw().props.onKeyDown({target:field,key,nativeEvent:{isComposing},stopPropagation(){},preventDefault(){}})
  key('ArrowDown');key('Enter',true);assert.equal(inserted,'')
  key('Enter');assert.equal(inserted,'/docs ');assert.ok(focused)
  assert.equal(render(seat,trigger).children[1],false)
  button.props.onClick({stopPropagation(){}});key('Escape');assert.equal(render(seat,trigger).children[1],false)
  button.props.onClick({stopPropagation(){}});listeners.get('pointerdown')({target:{}});assert.equal(render(seat,trigger).children[1],false)
  abort();stop();assert.equal(topLayer,false);assert.equal(calls,1);assert.ok(aborted);assert.equal(listeners.size,0)
  enabled=false;sync();assert.equal(Seat,undefined);assert.equal(css,'')
  enabled=true;sync();dispose();assert.equal(sync,null);assert.equal(Seat,undefined);assert.equal(css,'')
})
