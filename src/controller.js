import { indexWorkspaces, project, summarize, expansion, flatOrder, branch } from './model.js'
import { scopeFor, focusAfterMove, sameLane } from './scope.js'
import { language } from './labels.js'
import { commands } from './actions.js'

// Only address live rows in this sidebar. DSH keeps inert clones while animating exits.
export function rowElements(element) {
  const container = element?.closest('[data-wd-root]')
  return [...(container?.querySelectorAll('[data-sidebar-list-area] [data-row-key][data-wd-row]') ?? [])]
}

function nextFocus(toolbar, model, root) {
  const rows = rowElements(toolbar.current)
  const active = document.activeElement
  const focused = rows.find(row => row.contains(active))
  if (!focused || !branch(model.parents, focused.dataset.wdRow).has(root)) return
  const ids = rows.map(row => row.dataset.wdRow)
  const id = focusAfterMove(ids, ids.includes(root) ? root : focused.dataset.wdRow, model)
  return () => requestAnimationFrame(() => {
    // Ignore async commits after the user has already moved on.
    if (!toolbar.current || (document.activeElement !== document.body && document.activeElement !== active)) return
    const target = rowElements(toolbar.current).find(row => row.dataset.wdRow === id)
    const button = toolbar.current.querySelector('[aria-pressed=true]')
    ;(target ?? button)?.focus()
  })
}

export function controller(React, runtime) {
  const { useMemo, useState, useLayoutEffect, useEffect, useRef } = React
  const { store, options, legacy } = runtime

  return function useSidebar({ workspaceTree, workspaces, list, statuses, groupBy, currentRowId, groupExpansion,
    revealSessionId, setRevealSessionId, visibleIds, archivedOnly, panelActive, locale }) {
    const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
    const [region, setRegion] = useState(false)
    const [temp, setTemp] = useState(null)
    const [drag, setDrag] = useState(null)
    const previous = useRef(new Set())
    const toolbar = useRef(null)
    const index = useMemo(() => indexWorkspaces(workspaces, workspaceTree), [workspaces, workspaceTree])
    const model = useMemo(() => project(index, state.prefs), [index, state.prefs])
    const tree = groupBy === 'workspace-tree'
    const scope = useMemo(() => scopeFor(model, visibleIds, archivedOnly, tree), [model, visibleIds, archivedOnly, tree])
    const owner = id => id === undefined ? undefined : model.owners.get(id) ?? ''
    const current = panelActive || !scope.sessions.has(currentRowId) ? undefined : owner(currentRowId)
    // Native search acknowledges a hit after scrolling. Keep it open for this
    // session, but never record that temporary override as a manual preference.
    const [lastHit, setLastHit] = useState()
    useLayoutEffect(() => {
      if (revealSessionId !== undefined) setLastHit(revealSessionId)
      else if (lastHit !== currentRowId) setLastHit(undefined)
    }, [revealSessionId, currentRowId, lastHit])
    const reveal = owner(revealSessionId ?? (lastHit === currentRowId ? lastHit : undefined))
    const hidden = scope.hidden.length > 0 && (revealSessionId === undefined ? region : model.roots.has(reveal))
    const flat = groupBy === 'flat' && !hidden
    const nested = tree || hidden
    const parents = scope.parents
    const strings = language(locale)
    useLayoutEffect(() => { if (hidden !== region) setRegion(hidden) }, [hidden, region])
    useEffect(() => {
      if (!options.collapseTransientOnLeave && current !== undefined) previous.current.add(current)
    }, [current])
    useEffect(() => { if (!state.locked) setTemp(null) }, [state.locked])
    const expanded = useMemo(() => expansion({ model, parents, scope, prefs: state.prefs, legacy,
      native: groupExpansion, options, current, reveal, sticky: previous.current, hidden,
      temporary: state.locked ? temp : undefined,
    }), [model, scope, parents, state, groupExpansion, current, reveal, hidden, temp])
    const status = useMemo(() => summarize(model, list, statuses, options, scope), [model, list, statuses, scope])
    const active = useMemo(() => branch(parents, current), [parents, current])
    const keys = hidden ? scope.hidden : scope.main
    const desk = {
      allHidden: !hidden && (flat ? scope.hiddenSessionsOnly : scope.hidden.length > 0 && !scope.main.length),
      clearReveal() { setLastHit(undefined); setRevealSessionId(undefined) },
      locate() { if (current !== undefined) setRevealSessionId(currentRowId) },
      prepareFocus: id => nextFocus(toolbar, model, id),
      strings, model, scope, state, expanded, keys, status, active, current, hidden, flat, nested, parents,
      options, toolbar, setRegion, drag, setDrag, flatOrder,
      canSort: (source, target) => sameLane(model, scope, hidden, source, target),
      temporary: (key, next) => setTemp(prev => ({ ...prev, [key]: next })),
      filterFlat: ids => ids.filter(id => !model.roots.has(model.owners.get(id))),
    }
    Object.assign(desk, commands(runtime, desk))
    useLayoutEffect(() => {
      runtime.current = desk
      return () => { if (runtime.current === desk) runtime.current = null }
    })
    useLayoutEffect(() => {
      for (const refresh of runtime.menuListeners) refresh()
    }, [model, state, expanded, hidden, strings])
    useEffect(() => {
      if (!drag) return
      if (drag.model !== model || drag.hidden !== hidden) { setDrag(null); return }
      const cancel = () => setDrag(null)
      const escape = event => { if (event.key === 'Escape') cancel() }
      window.addEventListener('dragend', cancel)
      window.addEventListener('keydown', escape, true)
      window.addEventListener('blur', cancel)
      return () => {
        window.removeEventListener('dragend', cancel)
        window.removeEventListener('keydown', escape, true)
        window.removeEventListener('blur', cancel)
      }
    }, [drag, model, hidden])
    return desk
  }
}
