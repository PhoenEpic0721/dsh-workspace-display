import { branch, statusKinds } from './model.js'
import { controller, rowElements } from './controller.js'
import { icons } from './icons.js'

const dragType = 'application/x-dsh-workspace-display'

export function components(React, runtime) {
  const h = React.createElement
  const Context = React.createContext(null)
  const useDesk = () => React.useContext(Context)
  const wrap = (desk, child) => h(Context.Provider, { value: desk }, child)
  const icon = icons(h)

  function button(action, label, onClick, disabled) {
    return h('button', { type: 'button', className: 'wd-tool', 'data-wd': action, title: label,
      'aria-label': label, disabled, onClick }, icon(action))
  }

  function Segment({ concealed, label, count }) {
    const d = useDesk()
    const { strings: t, hidden, state, model, drag } = d
    const target = drag && drag.hidden !== concealed && drag.model === model && !state.locked
    function onDrop(event) {
      event.preventDefault()
      event.stopPropagation()
      d.setDrag(null)
      if (target && event.dataTransfer.getData(dragType) === drag.id) d.flag('hidden', drag.id, concealed)
    }
    const title = label + ' · ' + count
    return h('button', {
      type: 'button', className: 'wd-segment', 'data-wd': concealed ? 'hidden' : 'main',
      'aria-label': title, 'aria-pressed': hidden === concealed,
      disabled: concealed && !count && !target, title: target ? concealed ? t.dropHide : t.dropRestore : title,
      'data-drop': target ? 'yes' : undefined,
      onClick() { if (hidden !== concealed) { d.clearReveal(); d.setRegion(concealed) } },
      onDragOver: target ? event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } : undefined,
      onDrop: target ? onDrop : undefined,
    }, concealed && icon('hide', 14), h('span', null, label), h('b', null, count > 99 ? '99+' : count))
  }

  function Toolbar() {
    const d = useDesk()
    const { strings: t, hidden, state, scope, drag } = d
    // A child remembered as expanded behind a folded parent is not visible.
    const anyOpen = d.keys.some(id => !d.parents.has(id) && d.expanded[id])
    const collapse = anyOpen || d.options.accordion
    const disabled = state.locked || !d.keys.length || (d.options.accordion && !anyOpen)
    return h('div', { className: 'wd-tools', ref: d.toolbar },
      h('div', { className: 'wd-bar', role: 'group', 'aria-label': t.toolbar },
        h('div', { className: 'wd-switch' },
          h(Segment, { concealed: false, label: t.main, count: scope.visibleCount }),
          h(Segment, { concealed: true, label: t.hidden, count: scope.hidden.length })),
        button('locate', t.locate, d.locate, d.current === undefined),
        !d.flat && button(collapse ? 'collapse' : 'expand', collapse ? t.collapse : t.expand, () => d.bulk(!collapse), disabled),
        button('undo', t.undo, d.undo, !state.token)),
      h('div', { className: 'wd-note', role: 'status' }, state.error ? t[state.error] : drag ? (hidden ? t.dropRestore : t.dropHide) : null))
  }

  function Empty({ rowState, onLeaveArchivedOnly, t }) {
    const d = useDesk()
    const archived = rowState.archivedFilter === 'only'
    const message = archived ? d.strings.hiddenArchives : d.flat ? d.strings.hiddenSessions : d.strings.empty
    return h('div', { className: 'wd-empty', 'data-row-key': 'empty' }, icon('hide', 24), message,
      h('button', { type: 'button', 'data-wd': 'show-hidden', onClick() {
        d.clearReveal()
        d.setRegion(true)
        d.toolbar.current?.querySelector('[data-wd=hidden]')?.focus()
      } }, d.strings.show),
      archived && h('button', { type: 'button', 'data-wd': 'leave-archives', onClick: onLeaveArchivedOnly }, t('empty.viewOthers')))
  }

  function Mark({ group }) {
    const d = useDesk()
    const id = group.key
    const t = d.strings
    const rank = !group.expanded && d.status.get(id)
    const state = rank && statusKinds[rank]
    const root = d.model.roots.get(id)
    const inherited = d.hidden && root !== id
    const title = group.sessionCount + ' ' + (group.sessionCount === 1 ? t.session : t.sessions)
    const restoreName = inherited ? d.model.items.get(root)?.title : group.label
    const restoreLabel = (inherited ? t.restoreParent : t.restore) + (restoreName ? ' · ' + restoreName : '')
    const pinned = d.model.pinned.has(id)
    const pin = event => {
      event.stopPropagation()
      d.flag('top', id, !pinned)
    }
    const restore = event => {
      event.stopPropagation()
      d.flag('hidden', root, false)
    }
    // An archived child may be visible even when its parent has no archived sessions.
    const restoreHere = d.hidden && (!inherited || !d.scope.keys.has(root))
    return h('span', { className: 'wd-meta' },
      pinned && d.hidden && h('span', { className: 'wd-pin', role: 'img', title: t.pinned, 'aria-label': t.pinned }, icon('pin', 14)),
      state ? h('span', { className: 'wd-status', 'data-status': state, title: t[state], 'aria-label': t[state], role: 'img' }, icon(state, 15))
        : group.sessionCount > 0 && h('span', { className: 'wd-count', title, 'aria-label': title }, group.sessionCount),
      id && !d.hidden && button('pin', (pinned ? t.unpin : t.pin) + ' · ' + group.label, pin, d.state.locked),
      restoreHere && button('restore', restoreLabel, restore, d.state.locked))
  }

  function useRow(group) {
    const d = useDesk()
    const id = group.key
    function onKeyDown(event) {
      if (event.target !== event.currentTarget || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.nativeEvent.isComposing) return
      const el = event.currentTarget
      const rows = rowElements(el)
      const i = rows.indexOf(el)
      if (i < 0) return
      const focus = n => rows[Math.max(0, Math.min(n, rows.length - 1))]?.focus()
      switch (event.key) {
        case 'ArrowDown': focus(i + 1); break
        case 'ArrowUp': focus(i - 1); break
        case 'Home': focus(0); break
        case 'End': focus(rows.length - 1); break
        case 'ArrowRight':
          if (!group.expanded) el.click()
          else if (d.parents.get(rows[i + 1]?.dataset.wdRow) === id) focus(i + 1)
          break
        case 'ArrowLeft':
          if (group.expanded) el.click()
          else rows.find(row => row.dataset.wdRow === d.parents.get(id))?.focus()
          break
        case 'Enter': case ' ': if (!event.repeat) el.click(); break
        default: return
      }
      event.preventDefault()
      event.stopPropagation()
    }
    return {
      'data-wd-row': id, 'data-current': d.current === id ? 'yes' : d.active.has(id) ? 'parent' : undefined,
      'data-pinned': d.model.pinned.has(id) || undefined,
      'aria-current': d.current === id ? 'location' : undefined,
      'aria-level': branch(d.parents, id).size, tabIndex: 0, onKeyDown,
      onDragStartCapture(event) {
        if (!id || !event.currentTarget.draggable || event.target !== event.currentTarget || d.state.locked) return
        if (d.hidden && d.model.roots.get(id) !== id) return
        event.dataTransfer.setData(dragType, id)
        d.setDrag({ id, model: d.model, hidden: d.hidden })
      },
    }
  }
  return { useSidebar: controller(React, runtime), useDesk, useRow, wrap, Toolbar, Mark, Empty }
}
