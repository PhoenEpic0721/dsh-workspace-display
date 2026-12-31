import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../lib/options.js'
import { decode, readLegacy } from '../src/preferences.js'
import { expansion, project, summarize } from '../src/model.js'
import { indexWorkspaces } from './native-tree.mjs'
import { focusAfterMove, scopeFor, sameLane } from '../src/scope.js'

const index = indexWorkspaces([
  { workspaceId: 'a', path: '/a', sessionIds: ['1'] },
  { workspaceId: 'b', path: '/a/b', sessionIds: ['2'] },
  { workspaceId: 'c', path: '/a/b/c', sessionIds: ['3'] },
  { workspaceId: 'd', path: '/d', sessionIds: [] },
])
const prefs = decode(null)
const model = project(index, prefs)
const hidden = project(index, { ...prefs, hidden: ['b'] })
const states = new Map([['3',{running:true}], ['2',{pendingInteraction:{kind:'approval'}}]])

test('ordinary view retains empty projects and counts ungrouped separately', () => {
  const scope = scopeFor(model, ['1', 'stray'], false, true)
  assert.deepEqual(scope.main, ['a','d','b','c',''])
  assert.equal(scope.visibleCount, 4)
  assert.deepEqual(scope.hidden, [])
})

test('only archives, reparent to the nearest visible ancestor', () => {
  const scope = scopeFor(model, ['1','3'], true, true)
  assert.deepEqual(scope.main, ['a','c'])
  assert.equal(scope.parents.get('c'),'a')
  assert(!scope.keys.has('b'))
  assert.deepEqual([...summarize(model,{byId:{}},states,defaults,scope)], [['c',2],['a',2]])
})

test('a missing hidden root never joins the public tree', () => {
  const scope = scopeFor(hidden, ['1','3'], true, true)
  assert.deepEqual(scope.main,['a'])
  assert.deepEqual(scope.hidden,['c'])
  assert(!scope.parents.has('c'))
  assert(!summarize(hidden,{byId:{}},states,defaults,scope).has('a'))
})

test('flat workspaces do not bubble status to an unrelated visible peer', () => {
  const scope = scopeFor(model,['1','3'],false,false)
  assert.equal(scope.parents.size,0)
  assert.deepEqual([...summarize(model,{byId:{}},states,defaults,scope)],[['c',2]])
})

test('hidden list keeps hierarchy even if the main view is flat', () => {
  const scope = scopeFor(hidden,['1','3'],false,false)
  assert.equal(scope.parents.get('c'),'b')
  assert.deepEqual(scope.hidden,['b','c'])
})

test('a visible empty project cannot mask hidden search scope in the flat list', () => {
  assert.equal(scopeFor(hidden,['3'],false,false).hiddenSessionsOnly,true)
  assert.equal(scopeFor(hidden,[],false,false).hiddenSessionsOnly,false)
  assert.equal(scopeFor(hidden,['1','3'],false,false).hiddenSessionsOnly,false)
  assert.equal(scopeFor(hidden,['stray','2'],false,false).hiddenSessionsOnly,false)
})

test('excluded or hidden projects cannot win an accordion election', () => {
  const scope = scopeFor(hidden,['1','3'],true,true)
  const next = expansion({model:hidden, scope, parents:scope.parents, prefs:{...prefs,open:['a','c','d']},
    native:{},legacy:readLegacy(null),options:{...defaults,accordion:true},hidden:false,current:'c',sticky:['d'],reveal:'d'})
  assert.deepEqual({...next},{a:true,b:false,c:false,d:false,'':false})
})

test('focus skips the complete removed subtree', () => {
  assert.equal(focusAfterMove(['a','b','c','d'],'a',model),'d')
  assert.equal(focusAfterMove(['a','b','c'],'b',model),'a')
  assert.equal(focusAfterMove(['a','b','c'],'a',model),undefined)
  assert.equal(focusAfterMove(['a'],'missing',model),undefined)
})

test('sorting excludes stale drag sources, filtered siblings and other partitions', () => {
  const archive = scopeFor(model, ['1','3','stray'], true, true)
  assert(!sameLane(model, archive, false, 'a','d'))
  assert(!sameLane(model, archive, false, 'd','a'))
  assert(!sameLane(model, archive, false, 'a',''))
  assert(!sameLane(model, archive, false, 'a','c'))
  const normal = scopeFor(hidden, ['1','2','3'], false, true)
  assert(sameLane(hidden, normal, false, 'a','d'))
  assert(!sameLane(hidden, normal, false, 'a','b'))
  assert(!sameLane(hidden, normal, true, 'a','d'))
  assert(!sameLane(project(index,{...prefs,top:['d']}), normal, false, 'a','d'))
})

test('archived side sessions follow their visible top-level owner', () => {
  const scope = scopeFor(model,['1'],true,true)
  const list = {byId:{side:{origin:'side',parentId:'1'},other:{origin:'side',parentId:'2'}}}
  const activity = new Map([['side',{running:true}],['other',{pendingInteraction:{kind:'question'}}]])
  assert.deepEqual([...summarize(model,list,activity,defaults,scope)],[['a',2]])
})
