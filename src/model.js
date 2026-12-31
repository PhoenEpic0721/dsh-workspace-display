// DSH owns path spelling, separator handling and nearest-parent selection.
// Skip ambiguous parents so hiding one duplicate cannot hide unrelated rows.
function parentsOf(items, { folderPath, owningParentFolder }) {
  const index = new Map()
  for (const [id, item] of items) {
    if (typeof item.path !== 'string' || !item.path) continue
    const path = folderPath(item.path)
    index.set(path, index.has(path) ? undefined : id)
  }
  const paths = [...index.values()].filter(id => id !== undefined).map(id => items.get(id).path)
  const parents = new Map()
  for (const [id, item] of items) {
    if (typeof item.path !== 'string' || !item.path) continue
    const parent = owningParentFolder(item.path, paths)
    if (parent !== undefined) parents.set(id, index.get(folderPath(parent)))
  }
  return parents
}

export function indexWorkspaces(rows, workspaceTree) {
  const items = new Map()
  const owners = new Map()
  for (const row of rows) {
    const id = row?.workspaceId
    if (typeof id !== 'string' || !id || items.has(id)) continue
    items.set(id, row)
    for (const session of row.sessionIds ?? []) {
      if (!owners.has(session)) owners.set(session, id)
    }
  }
  const parents = parentsOf(items, workspaceTree)
  const children = new Map()
  for (const id of items.keys()) {
    const parent = parents.get(id)
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(id)
  }
  // Parent first, even if the host streams a child before its parent.
  const order = [...(children.get(undefined) ?? [])]
  for (const id of order) {
    for (const child of children.get(id) ?? []) order.push(child)
  }
  return { items, owners, parents, order, visiblePendingKind: workspaceTree.visiblePendingKind }
}

export function project(index, prefs) {
  const explicit = new Set(prefs.hidden)
  const pinned = new Set(prefs.top)
  const roots = new Map()
  const parents = new Map()
  for (const id of index.order) {
    const parent = index.parents.get(id)
    const root = roots.get(parent) ?? (explicit.has(id) ? id : undefined)
    if (root !== undefined) roots.set(id, root)
    if (parent !== undefined && root !== id) parents.set(id, parent)
  }
  const inView = (id, hidden) => roots.has(id) === hidden
  function groups(all, hidden) {
    const first = [], rest = []
    for (const group of all) {
      if (!inView(group.key, hidden)) continue
      const bucket = pinned.has(group.key) ? first : rest
      bucket.push(group)
    }
    // The host subsequently buckets groups by parent, preserving this stable partition.
    return first.concat(rest)
  }
  return { ...index, roots, parents, pinned, groups, inView }
}

export function flatOrder(canonical, visible, next) {
  if (!Array.isArray(next) || visible.length !== next.length) return
  const ids = new Set(visible)
  const all = new Set(canonical)
  if (ids.size !== visible.length || all.size !== canonical.length || new Set(next).size !== ids.size) return
  if (next.some(id => !ids.has(id) || !all.has(id))) return
  let i = 0
  return canonical.map(id => ids.has(id) ? next[i++] : id)
}

// Ordered from passive to actionable. An unread failure must never look successful.
export const statusKinds = Object.freeze(['', 'unread', 'running', 'failure', 'waiting'])

