import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore, decode, STORAGE_KEY } from '../src/preferences.js'
import { setFlag, setExpanded } from '../src/model.js'

function memory(value = null) {
  return {
    value, writes:0,
    getItem(key) { assert.equal(key, STORAGE_KEY); return this.value },
    setItem(key, next) { assert.equal(key, STORAGE_KEY); this.value = next; this.writes++ },
  }
}
const pin = id => prefs => setFlag(prefs, 'top', id, true)
for (const raw of ['','{','false','null','[]','{"version":2}','{"version":1,"hidden":"a"}',
  '{"version":1,"top":[1]}','{"version":1,"hidden":[""]}','{"version":1,"closed":["a"],"open":["a"]}']) {
  test('invalid or unknown document preserved ' + raw, async () => {
    const storage = memory(raw)
    const store = createStore(storage)
    assert(store.getSnapshot().locked)
    assert.equal((await store.change(pin('x'))).error,'locked')
    assert.equal(storage.writes,0)
    assert.equal(storage.value,raw)
  })
}
test('v1 unknown data survives change and undo without prototype keys', async () => {
  const storage = memory('{"version":1,"__proto__":{},"constructor":{},"top":["a","a"],"other":{"key":1}}')
  const store = createStore(storage)
  const action = await store.change(pin('b'))
  assert.deepEqual(JSON.parse(storage.value).top,['a','b'])
  await store.undo(action.token)
  const next = JSON.parse(storage.value)
  assert(!Object.hasOwn(next,'__proto__') && !Object.hasOwn(next,'constructor'))
  assert.deepEqual(next.other,{key:1})
  assert.deepEqual(next.top,['a'])
})

test('simultaneous windows take turns and preserve independent edits', async () => {
  const storage = memory()
  let wait = Promise.resolve()
  const locks = { request: (_, fn) => wait = wait.then(fn) }
  const one = createStore(storage,locks), two = createStore(storage,locks)
  const [a,b] = await Promise.all([one.change(pin('a')),two.change(pin('b'))])
  assert.deepEqual(decode(storage.value).top,['a','b'])
  assert.equal((await one.undo(a.token)).error,'stale')
  assert((await two.undo(b.token)).changed)
  assert.deepEqual(decode(storage.value).top,['a'])
  assert.equal((await one.undo(a.token)).error,'stale')
})

test('failed save does not publish a false success and can be retried', async () => {
  const storage = memory()
  const store = createStore(storage)
  const set = storage.setItem
  storage.setItem = () => { throw Error('quota') }
  assert.equal((await store.change(pin('z'))).error,'failed')
  assert.deepEqual(store.getSnapshot().prefs.top,[])
  storage.setItem = set
  assert((await store.change(pin('z'))).changed)
  assert(!store.getSnapshot().error)
})

test('revoked storage cannot cause an unguarded write', async () => {
  const store = createStore(undefined)
  assert.equal((await store.change(pin('x'))).error,'locked')
})

test('silently rejected writes never receive a successful undo token', async () => {
  const storage = memory()
  storage.setItem = () => {}
  const store = createStore(storage)
  const result = await store.change(pin('x'))
  assert.equal(result.error, 'failed')
  assert.deepEqual(store.getSnapshot().prefs.top, [])
  assert.equal(store.getSnapshot().token, undefined)
})

test('a concurrent change immediately after writing wins over local presentation', async () => {
  const storage = memory()
  storage.setItem = () => { storage.value = JSON.stringify({version:1,hidden:['other']}) }
  const store = createStore(storage)
  assert.equal((await store.change(pin('x'))).error, 'failed')
  assert.deepEqual(store.getSnapshot().prefs.hidden, ['other'])
  assert.equal(store.getSnapshot().token, undefined)
})

test('large bulk fold commits once, skips no-ops and supports a single undo', async () => {
  const storage = memory()
  const store = createStore(storage)
  const keys = Array.from({length:10000},(_,i)=>String(i))
  const fold = prefs => setExpanded(prefs,keys,false)
  const action = await store.change(fold)
  assert.deepEqual(await store.change(fold),{})
  assert.equal(storage.writes,1)
  await store.undo(action.token)
  assert.equal(storage.writes,2)
  assert.equal((await store.undo(action.token)).error,'stale')
})

test('a changed document invalidates commands from an old menu', async () => {
  const storage = memory()
  const store = createStore(storage)
  const old = store.getSnapshot().revision
  await store.change(pin('a'))
  assert.equal((await store.change(pin('b'),old)).error,'stale')
})

test('read-back mismatch aborts a write in WebViews without Web Locks', async () => {
  const storage = memory()
  const store = createStore(storage)
  const result = await store.change(prefs => {
    storage.value = JSON.stringify({version:1,top:['other']})
    return pin('a')(prefs)
  })
  assert.equal(result.error,'stale')
  assert.equal(storage.writes,0)
  assert.deepEqual(store.getSnapshot().prefs.top,['other'])
})

test('cleanup is idempotent and cancels queued writes', async () => {
  const storage = memory()
  const store = createStore(storage)
  const pending = store.change(pin('a'))
  store.dispose()
  store.dispose()
  assert.equal((await pending).error,'disposed')
  assert.equal(storage.writes,0)
})

test('storage clear invalidates undo, subscribers can detach', async () => {
  const storage = memory()
  const store = createStore(storage)
  let seen = 0
  const stop = store.subscribe(()=>seen++)
  const change = await store.change(pin('a'))
  stop()
  storage.value = null
  store.refresh()
  assert.equal(seen,1)
  assert.equal((await store.undo(change.token)).error,'stale')
})
