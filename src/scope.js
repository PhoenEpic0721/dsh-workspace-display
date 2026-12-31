// The host decides which sessions belong in the current archive view. Keep the
// complete index for drag ordering and visibility, and a separate operation scope.
export function scopeFor(model, sessionIds, archivedOnly, tree) {
  const sessions = new Set(sessionIds)
  const owners = new Set()
  for (const id of sessions) owners.add(model.owners.get(id) ?? '')
  const keys = new Set()
  const parents = new Map()
  const nearest = new Map()
  const main = [], hidden = []
  for (const key of model.order) {
    const parent = nearest.get(model.parents.get(key))
    if (archivedOnly && !owners.has(key)) {
      nearest.set(key, parent)
      continue
    }
    keys.add(key)
    const concealed = model.roots.has(key)
    if ((tree || concealed) && parent !== undefined) parents.set(key, parent)
    nearest.set(key, key)
    if (concealed) hidden.push(key)
    else main.push(key)
  }
  const visibleCount = main.length
  if (owners.has('')) {
    keys.add('')
    main.push('')
  }
  const hiddenSessionsOnly = owners.size > 0 && [...owners].every(id => model.roots.has(id))
  return { sessions, keys, parents, main, hidden, visibleCount, hiddenSessionsOnly }
}

// A visible sibling in the same pin partition is the only valid drop target.
// Never hand the host the ID of an excluded workspace as a reordering anchor.
export function sameLane(model, scope, hidden, source, target) {
  return scope.keys.has(source) && scope.keys.has(target) && model.items.has(source) && model.items.has(target)
    && model.inView(source, hidden) && model.inView(target, hidden)
    && model.pinned.has(source) === model.pinned.has(target)
    && scope.parents.get(source) === scope.parents.get(target)
}

// Find the next surviving row when a whole branch moves to a different section.
export function focusAfterMove(rows, root, model) {
  const i = rows.indexOf(root)
  if (i === -1) return
  function outside(id) {
    while (id !== undefined && id !== root) id = model.parents.get(id)
    return id === undefined
  }
  return rows.slice(i + 1).find(outside) ?? rows[i - 1]
}
