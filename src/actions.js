import { branch, setFlag, setExpanded } from './model.js'

export function commands(runtime, view) {
  const { store, options, announce } = runtime
  const { model, parents, state, hidden, expanded, strings: t } = view

  // A menu can outlive its tab, filter, or even a queued Web Lock. Recheck
  // membership at commit time without invalidating it on every status update.
  function change(update) {
    return store.change(prefs => {
      const live = runtime.current
      if (!live || live.model !== model || live.hidden !== hidden || live.flat !== view.flat || live.nested !== view.nested) return
      if (live.scope !== view.scope && (live.keys.length !== view.keys.length || view.keys.some(id => !live.scope.keys.has(id)))) return
      return update(prefs)
    }, state.revision)
  }

  async function finish(task, message, toast) {
    const result = await task
    if (runtime.disposed) return
    if (result.error) return announce(t[result.error] ?? t.failed, false)
    if (!result.changed) return
    if (toast) announce(message, true, {
      label: t.undo,
      async run() {
        const reply = await store.undo(result.token)
        if (reply.error) throw Error(t.stale)
      },
      failureLabel: t.stale,
    })
    return result
  }

  function fold(key, next) {
    if (!view.scope.keys.has(key) || !model.inView(key, hidden)) return
    if (runtime.current?.model !== model) return announce(t.stale, false)
    view.clearReveal()
    if (state.locked) return view.temporary(key, next)
    return finish(change(prefs => {
      let updated = prefs
      if (options.accordion && next) {
        const keep = branch(parents, key)
        const close = Object.keys(expanded).filter(k => model.inView(k, hidden) && !keep.has(k) && expanded[k])
        updated = setExpanded(updated, close, false)
        updated = setExpanded(updated, [...keep].reverse(), true)
      }
      if (options.accordion && !next) {
        const descendants = model.order.filter(id => expanded[id] && branch(parents, id).has(key))
        updated = setExpanded(updated, descendants, false)
      }
      return setExpanded(updated, [key], next)
    }))
  }

  function bulk(next) {
    if (state.locked || (options.accordion && next)) return
    view.clearReveal()
    const keys = view.keys.filter(key => expanded[key] !== next)
    return finish(change(prefs => setExpanded(prefs, keys, next)), t.updated, true)
  }

  async function flag(field, id, next) {
    if (!model.items.has(id) || state.locked || runtime.current?.model !== model) return announce(t.stale, false)
    const message = field === 'hidden' ? (next ? t.moved : t.restored) : t.updated
    const restoreFocus = field === 'hidden' && view.prepareFocus(id)
    const result = await finish(change(prefs => setFlag(prefs, field, id, next)), message, true)
    if (result && restoreFocus) restoreFocus()
  }

  function undo() {
    return finish(store.undo(state.token), t.undone, false)
  }

  function menu(id) {
    if (!model.items.has(id) || !view.scope.keys.has(id)) return []
    const root = model.roots.get(id)
    const pinned = model.pinned.has(id)
    const children = [
      { id: 'expansion', label: expanded[id] ? t.fold : t.unfold, run: () => fold(id, !expanded[id]) },
      { id: 'pin', label: pinned ? t.unpin : t.pin, disabled: state.locked, run: () => flag('top', id, !pinned) },
      { id: 'visibility', label: root === undefined ? t.hide : root === id ? t.restore : t.restoreParent,
        disabled: state.locked, run: () => flag('hidden', root ?? id, root === undefined) },
    ]
    if (state.token) children.push({ id: 'undo', label: t.undo, separatorBefore: true, run: undo })
    return [{ id: 'display', label: t.toolbar, children }]
  }
  return { fold, bulk, flag, undo, menu }
}
