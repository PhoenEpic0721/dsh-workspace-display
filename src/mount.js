import { defaults, CONFIG_KEY, optionsFrom } from '../lib/options.js'
import { createStore, readLegacy, STORAGE_KEY } from './preferences.js'
import { components } from './components.js'

function safely(callback) {
  try { return callback() } catch { return undefined }
}

export function mount(ctx, config, require, original, adapted, css) {
  const options = { ...defaults, ...optionsFrom(globalThis[CONFIG_KEY]), ...optionsFrom(config) }
  const slot = 'sidebar.workspaces'
  let disposed = false, timer, subscription, active, attempts = 0
  const get = name => safely(() => ctx.get(name))

  function detach() {
    const previous = active
    active = undefined
    if (!previous) return
    previous.disposed = true
    for (const cleanup of previous.cleanup.reverse()) safely(cleanup)
  }

  function stop() {
    if (disposed) return
    disposed = true
    clearTimeout(timer)
    safely(() => subscription?.())
    detach()
  }

  function install(entry) {
    const React = require('react')
    const native = entry.component
    const storage = safely(() => globalThis.localStorage)
    const store = createStore(storage, safely(() => navigator.locks))
    const runtime = active = {
      store, options, legacy: readLegacy(storage), entry, disposed: false, cleanup: [store.dispose],
      menuListeners: new Set(),
      announce: (...args) => safely(() => get('contextMenus')?.notify(...args)),
    }
    const Browser = adapted(require, components(React, runtime))
    const h = React.createElement
    class Boundary extends React.Component {
      state = { failed: false }
      componentDidMount() { runtime.boundaries.add(this) }
      componentWillUnmount() { runtime.boundaries.delete(this) }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch() {
        if (runtime === active) stop()
        console.warn('[dsh-workspace-collapse] rendering failed, restored native workspace')
      }
      render() {
        // Native search requests are monotonic. A remount on collapse replays
        // the last request, discards the query and expands the sidebar again.
        return h(this.state.failed || runtime.disposed ? native : Browser, this.props)
      }
    }
    runtime.boundaries = new Set()
    runtime.cleanup.push(() => {
      for (const boundary of runtime.boundaries) boundary.forceUpdate()
      runtime.boundaries.clear()
    })
    const style = document.createElement('style')
    style.setAttribute('data-wd-style', '')
    style.textContent = css
    document.head.appendChild(style)
    runtime.cleanup.push(() => style.remove())
    function synchronize(event) {
      if (event.key == null || event.key === STORAGE_KEY) store.refresh()
    }
    for (const type of ['storage','pageshow','focus']) {
      window.addEventListener(type, synchronize)
      runtime.cleanup.push(() => window.removeEventListener(type, synchronize))
    }
    runtime.component = Boundary
    entry.component = Boundary
    runtime.cleanup.push(() => { if (entry.component === Boundary) entry.component = native })
  }

  function connectMenu() {
    const menus = get('contextMenus')
    if (!active || active.menu || !menus?.register) return
    const runtime = active
    // Refresh menu labels only after React has committed the matching commands.
    const committed = {
      subscribe(fn) { runtime.menuListeners.add(fn); return () => runtime.menuListeners.delete(fn) },
    }
    const release = menus.register({
      id: 'dsh-wsc.display', target: 'workspace', order: 220,
      observe: () => [committed],
      resolve: target => runtime.current?.menu(target?.workspaceId) ?? [],
    })
    runtime.menu = true
    runtime.cleanup.push(() => runtime.menuListeners.clear())
    runtime.cleanup.push(() => release?.())
  }

  // DSH can publish the slots service after this factory has become active.
  // Once the slot exists, listen for owner changes instead of polling the DOM.
  function reconcile() {
    if (disposed) return
    clearTimeout(timer)
    try {
      const slots = get('slots')
      if (slots && !subscription) subscription = safely(() => slots.subscribe(slot, reconcile))
      const candidates = slots?.entries(slot) ?? []
      const owner = candidates.length === 1 ? candidates[0] : undefined
      const entry = owner?.store && Object.hasOwn(owner.children ?? {}, 'sidebar.workspaces.directoryFlow') ? owner : undefined
      if (active && (active.entry !== entry || active.component !== entry?.component)) detach()
      if (entry && !active) {
        if (typeof entry.component !== 'function' || Function.prototype.toString.call(entry.component) !== original) {
          console.warn('[dsh-workspace-collapse] unknown workspace component, skipped')
          return
        }
        install(entry)
      }
      safely(connectMenu)
      if ((!active || !active.menu) && attempts++ < 80) timer = setTimeout(reconcile, Math.min(500, 40 + attempts * 25))
    } catch {
      stop()
      console.warn('[dsh-workspace-collapse] incompatible services, restored native workspace')
    }
  }

  try {
    if (typeof ctx.effect === 'function') ctx.effect(() => stop)
    reconcile()
    return stop
  } catch { stop() }
}
