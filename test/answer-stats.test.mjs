import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeReact, loadClientModule, makeDemoHost } from './helpers.mjs'
import { mountFeatureDemo } from '../src/client/ui/demos/player.js'
import { answerTiming, answerTail, installAnswerStats } from '../src/client/features/answer-stats.js'

test('answer stats are opt-in and the offline timing demo opens and closes the breakdown', t => {
  const client = loadClientModule()
  assert.equal(client.parseTweakerooSettings(null).answerStats, false)
  assert.ok(client.filterSettingsSearch('TTFT').some(row => row.id === 'answer-stats'))
  t.mock.method(globalThis, 'fetch', () => assert.fail('answer demo must stay offline'))
  for (const en of [false, true]) {
    const { host, step, pending, visibleText } = makeDemoHost()
    const stop = mountFeatureDemo(host, 'answer-stats', en)
    step(0)
    const initial = visibleText()
    assert.ok(initial.includes(en ? 'TTFT 1 s · Elapsed 10 s' : '首字 1秒 · 用时 10秒'))
    const label = en ? 'Reasoning' : '模型思考'
    assert.ok(!initial.includes(label))
    step(1250)
    assert.ok(visibleText().includes(label))
    assert.ok(visibleText().includes('70%'))
    step(2500)
    assert.equal(visibleText(), initial)
    stop()
    assert.equal(pending(), null)
    assert.equal(host.children.length, 0)
  }
})

const entry = (seq,time,type,data = {}) => ({event:{seq,time,type,data}})
const turn = { turn:4, start:{seq:10,time:1000}, end:{seq:20,time:6000} }
const message = (outputTokens,stream) => ({usage:{outputTokens},stream})
const events = [
  entry(9,900,'assistant/message',message(999,[])), entry(10,1000,'turn/start'),
  entry(11,1000,'step/start'), entry(12,2500,'assistant/message',message(50,[
    {type:'reasoning-chunks',time0:1500},{type:'tool-call-chunks',time0:2200},
  ])),
  entry(13,2500,'tool/call',{callId:'a',name:'read'}),entry(14,3000,'tool/call',{callId:'b',name:'list'}),
  entry(15,3500,'tool/result',{message:{source:{callId:'b'}}}),entry(16,4000,'tool/result',{message:{source:{callId:'a'}}}),
  entry(17,4000,'step/start'), entry(18,5800,'assistant/message',message(140,[
    {type:'chunk',time:4050,chunk:{type:'text-delta',text:''}}, {type:'text-chunks',time0:4400},
  ])),entry(20,6000,'turn/end'), entry(21,6000,'assistant/message',message(999,[])),
]

test('time partitions one turn, merges parallel tools and weights request speeds by generation duration', () => {
  const x = answerTiming(turn,events)
  assert.equal(x.total,5000)
  assert.equal(x.first,500)
  assert.deepEqual(x.parts,{wait:900,think:700,args:300,tools:1500,reply:1400,other:200})
  assert.deepEqual(x.tools,[{name:'list',ms:500},{name:'read',ms:1500}])
  assert.deepEqual(x.rates,[50,100])
  assert.equal(x.speed,190000/2400)
})

test('no guessed first token, speed or phase split for incomplete history', () => {
  assert.equal(answerTiming({...turn,start:null},events),null)
  for (const records of [undefined,events.slice(2),[events[1],entry(11,1400,'assistant/message',message(2,[]))]]) {
    const result = answerTiming(turn,records)
    assert.equal(result.speed,null)
    assert.equal(result.first,null)
    assert.deepEqual(result.parts,{})
  }
})

test('uses only the matching turn tail and releases the optional seat on disable', () => {
  const data = {turn:4,tokenUsage:{totalTokens:42}}
  const view = {locations:{getTurn:()=>['a','b']},nodes:new Map([['a',{kind:'turn-tail',data}],['b',{kind:'assistant-step'}]])}
  assert.equal(answerTail(view,4),data)
  assert.equal(answerTail(view,3),undefined)
  let enabled = false, sync, seats = 0
  const slots = {inject:(name,fn)=>fn(),register({name}){assert.equal(name,'conversation.chat.turnTail');seats++;return ()=>seats--}}
  const dispose = installAnswerStats({slots},{getSnapshot:()=>({answerStats:enabled}),subscribe(fn){sync=fn;return ()=>{sync=null}}})
  assert.equal(seats,0)
  enabled=true;sync();sync();assert.equal(seats,1)
  enabled=false;sync();assert.equal(seats,0)
  enabled=true;sync();dispose();assert.equal(seats,0);assert.equal(sync,null)
})

