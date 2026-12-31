import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

export const version = '0.4.1-alpha.1'
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const fingerprint = 'bd7a789b2ed1719fc3827bc9a31bc146875b179e952f04d7acfda15fa5636369'
export const npmFingerprint = '549a33af53e55dd4fc1df514fe103a993e6f106914193b03d8aceae3acbba799'
export const cssPrefixes = { '_G5b-a':'ZOVoma', BG3sLa:'A9_Roa', bhn1Oq:'GAkraW', YDXeBa:'wnFoaW' }

// The two reviewed builds differ only in CSS module prefixes.
// Verify the input before mapping, then verify every byte against Windows Desktop.
export function desktopSource(bytes) {
  const hash = sha256(bytes)
  if (hash === fingerprint) return bytes.toString('utf8')
  assert.equal(hash, npmFingerprint, 'Unreviewed DSH workspace bundle')
  let source = bytes.toString('utf8')
  for (const [from, to] of Object.entries(cssPrefixes)) source = source.replaceAll(from + '_', to + '_')
  assert.equal(sha256(source), fingerprint, 'Desktop CSS normalization drift')
  return source
}
const browserHash = '0566cc8bec4f4722a04b1a2f0825e329b9be3fa8d1ab0fc8699441e4da6dd87c'

// Follow references between top-level declarations in this one verified factory.
// Conservatively retain shadowed names. The two initializers belong to native fuzzy search.
function browserModule(source, require) {
  const { parse } = require('acorn')
  const { simple } = require('acorn-walk')
  const entry = parse(source, { ecmaVersion: 'latest' }).body[0].expression.arguments[0]
  const statements = entry.properties.find(p => p.key.name === 'factory').value.body.body
  const code = node => source.slice(node.start, node.end)
  const declarations = new Map()
  const keep = new Set()
  for (const node of statements) {
    if (node.type === 'FunctionDeclaration') declarations.set(node.id.name, node)
    else if (node.type === 'VariableDeclaration') {
      for (const declaration of node.declarations) {
        assert.equal(declaration.id.type, 'Identifier')
        declarations.set(declaration.id.name, node)
      }
    } else if (code(node) === 'noResults.total=0;' || code(node).startsWith('for(let i=0;i<35;i++)remappings[')) keep.add(node)
  }
  assert.equal(keep.size, 2)
  const root = declarations.get('WorkspaceBrowser')
  keep.add(root)
  for (const node of keep) {
    simple(node, { Identifier({ name }) {
      if (declarations.has(name)) keep.add(declarations.get(name))
    } })
  }
  const body = statements.filter(node => keep.has(node)).map(code).join('\n')
  assert.doesNotMatch(body, /_deepseek_ai_cordis|_deepseek_ai_dsh_client_store|exports\.apply/)
  // Unit tests exercise the same verified functions that the browser uses.
  const names = ['folderPath', 'owningParentFolder', 'visiblePendingKind']
  const tree = names.map(name => code(declarations.get(name))).join('\n')
  const helpers = '{' + names.join(',') + '}'
  return { browser: code(root), body, tree, helpers, picker: code(declarations.get('WorkspacePickFlow')) }
}

