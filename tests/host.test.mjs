import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, name, inject } from '../lib/index.js'
import { defaults, CONFIG_KEY, optionsFrom } from '../lib/options.js'
import { mount } from '../src/mount.js'
import { adapt } from '../scripts/workspace.mjs'

test('stable host identity, no boot dependencies', () => {
  assert.equal(name,'@local/dsh-workspace-collapse')
  assert.deepEqual(inject,[])
})

for (const key of Object.keys(defaults)) test(key+' accepts booleans only', () => {
  for (const value of [0,1,'false',[],{},null]) assert.deepEqual(optionsFrom({[key]:value}),{})
  assert.deepEqual(optionsFrom({[key]:false}),{[key]:false})
})

test('reject unsafe getters and inherited keys without losing other settings', () => {
  const input = Object.create({ accordion:true })
  Object.defineProperty(input,'defaultCollapsed',{ get(){ throw Error('blocked') } })
  let read = false
  Object.defineProperty(input,'other',{ get(){ read=true } })
  input.showGroupStatus = false
  input.loop = input
  const warnings = []
  assert.deepEqual(optionsFrom(input,key=>warnings.push(key)), {showGroupStatus:false})
  assert.deepEqual(warnings,['defaultCollapsed'])
  assert(!read)
})

test('index snapshot is synchronous, isolated, deduplicated and revocable', () => {
  let listener, cleanup, count=0
  const config = { accordion:true }
  apply({
    on(event,fn) {
      assert.equal(event,'webserver/index-inject')
      listener = fn
      return () => { count++ }
    },
    effect(fn) { cleanup = fn() },
  }, config)
  const table = []
  listener(table)
  listener(table)
  assert.deepEqual(table,[{kind:'global',name:CONFIG_KEY,value:{accordion:true}}])
  table[0].value.accordion = config.accordion = false
  const next = []
  listener(next)
  assert.equal(next[0].value.accordion,true)
  cleanup()
  cleanup()
  assert.equal(count,1)
  const late = []
  listener(late)
  assert.deepEqual(late,[])
})

test('registration rollback when effect throws', () => {
  let alive = false
  apply({on(){ alive=true;return ()=>{alive=false} },effect(){throw Error('closed')}})
  assert(!alive)
})

test('build refuses drift before loading any upstream module', () => {
  let read = false
  assert.throws(()=>adapt(Buffer.from('changed'),()=>{read=true}),/Unreviewed/)
  assert(!read)
})

function fixture(entries, adapted = () => () => null) {
  let effect, onChange, menus=0
  const services = {
    slots:{ entries:()=>entries, subscribe(key,fn){onChange=fn;return ()=>{onChange=null}} },
    contextMenus:{ register(){menus++;return ()=>{menus--}} },
  }
  const ctx = { get:key=>services[key], effect(fn){effect=fn()} }
  const React = { createContext:()=>({}), Component: class {}, createElement:(type,props)=>({type,props}) }
  mount(ctx, {}, () => React, String(Native), adapted, '')
  return { dispose:()=>effect(), refresh:()=>onChange?.(), menus:()=>menus }
}
function Native() {}
function Other() {}
const owner = () => ({ component:Native, children:{ 'sidebar.workspaces.directoryFlow':{} }, store:{} })

test('ambiguous owners do not get replaced', () => {
  const entry = owner()
  const f = fixture([entry,owner()])
  assert.equal(entry.component,Native)
  assert.equal(f.menus(),0)
  f.dispose()
})

test('unknown native function stays intact', () => {
  const entry = {...owner(),component:Other}
  const f = fixture([entry])
  assert.equal(entry.component,Other)
  assert.equal(f.menus(),0)
  f.dispose()
})

test('leave a slot shared with an unrelated renderer alone', () => {
  const entry = owner()
  const f = fixture([entry,{component:Other}])
  assert.equal(entry.component,Native)
  assert.equal(f.menus(),0)
  f.dispose()
})

test('failed adapter construction leaves the native entry intact', () => {
  const entry = owner()
  const f = fixture([entry],()=>{throw Error('missing module')})
  assert.equal(entry.component,Native)
  f.dispose()
})

for (const action of ['unload','conflict','failure','owner removed']) test('lifecycle: '+action, t => {
  let styles=0, events=0
  globalThis.window = { addEventListener(){events++}, removeEventListener(){events--} }
  globalThis.document = {
    head:{ appendChild(){styles++} },
    createElement:()=>({setAttribute(){},remove(){styles--}}),
  }
  t.after(()=>{ delete globalThis.window;delete globalThis.document })
  const entry = owner(), entries=[]
  const f = fixture(entries)
  entries.push(entry)
  f.refresh()
  const Adapter = entry.component
  assert.notEqual(Adapter, Native)
  const component = new Adapter()
  component.props = { wide:true }
  const wideBrowser = component.render().type
  assert.notEqual(wideBrowser,Native)
  component.props = { wide:false }
  assert.equal(component.render().type,wideBrowser)
  f.refresh()
  assert.equal(f.menus(),1)
  assert.equal(styles,1)
  if (action === 'conflict') entry.component=Other
  if (action === 'failure') component.componentDidCatch()
  if (action === 'owner removed') { entries.pop();f.refresh() }
  f.dispose()
  f.dispose()
  assert.equal(component.render().type,Native)
  assert.equal(entry.component,action==='conflict'?Other:Native)
  assert.equal(f.menus(),0)
  assert.equal(events,0)
  assert.equal(styles,0)
})
