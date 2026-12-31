import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../lib/options.js'
import { project } from '../src/model.js'
import { indexWorkspaces } from './native-tree.mjs'
import { createStore } from '../src/preferences.js'
import { scopeFor } from '../src/scope.js'
import { language } from '../src/labels.js'
import { commands } from '../src/actions.js'

function queued() {
  let commit, saved = null
  const store = createStore({getItem: () => saved, setItem: (_, value) => { saved = value }}, {
    request(_, update) { return new Promise(resolve => { commit = () => resolve(update()) }) },
  })
  const state = store.getSnapshot()
  const model = project(indexWorkspaces([
    {workspaceId:'lab', path:'/lab', sessionIds:['1']}, {workspaceId:'ui', path:'/ui', sessionIds:['2']},
  ]), state.prefs)
  const scope = scopeFor(model, ['1','2'], false, true)
  const view = { model, scope, keys:scope.main, parents:scope.parents, state, hidden:false, flat:false,
    nested:true, strings:language('en'), expanded:{}, prepareFocus() {}, clearReveal() {} }
  const notices = []
  const runtime = {store, options:defaults, current:view, announce: (...args) => notices.push(args)}
  const actions = commands(runtime,view)
  return { runtime, actions, notices, finish:async task => {
    await Promise.resolve()
    commit()
    await task
    return JSON.parse(saved)
  } }
}

test('workspace menu leaves single-group expansion to the native row', () => {
  const { actions, runtime } = queued()
  const ids = () => actions.menu('lab')[0].children.map(item => item.id)
  assert.deepEqual(ids(), ['pin', 'visibility'])
  runtime.current.expanded.lab = true
  assert.deepEqual(ids(), ['pin', 'visibility'])
})

test('queued bulk expansion cannot touch workspaces after switching to archives', async () => {
  const { runtime, actions, notices, finish } = queued()
  const task = actions.bulk(true)
  const scope = scopeFor(runtime.current.model,['2'],true,true)
  runtime.current = {...runtime.current, scope, keys:scope.main}
  assert.equal(await finish(task),null)
  assert.equal(notices.at(-1)[1],false)
})

test('a menu from another region cannot commit after switching regions', async () => {
  const { runtime, actions, finish } = queued()
  const task = actions.flag('hidden','lab',true)
  runtime.current = {...runtime.current, hidden:true}
  assert.equal(await finish(task),null)
})

test('a session refresh with unchanged workspace scope does not discard a pin', async () => {
  const { runtime, actions, finish } = queued()
  const task = actions.flag('top','ui',true)
  const scope = scopeFor(runtime.current.model,['2','1'],false,true)
  runtime.current = {...runtime.current, scope, keys:scope.main}
  assert.deepEqual((await finish(task)).top,['ui'])
})