test('packed retry takes usage from the stream and a truncated window never reports partial throughput', () => {
  const records = [events[1], events[2], entry(12,2500,'assistant/attempt',{stream:[
    {type:'text-chunks',time0:1500}, {type:'chunk',chunk:{type:'usage',usage:{outputTokens:70}}},
  ]}),...events.filter(({event}) => event.seq >= 17 && event.seq <= 20)]
  assert.deepEqual(answerTiming(turn,records).rates,[70,100])
  assert.equal(answerTiming(turn,records.slice(0,-1)).speed,null)
})

test('answer actions leave usage to the host and open only time and speed panels before the clock', t => {
  const oldReact = globalThis.React, oldDom = globalThis.ReactDOM
  t.after(() => {
    if (oldReact === undefined) delete globalThis.React; else globalThis.React = oldReact
    if (oldDom === undefined) delete globalThis.ReactDOM; else globalThis.ReactDOM = oldDom
  })
  let Seat, state = null, effect, removed = false, focused = false
  globalThis.React = { ...createFakeReact(), useLayoutEffect(fn) { effect = fn }, useState() { return [state, v => { state = v }] } }
  globalThis.ReactDOM = { createPortal: node => node }
  const listeners = new Map()
  const target = { addEventListener:(k,fn) => listeners.set(k,fn), removeEventListener:k => listeners.delete(k) }
  const doc = { ...target, body:{}, documentElement:{clientWidth:320}, createElement:()=>({remove(){removed=true}}),
    defaultView:{...target,innerHeight:400,getComputedStyle:()=>({getPropertyValue:()=>''})} }
  const anchor = { ownerDocument:doc, isConnected:true, matches:()=>false, contains:el=>el===anchor,
    getBoundingClientRect:()=>({left:293,top:20,bottom:48}), focus(){focused=true} }
  const exact = {dataset:{tweakerooTime:'time'}}, clock = {previousElementSibling:exact}
  const info = {lastElementChild:clock,insertBefore(el,next){assert.equal(next,clock.previousElementSibling === exact ? exact : clock)}}
  const actions = {ownerDocument:doc,lastElementChild:info}
  const data = { turn:4, closing:{finalNode:{seq:18}}, tokenUsage:{totalTokens:100,uncachedInputTokens:20,outputTokens:30,cacheReadTokens:50} }
  const view = { locations:{getTurn:()=>['tail']}, nodes:new Map([['tail',{kind:'turn-tail',data}]]) }
  const slots = {inject:(_,fn)=>fn(),register(_,component){Seat=component;return ()=>{}}}
  const sessions = {binding:id=>id==='session' ? {eventSource:{getSnapshot:()=>({entries:events})}} : undefined}
  const dispose = installAnswerStats({slots,sessions},{getSnapshot:()=>({answerStats:true}),subscribe:()=>()=>{}})
  const seat = Seat({turn,sessionId:'session',useChat:fn=>fn(view)})
  const marker = seat.type(seat.props)
  marker.props.ref.current = {closest:()=>({querySelector:()=>actions})}
  const detachExact = effect()
  detachExact()
  assert.ok(removed)
  removed = false
  clock.previousElementSibling = {dataset:{}}
  const detach = effect()
  const strip = seat.type(seat.props).children[0]
  state = null
  const render = () => strip.type(strip.props)
  assert.equal(render().children.filter(child=>child?.type==='button').length,2)
  for (const [i,kind] of ['time','speed'].entries()) {
    render().children[i].props.onClick({stopPropagation(){},currentTarget:anchor})
    const panel = render().children[2]
    assert.equal(panel.props.kind,kind)
    const dialog = panel.type(panel.props)
    const detail = dialog.children[0]
    const title = detail.type(detail.props).children[0]
    const icon = title.children[0].children[0]
    assert.equal(icon.type,'svg')
    assert.deepEqual(icon,render().children[i].children[0])
    const el = dialog.props.ref.current = {ownerDocument:doc,offsetHeight:180,offsetWidth:296,style:{},contains:x=>x===el}
    const release = effect()
    assert.deepEqual(el.style,{top:'56px',left:'12px'})
    listeners.get('pointerdown')({target:el})
    assert.equal(state.kind,kind)
    if (i===1) listeners.get('keydown')({key:'Escape',preventDefault(){},stopPropagation(){}})
    else listeners.get('pointerdown')({target:{}})
    assert.equal(state,null)
    release()
    assert.equal(listeners.size,0)
  }
  detach();dispose()
  assert.ok(removed && focused)
})
