export const STORAGE_KEY = 'dsh-workspace-collapse.display.v1'
export const LEGACY_KEY = 'dsh.workspace.collapse.v1'

const fields = ['hidden', 'top', 'open', 'closed']
const empty = () => ({ version: 1, hidden: [], top: [], open: [], closed: [] })

export function decode(raw) {
  if (raw === null) return empty()
  const data = JSON.parse(raw)
  if (data?.version !== 1) throw Error('version')
  const prefs = empty()
  for (const key of fields) {
    if (!Object.hasOwn(data, key)) continue
    const ids = data[key]
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || (!id && ['hidden', 'top'].includes(key)))) {
      throw Error('format')
    }
    prefs[key] = [...new Set(ids)]
  }
  const closed = new Set(prefs.closed)
  if (prefs.open.some(id => closed.has(id))) throw Error('conflict')
  for (const [key, value] of Object.entries(data)) {
    if (!Object.hasOwn(prefs, key) && !['__proto__', 'prototype', 'constructor'].includes(key)) prefs[key] = value
  }
  return prefs
}

export function readLegacy(storage) {
  const result = { closed: new Set(), auto: new Set() }
  try {
    const data = JSON.parse(storage.getItem(LEGACY_KEY))
    if (data?.version === 1) {
      if (Array.isArray(data.userCollapsed)) result.closed = new Set(data.userCollapsed)
      if (Array.isArray(data.autoExpanded)) result.auto = new Set(data.autoExpanded)
    }
  } catch { /* The old ledger is read-only and never required. */ }
  return result
}

// One atomic document per command. Versions from other windows invalidate undo,
// including after a sequence of writes that returns to identical visible settings.
export function createStore(storage, locks) {
  const listeners = new Set()
  let raw, snapshot, undo, disposed = false, revision = 0

  function publish(prefs, locked = false, error = '') {
    snapshot = { prefs, locked, error, token: undo?.token, revision: ++revision }
    for (const fn of listeners) {
      try { fn() } catch { /* A subscriber cannot roll back a completed write. */ }
    }
  }

  function refresh() {
    if (disposed) return
    try {
      const value = storage.getItem(STORAGE_KEY)
      if (raw === value && snapshot) return
      undo = undefined
      raw = value
      publish(decode(value))
    } catch {
      undo = undefined
      raw = undefined
      publish(empty(), true, 'locked')
    }
  }
  refresh()

  function edit(update, token, expectedRevision) {
    const commit = () => {
      if (disposed) return { error: 'disposed' }
      refresh()
      if (snapshot.locked) return { error: 'locked' }
      if (token !== undefined && token !== undo?.token) return { error: 'stale' }
      if (expectedRevision !== undefined && expectedRevision !== revision) return { error: 'stale' }
      const before = snapshot.prefs
      const after = token === undefined ? update(before) : undo.before
      if (!after) return { error: 'stale' }
      if (fields.every(name => JSON.stringify(before[name]) === JSON.stringify(after[name]))) return {}
      const serialized = JSON.stringify({ ...after, workspaceDisplayRevision: globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random() })
      const prefs = decode(serialized)
      if (storage.getItem(STORAGE_KEY) !== raw) {
        refresh()
        return { error: 'stale' }
      }
      storage.setItem(STORAGE_KEY, serialized)
      if (storage.getItem(STORAGE_KEY) !== serialized) {
        refresh()
        return { error: 'failed' }
      }
      raw = serialized
      undo = token === undefined ? { before, token: prefs.workspaceDisplayRevision } : undefined
      publish(prefs)
      return { changed: true, token: undo?.token }
    }
    // Web Locks serialize cooperating windows. Older WebViews use the second read above.
    return Promise.resolve().then(() => locks?.request ? locks.request(STORAGE_KEY, commit) : commit())
      .catch(() => {
        if (!disposed) publish(snapshot.prefs, snapshot.locked, 'failed')
        return { error: 'failed' }
      })
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    refresh,
    change: (update, revision) => edit(update, undefined, revision),
    undo: token => token ? edit(null, token) : Promise.resolve({ error: 'stale' }),
    dispose() { disposed = true; listeners.clear(); undo = undefined },
  }
}
