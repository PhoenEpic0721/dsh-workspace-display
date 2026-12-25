import test from 'node:test'
import assert from 'node:assert/strict'
import { branch, expansion, flatOrder, indexWorkspaces, normalizePath, project, setExpanded, setFlag, summarize } from '../src/model.js'
import { defaults } from '../lib/options.js'
import { decode, readLegacy } from '../src/preferences.js'

const rows = [
  { workspaceId: 'c', path: 'C:/A/B/c', sessionIds: ['child'] },
  { workspaceId: 'a', path: 'C:/A', sessionIds: ['one'] },
  { workspaceId: 'b', path: 'c:/a/B', sessionIds: ['two'] },
  { workspaceId: 'd', path: 'C:/Apple', sessionIds: ['other'] },
]
const index = indexWorkspaces(rows)
const prefs = decode(null)
const model = project(index, prefs)
const legacy = readLegacy(null)
const args = { model, parents: model.parents, prefs, legacy, native: {}, options: defaults, hidden: false }

for (const [input, expected] of [
  ['C:\\Code\\App\\..\\Main\\', 'c:/code/main'], ['//Team/Docs/A/../..', '//team/docs'],
  ['/Ab/C/./d/../', '/Ab/C'], ['C:/', 'c:/'], ['/../', '/'], [null,''],
]) test('normalize ' + input, () => assert.equal(normalizePath(input), expected))

test('parent selection ignores stream order and sibling prefixes', () => {
  assert.deepEqual([...branch(index.parents,'c')], ['c','b','a'])
  assert.equal(index.parents.has('d'), false)
  assert.equal(index.owners.get('child'), 'c')
})

test('duplicate identities, missing rows and ambiguous paths cannot steal children', () => {
  const x = indexWorkspaces([...rows, null, {}, rows[0], { workspaceId:'e', path:'c:/a/b' }])
  assert.equal(x.items.size,5)
  assert.equal(x.parents.get('c'),'a')
})

test('roots, case and UNC server boundaries', () => {
  const x = indexWorkspaces(['/','/App','/app/X','D:/','d:/X','//h/p','//h/p/X','//h/q'].map(path => ({ workspaceId:path, path })))
  assert.deepEqual([...x.parents], [['/App','/'],['/app/X','/'],['d:/X','D:/'],['//h/p/X','//h/p']])
})

test('1000 levels project iteratively', () => {
  const deep = indexWorkspaces(Array.from({ length:1000 }, (_,i) => ({ workspaceId:String(i), path:'/a'.repeat(i+1) })))
  assert.equal(project(deep, { ...prefs, hidden:['0'] }).roots.size, 1000)
})

test('nested explicit hides survive a parent restore', () => {
  const both = { ...prefs, hidden:['a','c'] }
  const before = project(index,both)
  assert.equal(before.roots.get('c'),'a')
  const after = project(index,setFlag(both,'hidden','a',false))
  assert.deepEqual([...after.roots],[['c','c']])
  assert(!after.parents.has('c'))
  assert.equal(index.parents.get('c'),'b')
})

test('stable pin order and disjoint regions', () => {
  const x = project(index,{ ...prefs, hidden:['b'],top:['d','c'] })
  const all = ['a','b','c','d',''].map(key=>({key}))
  assert.deepEqual(x.groups(all,false).map(g=>g.key),['d','a',''])
  assert.deepEqual(x.groups(all,true).map(g=>g.key),['c','b'])
  assert.deepEqual(all.map(g=>g.key),['a','b','c','d',''])
})

test('flat drag leaves every hidden slot in the canonical order', () => {
  assert.deepEqual(flatOrder(['a','b','c','d'],['a','c'],['c','a']),['c','b','a','d'])
})
for (const [all,visible,next] of [
  [['a','b'],['a','a'],['a','b']], [['a','b'],['a','b'],['b','b']],
  [['a'],['b'],['b']], [['a'],['a'],[]], [['a','a'],['a'],['a']], [['a'],['a'],undefined],
]) test('reject stale reorder ' + JSON.stringify([all,visible,next]), () => assert.equal(flatOrder(all,visible,next), undefined))

