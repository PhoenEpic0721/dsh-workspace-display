// Synthetic data only. Use the official loader definitions, CSS, React and row primitives.
const defs = new Map(), cache = new Map()
window.__ModuleLoader__ = { load(definition) {
  defs.set(definition.id + '/' + (definition.chunk || 'client.js'), definition)
} }
const reactId = '@deepseek-ai/dsh-client-ui-react'
const workspaceId = '@deepseek-ai/dsh-client-ui-workspace'
const primitives = '@deepseek-ai/dsh-client-ui-primitives'
function load(id, file = 'client.js') {
  const key = id + '/' + file
  if (cache.has(key)) return cache.get(key)
  const definition = defs.get(key)
  const value = definition.factory(name => {
    if (name.startsWith('./')) return load(id, name.slice(2))
    if (name === primitives + '/client') return load(primitives)
    if (name === '@deepseek-ai/cordis') return { Service: class {} }
    if (name === '@deepseek-ai/dsh-client-store') return { defineStore: () => ({}) }
    const get = defs.get(reactId + '/client.js').provides[name]
    if (get) return get(chunk => load(reactId, chunk.slice(2)))
    throw Error('Unresolved peer ' + name)
  })
  cache.set(key, value)
  return value
}

window.runFixture = () => {
  for (const id of [primitives, workspaceId]) {
    const css = defs.get(id + '/client.js').meta().stylesheets
    for (const [key, sheet] of Object.entries(css)) {
      if (!key.startsWith('src/client/')) continue
      const style = document.createElement('style')
      style.textContent = sheet.text({})
      document.head.appendChild(style)
    }
  }
  const React = load(reactId, 'client.react.js')
  const ReactDOM = load(reactId, 'client.react-dom-client.js')
  // The full DSH shell normally registers the SVGs used by native row icons.
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  svg.style.width = svg.style.height = '0'
  const parser = new DOMParser()
  for (const [id, source] of Object.entries(load(primitives).ICON_SYMBOLS)) {
    const icon = parser.parseFromString(source, 'image/svg+xml').documentElement
    const symbol = document.createElementNS(svg.namespaceURI, 'symbol')
    symbol.id = id
    for (const attr of icon.attributes) symbol.setAttribute(attr.name, attr.value)
    symbol.append(...icon.childNodes)
    svg.append(symbol)
  }
  document.body.prepend(svg)
  const native = load(workspaceId)
  const plugin = load('@local/dsh-workspace-collapse')
  const params = new URLSearchParams(location.search)
  const en = params.has('en')
  const summary = params.has('summary')
  const now = Date.now()
  const data = [
    ['studio', 'Studio', '设计工作台', 'Design studio', ['A','B','C']],
    ['ui', 'Studio/ui', '界面组件', 'UI components', ['D']],
    ['desk', 'Desk', '桌面客户端', 'Desktop client', ['E','F']],
    ['lab', 'Lab', '交互实验室', 'Interaction lab', ['G']],
    ['docs', 'Docs', summary ? '产品文档' : '产品文档与开发者体验指南', 'Documentation and developer experience', ['H','I']],
    ['notes', 'Notes', '随手记', 'Quick notes', []],
    ['old', 'Archive', '旧版探索', 'Early studies', ['J']],
    ['year', 'Archive/2024', '年度回顾', 'Retrospective', ['K']],
  ]
  const items = data.map(([workspaceId, path, title, english, sessionIds]) => ({
    workspaceId, path: '/demo/' + path, title: en ? english : title, sessionIds, createdAt: new Date(now - 3000000).toISOString(),
  }))
  const names = en ? ['Navigation patterns','Motion study','Release checklist','Color tokens','Sync status','New window','Prototype','Docs','FAQ','Archive','Annual report']
    : ['侧栏导航设计','动效细节讨论','发布前检查清单','色彩规范','同步状态','新建窗口','交互原型','使用指南','常见问题','早期草稿','年度回顾']
  const ids = items.flatMap(w => w.sessionIds)
  const byId = Object.fromEntries(ids.map((id, i) => [id, {
    id, title: names[i], blank: false, updatedAt: now - 60000 * (4 + i * 7), running: id === 'E',
    retainedBy: { mainView: !summary && i === 0 ? 1 : 0 }, cwd: '/demo',
  }]))
  const list = { phase: 'ready', state: 'ready', ids, byId, projectionsBySession: {} }
  const workspaces = { phase: 'ready', state: 'ready', items, archivedSessionIds: [], pinnedSessionIds: [] }
  let statuses = new Map([['E',{ running: true }], ['G',{ pendingInteraction: { kind: 'approval' } }], ['H',{ completionUnread: true }]])
  const view = { groupBy: 'workspace-tree', orderBy: 'manual', archivedFilter: 'default', groupExpansion: {}, sessionOrderByAccount: {} }
  const noop = () => {}
  const entry = { component: native, store: {}, children: { 'sidebar.workspaces.directoryFlow': {} } }
  const notifications = [], reorder = [], opened = [], menus = [], created = []
  let searchRequest = 0
  if(params.has('stream')) workspaces.archivedSessionIds = ['I']
  const trigger = createContextMenuBindings(target => menus.push(target.value.workspaceId), () => true)
  let menu, dispose, stopWatching
  const observed = []
  const services = {
    slots: { entries: () => [entry], subscribe: () => noop },
    contextMenus: {
      register(item) { menu = item; return () => { stopWatching?.(); menu = null } },
      notify(...args) { notifications.push(args) },
    },
  }
  const storageKey = 'dsh-workspace-collapse.display.v1'
  if (localStorage.getItem(storageKey) === null) localStorage.setItem(storageKey, JSON.stringify({ version: 1, top: summary ? [] : ['studio'], hidden: ['old'] }))
  plugin.apply({ get: name => services[name], effect: fn => { dispose = fn() } })
  if (native === entry.component) throw Error('Adapter did not mount')
  const values = {
    'section.workspaces': en ? 'Workspaces' : '工作区', 'section.sessions': en ? 'Sessions' : '会话',
    search: en ? 'Search' : '搜索', 'search.placeholder': en ? 'Search sessions' : '搜索会话',
    'session.blank': 'New session', 'session.unnamed': 'Untitled',
    'workspace.defaultName': 'Workspace', 'group.ungrouped': 'Other',
  }
  const props = {
    wide: true, usePanelInfo: fn => fn({ activePanelId: null }), useSectionScroller: () => ({ bindScrollerRef: noop }),
    useSessions: fn => fn(list), useWorkspaces: fn => fn(workspaces), useSessionStatus: fn => fn(statuses),
    useSessionAccess: () => true, useWorkspaceAccess: () => true, useStore: fn => fn(view),
    actions: { setGroupExpanded: () => { throw Error('Native expansion was changed') },
      retainAccountKeys: keys => { if (!keys.includes('old')) throw Error('Lost hidden membership') },
      setSessionOrder: noop, syncSessionOrders: noop, setOrderBy: noop, setGroupBy: noop,
      setArchivedFilter(filter) { view.archivedFilter = filter; render() } },
    useWorkspaceActionRequest: fn => fn(null), useContextMenu: () => trigger,
    useContextMenuOpener: fn => fn(null), useDirectoryFlow: fn => fn(false), useHostInfo: fn => fn({ home: '/demo' }),
    useHeaderActionCount: fn => fn(0), useShortcuts: fn => fn([]),
    useWorkspaceShortcuts: fn => fn({ searchRequest, addRequested: false, directoryBusy: false }),
    requestSearch: () => { searchRequest++; render() }, requestAddWorkspace: noop, closeAddWorkspace: noop, setDirectoryBusy: noop,
    settleWorkspaceAction: noop, expandSidebar: noop, startSession: () => { created.push(true) }, requestSessionRename: noop,
    open: id => {
      opened.push(id)
      for (const session of Object.values(byId)) session.retainedBy.mainView = Number(id === session.id)
      render()
    }, insertWorkspaceBefore: async (...args) => { reorder.push(args) },
    useSearchRetryMs: f=>f(200), useSearchRetryMaxMs: f=>f(800), collapsed:false,
    async *searchSessions(request, signal) {
      if(signal.aborted)return
      window.lastWorkspaceSearch = request
      if(params.has('stream')) {
        const item = sessionId => ({ sessionId, field:'response', snippet:'正文'+request.query+sessionId, highlights:[{start:2,end:2+request.query.length}] })
        if(request.query==='cancelme') {
          await new Promise(resolve=>signal.addEventListener('abort',()=>{window.cancelled=true;resolve()},{once:true}))
          yield {type:'matches',items:[item('C')]}
          return
        }
        const ids = request.archived==='only'?['I']:request.expanded?['D']:request.archived==='include'?['A','I']:['A','B']
        for(const id of ids) yield {type:'matches',items:[item(id)]}
        yield {type:'done',complete:true,available:true,hasMore:!request.expanded && request.archived==='exclude'}
        return
      }
      yield { type: 'matches', items: [] }
      yield { type: 'done', complete: true, available: true, hasMore: false }
    }, searchResultLimit: 20, notifyArchivedNotOpenable: noop,
    renderSlot: () => null, renderFactorySlot: (name, values) => name === 'contextMenu.button'
      ? React.createElement('button', { type:'button',style:{width:24,height:24},'aria-label':values.label,
          onClick(event) { event.stopPropagation(); menus.push(values.target.value.workspaceId) } }, '···') : null,
    t: (key, params) => values[key] ?? (params?.n ? String(params.n) + (en ? 'm' : ' 分钟') : key),
  }
  if (params.has('directory')) {
    window.requests = []
    props.useHeaderActionCount = fn => fn(1)
    props.renderSlot = (name, options) => {
      if (name === 'sidebar.workspaces.header.action') window.adopt = options.addWorkspace
      return null
    }
    props.createWorkspace = async request => {
      window.requests.push(request)
      if (!request.acceptInstallationDirectory) throw Object.assign(new Error('Test directory'), {
        name:'WorkspaceCreateError', rpcError:{code:'workspace/installation-directory'},
      })
      return {workspaceId:'simulated'}
    }
  }
  const root = ReactDOM.createRoot(document.getElementById('host'))
  const render = () => root.render(React.createElement(entry.component, props))
  window.demo = {
    React: React.version, render, view, props, notifications, storageKey, reorder, opened, menus, workspaces, list, disposePlugin: dispose,
    observed, created,
    status(id, state) {
      statuses = new Map(statuses)
      if (state === null) statuses.delete(id)
      else statuses.set(id, state)
      render()
    },
    watch(workspaceId) {
      const refresh = () => observed.push(menu.resolve({ workspaceId })[0]?.children.find(c => c.id === 'pin')?.label)
      stopWatching?.()
      stopWatching = menu.observe()[0].subscribe(refresh)
      refresh()
    },
    capture(workspaceId, id) { this.savedCommand = menu.resolve({ workspaceId })[0].children.find(item => item.id === id).run },
    action: (workspaceId, id) => menu.resolve({ workspaceId })[0].children.find(item => item.id === id).run(),
    dispose() { root.unmount(); dispose(); return entry.component === native && !menu && !document.querySelector('[data-wd-style]') },
  }
  render()
}