// Reject ambiguous anchors. Never run the host plugin's apply or stylesheet registry.
export function adapt(bytes, require) {
  let { browser, body, tree, helpers, picker } = browserModule(desktopSource(bytes), require)
  assert.equal(sha256(browser), browserHash, 'Unreviewed WorkspaceBrowser')
  function replace(anchor, value) {
    const at = body.indexOf(anchor)
    assert(at >= 0 && at === body.lastIndexOf(anchor), 'Missing or ambiguous anchor ' + anchor.slice(0, 68))
    body = body.slice(0, at) + value + body.slice(at + anchor.length)
  }
  function between(left, right, value) {
    const from = body.indexOf(left)
    const to = body.indexOf(right, from + left.length)
    assert(from >= 0 && to > from && to - from < 1200, left)
    replace(body.slice(from, to), value)
  }

  // Keep the original membership, manual order effects, search, menus, guards and dialogs.
  const render = 'return(0,react_jsx_runtime.jsxs)(`div`,{className:clsx(WorkspaceBrowser_module_css_default.root,'
  replace(render, 'const wd=bridge.useSidebar({workspaceTree,workspaces,list,groupBy,groupExpansion,currentRowId,revealSessionId,setRevealSessionId,' +
    'visibleIds:react.useMemo(()=>visibleSessionIds(list,archivedSessionIds,archivedFilter),[list,archivedSessionIds,archivedFilter]),archivedOnly:archivedFilter===`only`,' +
    'statuses:useSessionStatus(s=>s),panelActive:usePanelInfo(s=>s.activePanelId!==null),locale:t(`section.workspaces`)});' +
    'return bridge.wrap(wd,(0,react_jsx_runtime.jsxs)(`div`,{"data-wd-root":wide?"":undefined,className:clsx(WorkspaceBrowser_module_css_default.root,')
  replace('workspaceActionRequest.workspaceId}`)]})}', 'workspaceActionRequest.workspaceId}`)]}))}')
  const viewport = '(0,react_jsx_runtime.jsxs)(`div`,{ref:wide?bindScrollerRef:'
  replace(viewport, 'wide&&!searchExpanded&&react.createElement(bridge.Toolbar),'+viewport)
  replace('groupBy===`flat`?(0,react_jsx_runtime.jsx)(FlatList,', 'wd.flat?(0,react_jsx_runtime.jsx)(FlatList,')
  replace('nestWorkspaces:groupBy===`workspace-tree`', 'nestWorkspaces:wd.nested')
  replace('groupExpansion,setGroupExpanded:actions.setGroupExpanded', 'groupExpansion:wd.expanded,setGroupExpanded:wd.fold')

  // Following a session is derived state. The two native effects write back to
  // the view store, including while a search result is still being reconciled.
  between('(0,react.useEffect)(()=>{if(current===void 0||currentGroup===void 0||Object.hasOwn(groupExpansion,',
    'const parents=(0,react.useMemo)(()=>{if(!nestWorkspaces)', '')
  between('(0,react.useEffect)(()=>{for(let key=revealGroup;', 'const baselines=new Map(groups.map(', '')

  // Select after deriveGroups so hidden sessions cannot leak into the ungrouped bucket.
  between('const parents=(0,react.useMemo)(()=>{if(!nestWorkspaces)', 'const currentAncestors=',
    'const wd=bridge.useDesk();const parents=wd.parents;')
  replace('const groups=(0,react.useMemo)(()=>deriveGroups', 'const allGroups=(0,react.useMemo)(()=>deriveGroups')
  const groupEnd = '[list,workspaces,rowState,statuses,expandedGroups,ungroupedSessionIds]);'
  replace(groupEnd, groupEnd+'const groups=react.useMemo(()=>wd.model.groups(allGroups,wd.hidden),[allGroups,wd.model,wd.hidden]);')
  // Never commit a remembered hover on Escape or after dropping onto a region switch.
  between('end:()=>{if(workspaceDrag?.over', 'const hoverWorkspace=', 'end:()=>{setWorkspaceDrag(null);workspaceDropCommitted.current=false}};')
  replace('workspaceDrag!==null&&parents.get(workspaceDrag.workspaceId)===parents.get(group.key)',
    'workspaceDrag!==null&&wd.canSort(workspaceDrag.workspaceId,group.key)')
  replace('const owner=parents.get(activeDrag.workspaceId);const siblings=workspaces.filter(workspace=>parents.get(workspace.workspaceId)===owner)',
    'const siblings=workspaces.filter(w=>wd.canSort(activeDrag.workspaceId,w.workspaceId))')
  replace('function FlatList({list,sessionIds,', 'function FlatList({list,sessionIds:canonical,')
  const flat = 'const rows=(0,react.useMemo)(()=>deriveFlat('
  replace(flat, 'const wd=bridge.useDesk();const sessionIds=react.useMemo(()=>wd.filterFlat(canonical),[canonical,wd.model]);'+flat)
  replace('const nextOrder=sessionDragOrder(sessionIds,rows,activeDrag,over)', 'const nextOrder=wd.flatOrder(canonical,sessionIds,sessionDragOrder(sessionIds,rows,activeDrag,over))')
  for (const name of ['groups', 'rows']) {
    const empty = name+'.length===0&&(0,react_jsx_runtime.jsx)(EmptySessions,'
    replace(empty, name+'.length===0&&(0,react_jsx_runtime.jsx)(wd.allHidden?bridge.Empty:EmptySessions,')
  }

  // The context-menu trigger composes the caller's keyboard handler with Shift+F10.
  // Spreading custom props before getTriggerProps silently discards arrow keys.
  replace('displayTitle:label}},void 0,menuOpener),draggable:drag',
    'displayTitle:label}},bridge.useRow(group),menuOpener),draggable:drag')
  // Keep the native folder, chevron and toggle handler intact.
  // Native buttons appear on hover. Keep both the visual and keyboard order stable
  // by putting the always-visible pin/restore target after that action strip.
  const actions = 'className:Rows_module_css_default.rowActions,children:[workspaceMenuTarget'
  replace(actions, '"data-wd-actions":"",'+actions)
  const rowEnd = ']})]});if(row.createdAt===void 0)return ownRow;'
  replace(rowEnd, ']}),react.createElement(bridge.Mark,{group})]});if(row.createdAt===void 0)return ownRow;')
  // Preserve request cancellation, streamed results and archive filtering.
  const start = browser.indexOf('const archivedSearch=')
  const end = browser.indexOf('},[collapsed,normalizedQuery,archivedSearch', start)
  assert(start >= 0 && end > start, 'Native search effect not found')
  const search = browser.slice(start, end)
  assert(search.includes('for await(const frame of frames)') && body.includes(search), 'Native search effect changed')
  assert(body.includes(picker) && picker.includes('acceptInstallationDirectory'), 'Native directory confirmation changed')
  return { browser, body: body + '\nconst workspaceTree=' + helpers + ';return WorkspaceBrowser;',
    testTree: tree + '\n(' + helpers + ')' }
}