test('current branch transiently opens, manual collapse wins, native object unchanged', () => {
  const native = Object.freeze({ d:true })
  const next = expansion({ ...args, native, current:'c', prefs:setExpanded(prefs,['b'],false) })
  assert.deepEqual({ ...next },{ a:true,b:false,c:true,d:true,'':false })
  const away = expansion({ ...args,native,current:'d' })
  assert(!away.a && !away.c && away.d)
})

test('legacy auto expansions are ignored but manual opens survive', () => {
  const ledger = readLegacy({ getItem: () => JSON.stringify({version:1,userCollapsed:['b'],autoExpanded:['a']}) })
  const next = expansion({ ...args, legacy:ledger, native:{a:true,b:true,c:true} })
  assert(!next.a && !next.b && next.c)
})

test('native default mode opens ancestors and respects manual fold', () => {
  const state = expansion({ ...args, native:{b:false}, options:{...defaults,defaultCollapsed:false} })
  assert(state.a && !state.b && !state.c)
})

test('reveal temporarily overrides an explicit collapse', () => {
  const closed = setExpanded(prefs,['b'],false)
  assert(expansion({ ...args,prefs:closed,reveal:'c' }).b)
  assert(!expansion({ ...args,prefs:closed }).b)
})

test('accordion keeps the most recently opened path', () => {
  const state = expansion({ ...args, options:{...defaults,accordion:true}, prefs:setExpanded(prefs,['d','c'],true) })
  assert(state.a && state.b && state.c && !state.d)
})

test('ungrouped workspace key is a valid expansion target', () => {
  assert(expansion({ ...args,prefs:setExpanded(prefs,[''],true) })[''])
})

test('accordion does not reopen a collapsed parent when a child was expanded', () => {
  const intent = setExpanded(setExpanded(prefs,['a','b','c'],true),['a'],false)
  const state = expansion({ ...args, current:'c', options:{...defaults,accordion:true}, prefs:intent })
  assert(!state.a && !state.b && !state.c)
})

test('warning, ongoing and unread have deterministic priority', () => {
  const states = new Map([['one',{completionUnread:true}],['two',{running:true}],['child',{pendingInteraction:{kind:'question'}}]])
  const list = {byId:{}}
  assert.equal(summarize(model,list,states,defaults).get('a'),4)
  states.delete('child')
  assert.equal(summarize(model,list,states,defaults).get('a'),2)
  assert.equal(summarize(model,list,states,{...defaults,statusBubbleUp:false}).get('a'),1)
  assert.equal(summarize(model,list,states,{...defaults,showGroupStatus:false}).size,0)
})

test('hidden activity never leaks into a visible ancestor', () => {
  const hidden = project(index,{...prefs, hidden:['b']})
  const statuses = summarize(hidden,{byId:{}},new Map([['child',{running:true}]]),defaults)
  assert.equal(statuses.get('b'),2)
  assert(!statuses.has('a'))
})

test('subagent catalog and side sessions report to their owner', () => {
  const list = { byId:{sub:{running:true},side:{origin:'side',parentId:'sub'}},
    projectionsBySession:{two:{values:{subagentCatalog:[{id:'sub'}]}}} }
  const statuses = summarize(model,list,new Map([['side',{pendingInteraction:{kind:'approval'}}]]),defaults)
  assert.equal(statuses.get('b'),4)
  assert(!statuses.has(''))
})

test('unread failure beats success and ongoing work, an input request wins over both', () => {
  const states = new Map([['one',{running:true}],['two',{completionUnread:true,completionFailed:true}]])
  assert.equal(summarize(model,{byId:{}},states,defaults).get('a'),3)
  states.set('child',{pendingInteraction:{kind:'plan-review'}})
  assert.equal(summarize(model,{byId:{}},states,defaults).get('a'),4)
})

test('summary is a fallback, never an override for an explicit stopped status', () => {
  const list = {byId:{one:{running:true}, side:{origin:'side',parentId:'two',running:true}}}
  const states = new Map()
  assert.equal(summarize(model,list,states,defaults).get('b'),2)
  states.set('side',{running:false})
  assert.equal(summarize(model,list,states,defaults).get('a'),2)
  states.set('one',{completionUnread:true})
  assert.equal(summarize(model,list,states,defaults).get('a'),2)
  states.set('one',{running:false})
  assert.equal(summarize(model,list,states,defaults).size,0)
})