export function summarize(model, list, statuses, options, scope) {
  const result = new Map()
  if (!options.showGroupStatus) return result
  const parent = new Map()
  for (const [id, entry] of Object.entries(list.projectionsBySession ?? {})) {
    const children = entry?.values?.subagentCatalog
    if (!Array.isArray(children)) continue
    for (const child of children) {
      if (child?.id) parent.set(child.id, id)
    }
  }
  function owner(session) {
    const seen = new Set()
    while (!seen.has(session)) {
      seen.add(session)
      const row = list.byId[session]
      const next = parent.get(session) ?? (['subagent','side'].includes(row?.origin) ? row.parentId : undefined)
      if (next === undefined) break
      session = next
    }
    if (scope && !scope.sessions.has(session)) return undefined
    return model.owners.get(session) ?? ''
  }
  const bump = (key, rank) => {
    if (key !== undefined && rank > (result.get(key) ?? 0)) result.set(key, rank)
  }
  for (const [id, state] of statuses) {
    if (!state) continue
    const pending = model.visiblePendingKind(state.pendingInteraction?.kind)
    const running = state.running ?? list.byId[id]?.running
    const failed = state.completionUnread === true && state.completionFailed === true
    const rank = pending ? 4 : failed ? 3 : running ? 2 : state.completionUnread ? 1 : 0
    if (rank) bump(owner(id), rank)
  }
  // Session summaries can arrive before the status stream. An explicit false
  // from the stream always wins over an older running summary.
  for (const id of Object.keys(list.byId)) {
    if (list.byId[id]?.running && !statuses.get(id)) bump(owner(id), 2)
  }
  // The hidden forest has no edge back into a visible workspace.
  if (options.statusBubbleUp) {
    const parents = scope?.parents ?? model.parents
    for (let i = model.order.length - 1; i >= 0; i--) {
      const id = model.order[i]
      if (parents.has(id)) bump(parents.get(id), result.get(id) ?? 0)
    }
  }
  return result
}

export function branch(parents, key) {
  const path = new Set()
  while (key !== undefined && !path.has(key)) {
    path.add(key)
    key = parents.get(key)
  }
  return path
}

// Manual intent is persisted. Following a session or revealing a search hit is temporary.
export function expansion({ model, parents, prefs, legacy, native, options, current, reveal, sticky = [], hidden, scope, temporary }) {
  const open = new Set(prefs.open)
  const closed = new Set(prefs.closed)
  // Read-only storage still permits local folds. Apply them as manual choices
  // before revealing a hit, so a temporary fold cannot block explicit location.
  for (const [id, next] of Object.entries(temporary ?? {})) {
    if (next) { closed.delete(id); open.add(id) }
    else { open.delete(id); closed.add(id) }
  }
  const folded = id => closed.has(id) || (!open.has(id) && (legacy.closed.has(id)
    || (Object.hasOwn(native, id) && native[id] === false)))
  const ancestors = new Set(parents.values())
  const state = Object.create(null)
  for (const key of [...model.order, '']) {
    if (scope && (!scope.keys.has(key) || !model.inView(key, hidden))) {
      state[key] = false
      continue
    }
    const inherited = Object.hasOwn(native, key) && !legacy.auto.has(key) ? native[key]
      : !options.defaultCollapsed && ancestors.has(key)
    state[key] = open.has(key) || (!folded(key) && inherited === true)
  }
  if (options.expandCurrent) {
    for (const id of [...sticky, current]) {
      if (scope && (!scope.keys.has(id) || !model.inView(id, hidden))) continue
      for (const key of branch(parents, id)) {
        if (!folded(key)) state[key] = true
      }
    }
  }
  if (!scope || (scope.keys.has(reveal) && model.inView(reveal, hidden))) {
    for (const key of branch(parents, reveal)) state[key] = true
  }
  if (options.accordion) {
    const candidates = [reveal, ...[...open].reverse(), current, ...model.order, '']
    const selected = candidates.find(id => {
      if (id === undefined || !state[id] || !model.inView(id, hidden)) return false
      // Do not resurrect a manually folded ancestor via an older open descendant.
      for (let parent = parents.get(id); parent !== undefined; parent = parents.get(parent)) {
        if (!state[parent] && folded(parent)) return false
      }
      return true
    })
    const keep = branch(parents, selected)
    for (const key of Object.keys(state)) state[key] = keep.has(key)
  }
  return state
}

export function setFlag(prefs, field, id, enabled) {
  const set = new Set(prefs[field])
  if (enabled) set.add(id)
  else set.delete(id)
  return { ...prefs, [field]: [...set] }
}

export function setExpanded(prefs, keys, expanded) {
  const open = new Set(prefs.open)
  const closed = new Set(prefs.closed)
  for (const key of keys) {
    open.delete(key)
    closed.delete(key)
    if (expanded) open.add(key)
    else closed.add(key)
  }
  return { ...prefs, open: [...open], closed: [...closed] }
}
