// Headless, isolated Chromium via DevTools pipe. No existing browser data or external pages.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { stripTypeScriptTypes } from 'node:module'
import { desktopSource } from '../scripts/workspace.mjs'
import { verifyZoom } from './zoom.mjs'
import { captureGroupStatus } from './group-status.mjs'
import { setTimeout as delay } from 'node:timers/promises'

const root = fileURLToPath(new URL('../', import.meta.url))
const arg = (flag, fallback) => process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : fallback
const host = path.resolve(arg('--host', root))
const output = path.resolve(arg('--out', path.join(root, '.playwright')))
const chrome = arg('--chrome', process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium')
fs.mkdirSync(output, { recursive: true })
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const assets = ['react/lib/client.rolldown-runtime','react/lib/client.react','react/lib/client.react-jsx-runtime',
  'react/lib/client.react-dom','react/lib/client.react-dom-client','react/lib/client','primitives/lib/client','workspace/lib/client']
  .map(name => fs.readFileSync(path.join(host,'node_modules/@deepseek-ai/dsh-client-ui-' + name + '.js'), 'utf8'))
// Expose the untouched host component in the fixture instead of starting host services.
assets[7] = desktopSource(Buffer.from(assets[7])).replace('exports.apply=apply;exports.inject=inject;return module.exports', 'return WorkspaceBrowser')
const client = path.resolve(arg('--client', path.join(root,'lib/client.js')))
const menuSource = fs.readFileSync(path.join(host, 'node_modules/@deepseek-ai/dsh-client-ui-context-menu/src/client/trigger.ts'), 'utf8')
const trigger = stripTypeScriptTypes(menuSource).replace('export function createContextMenuBindings', 'function createContextMenuBindings')
const script = [trigger, read('tests/fixture.js'), ...assets, fs.readFileSync(client,'utf8'), 'runFixture()'].join('\n;\n')
const server = http.createServer((req, res) => {
  if (req.url === '/app.js') {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
    res.end(script)
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:")
    res.end('<!DOCTYPE html><meta charset=utf-8><link rel=icon href="data:,"><style>' + read('tests/fixture.css') +
      '</style><div id="host"></div><script src="/app.js"></script>')
  }
})
server.listen(0,'127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const profile = fs.mkdtempSync(path.join(output, '.browser-'))
const chromeArgs = ['--headless=new','--window-size=1000,1100','--disable-gpu','--disable-background-networking','--no-first-run',
  '--no-default-browser-check','--disable-extensions','--disable-sync','--remote-debugging-pipe','--user-data-dir='+profile]
if (process.platform === 'linux' && process.env.CI === 'true') chromeArgs.push('--no-sandbox','--disable-dev-shm-usage')
chromeArgs.push('about:blank')
const browser = spawn(chrome, chromeArgs,
  { windowsHide: true, stdio: ['ignore','ignore','ignore','pipe','pipe'] })
const waiting = new Map(), errors = []
let sequence = 0, buffer = ''
function call(method, params = {}, sessionId, timeout = 12000) {
  const id = ++sequence
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiting.delete(id); reject(Error('Timed out after ' + timeout + ' ms: ' + method)) }, timeout)
    waiting.set(id, result => {
      clearTimeout(timer)
      if (result.error) reject(Error(result.error.message))
      else resolve(result.result)
    })
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
}
browser.stdio[4].setEncoding('utf8')
browser.stdio[4].on('data', chunk => {
  const parts = (buffer + chunk).split('\0')
  buffer = parts.pop()
  for (const part of parts) {
    const msg = JSON.parse(part)
    if (msg.id) { waiting.get(msg.id)?.(msg); waiting.delete(msg.id) }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description)
    if (msg.method === 'Runtime.consoleAPICalled' && ['error','warning'].includes(msg.params.type)) {
      errors.push(msg.params.args.map(a => a.description ?? a.value).join(' ').slice(0,400))
    }
  }
})

// Process creation can precede the first browser window by several seconds on CI.
// Reuse the blank tab in this test's fresh profile. Keep ordinary command and UI
// deadlines independent from the cold launch and creation of subsequent tabs.
const launchTimeout = 45000
async function startupPage() {
  const started = Date.now()
  const { product } = await call('Browser.getVersion', {}, undefined, launchTimeout)
  const { targetInfos } = await call('Target.getTargets')
  const blank = targetInfos.find(info => info.type === 'page' && info.url === 'about:blank')
  console.log(product, 'ready in', Date.now() - started, 'ms, initial blank tab:', Boolean(blank))
  return blank?.targetId
}

async function page(query, initialTarget) {
  const targetId = initialTarget ?? (await call('Target.createTarget', { url: 'about:blank' }, undefined, launchTimeout)).targetId
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => call(method, params, sessionId)
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Page.navigate', { url: url + '/' + query })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception.description)
    return result.result.value
  }
  async function until(expression) {
    for (let i=0; i<100; i++) {
      if (errors.length) throw Error(errors.slice(0,3).join('\n'))
      if (await evaluate(expression)) return
      await delay(50)
    }
    throw Error('Timeout ' + expression + ' ' + await evaluate('document.body.innerText.slice(0,350)'))
  }
  await until('!!document.querySelector("[data-wd=main]")')
  return { send, evaluate, until, close: () => call('Target.closeTarget', { targetId }) }
}
const report = []
const pointerChecks = []
let passed = false
async function preview({ send, evaluate }) {
  const encode = file => fs.readFileSync(file).toString('base64')
  const examples = [
    ['light-320', '在用工作区'], ['dark-360','深色模式'], ['hidden','隐藏分支'],
  ].map(([file, label]) => ({ label, src: 'data:image/png;base64,' + encode(path.join(output, file+'.png')) }))
  const logo = 'data:image/svg+xml;base64,' + encode(path.join(root, 'icon.svg'))
  await send('Emulation.setDeviceMetricsOverride', {width:1104, height:666, deviceScaleFactor:1, mobile:false})
  await evaluate(`(async () => {
    document.documentElement.className = ''
    document.body.replaceChildren()
    const style = document.createElement('style')
    style.textContent = 'body{background:#e9edf4;padding:24px 32px;font:14px "Segoe UI","Microsoft YaHei UI",sans-serif;color:#273347}header{display:flex;align-items:center;gap:12px;font-size:23px;font-weight:600}header span{margin-left:auto;font-size:14px;color:#56647c;font-weight:500}main{display:flex;justify-content:space-between;margin-top:24px}figure{margin:0}figure img{display:block;border-radius:14px;box-shadow:0 0 0 1px #13284c0e,0 8px 16px -8px #25467824}figcaption{margin-top:13px;color:#58677e}'
    document.head.append(style)
    const header = document.createElement('header')
    header.innerHTML = '<img width="34" height="34" src="${logo}">Workspace Display<span>DSH 0.4.1 Alpha 1</span>'
    const main = document.createElement('main')
    document.body.append(header, main)
    for (const item of ${JSON.stringify(examples)}) {
      const figure = document.createElement('figure')
      const image = new Image()
      image.src = item.src
      await image.decode()
      const caption = document.createElement('figcaption')
      caption.textContent = item.label
      figure.append(image, caption)
      main.append(figure)
    }
  })()`)
  const png = await send('Page.captureScreenshot')
  fs.writeFileSync(path.join(output,'preview.png'),Buffer.from(png.data,'base64'))
}
try {
  await once(browser,'spawn')
  const comparison = await page('?summary', await startupPage())
  await captureGroupStatus(comparison, output)
  // Exercise Alpha 1's real picker and prompt against a memory-only host.
  const pick = await page('?directory')
  const folder = '/fixture/install/example'
  for (const accept of [false,true]) {
    await pick.evaluate('window.answer = adopt(' + JSON.stringify(folder) + '); void 0')
    await pick.until('document.body.innerText.includes("installationDirectory.body")')
    assert.deepEqual(await pick.evaluate('requests.at(-1)'), {path:folder})
    const action = accept ? 'installationDirectory.proceed' : 'cancel'
    await pick.evaluate('[...document.querySelectorAll("button")].find(b => b.textContent === "'+action+'").click()')
    assert.equal(await pick.evaluate('answer'),accept)
    assert.deepEqual(await pick.evaluate('demo.created'),accept ? [true] : [])
  }
  assert.deepEqual(await pick.evaluate('requests'),[{path:folder},{path:folder},{path:folder,acceptInstallationDirectory:true}])
  await pick.close()
  console.log('Native installation directory prompt passed for cancel and proceed')
  const search = await page('?stream')
  const typeQuery = async text => {
    await search.evaluate(`document.querySelector('input[placeholder="搜索会话"]').select()`)
    await search.send('Input.insertText',{text})
  }
  await search.evaluate(`document.querySelector('button[aria-label="search.sessions.aria"]').click()`)
  await search.until('document.activeElement.tagName==="INPUT"')
  await typeQuery('cancelme')
  await search.until('window.lastWorkspaceSearch?.query==="cancelme"')
  await typeQuery('needle')
  await search.until('window.cancelled && document.body.innerText.includes("正文needleB")')
  assert.equal(await search.evaluate('lastWorkspaceSearch.archived'), 'exclude')
  await search.evaluate(`document.querySelector('button[aria-label="search.more"]').click()`)
  await search.until('document.body.innerText.includes("正文needleD")')
  assert.deepEqual(await search.evaluate('lastWorkspaceSearch.seen'),['A','B'])
  for (const [mode,expected] of [['show','include'],['only','only']]) {
    await search.evaluate('demo.view.archivedFilter="'+mode+'";demo.render()')
    await search.until('lastWorkspaceSearch.archived==="'+expected+'" && document.body.innerText.includes("正文needleI")')
    assert.equal(await search.evaluate('document.body.innerText.includes("正文needleA")'), mode==='show')
    assert.equal(await search.evaluate('document.body.innerText.includes("正文cancelme")'),false)
  }
  // The native request counter stays nonzero after a search. Remounting the
  // browser on a width change would replay the request and reopen the rail.
  const resizeSidebar = async wide => {
    await search.evaluate('demo.props.wide='+wide+';demo.props.collapsed='+!wide+';demo.render()')
    await search.until('!!document.querySelector("[data-wd-root]")==='+wide)
    await search.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
    assert.equal(await search.evaluate('window.expandCalls'),0,'width switch replayed an old search')
  }
  await search.evaluate('window.expandCalls=0;demo.props.expandSidebar=()=>{window.expandCalls++}')
  await resizeSidebar(false)
  assert.equal(await search.evaluate('!!document.querySelector(".wd-bar, [data-wd-row]")'),false)
  await resizeSidebar(true)
  assert.equal(await search.evaluate('document.querySelector("input").value'),'needle')
  await search.evaluate(`document.querySelector('button[aria-label="search.clear"]').click()`)
  await search.until('!!document.querySelector(".wd-bar")')
  await resizeSidebar(false)
  await resizeSidebar(true)
  assert.equal(await search.evaluate('!!document.querySelector(".wd-bar")'),true)
  await resizeSidebar(false)
  await search.evaluate(`document.querySelector('button[aria-label="search.sessions.aria"]').click()`)
  await search.until('window.expandCalls===1')
  await search.evaluate('demo.props.wide=true;demo.props.collapsed=false;demo.render()')
  await search.until('document.activeElement.tagName==="INPUT"')
  assert.equal(await search.evaluate('window.expandCalls'),1)
  await search.close()
  console.log('Width changes keep the query, leave closed search closed and accept a new rail search')
  console.log('Native workspace search passed: streamed text, cancellation, continuation and all three archive filters')
  const a = await page('')
  await comparison.close()
  if (process.argv.includes('--zoom')) await verifyZoom(a, output)
  const b = await page('?en')
  const { evaluate: run, until, send } = a
  for (const [ui, theme, width] of [[a,'light',200],[a,'light',260],[a,'dark',360],[a,'light',320],[b,'dark',240],[b,'light',360]]) {
    await ui.send('Emulation.setDeviceMetricsOverride', { width, height: 516, deviceScaleFactor: 1, mobile: false })
    await ui.evaluate('document.documentElement.className=' + JSON.stringify(theme))
    await delay(300)
    const result = await ui.evaluate(`({
      version:demo.React, overflow:document.documentElement.scrollWidth>innerWidth,
      text:document.body.innerText, main:document.querySelector('[data-wd=main]').textContent,
      rows:[...document.querySelectorAll('[data-wd-row]')].map(el=>el.dataset.wdRow),
      statuses:[...document.querySelectorAll('[data-status]')].map(el=>el.dataset.status),
      tabs:[...document.querySelectorAll('.wd-segment span')].map(el=>el.scrollWidth-el.clientWidth)
    })`)
    report.push({ theme,width,...result })
    assert.equal(result.overflow,false)
    assert(result.tabs.every(size => size <= 1))
    assert(!result.rows.includes('old') && result.rows.includes('ui'))
    assert.deepEqual(result.statuses,['running','waiting','unread'])
    const png = await ui.send('Page.captureScreenshot')
    fs.writeFileSync(path.join(output,theme+'-'+width+'.png'), Buffer.from(png.data,'base64'))
  }
  const click = selector => run('document.querySelector(' + JSON.stringify(selector) + ').click()')
  await send('Page.bringToFront')
  const row = id => '[data-row-key][data-wd-row=' + id + ']'
  const exists = selector => '!!document.querySelector(' + JSON.stringify(selector) + ')'
  // Measure while outside the row. Hovering first or using element.click() hides moving targets.
  async function clickOriginalCenter(id, action) {
    const el = 'document.querySelector(' + JSON.stringify(row(id)+' [data-wd='+action+']') + ')'
    const mouse = (type, point) => send('Input.dispatchMouseEvent', {type, ...point,
      ...(type === 'mouseMoved' ? {} : {button:'left', clickCount:1})})
    await run('document.activeElement.blur()')
    await mouse('mouseMoved', {x:1,y:1})
    const center = () => run('(() => { const r='+el+'.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()')
    const before = await center()
    assert(before.x > 0 && before.y > 0)
    await mouse('mouseMoved', before)
    const after = await center()
    const hit = await run(el+'.contains(document.elementFromPoint('+before.x+','+before.y+'))')
    const width = await run('innerWidth')
    pointerChecks.push({id, action, width, before, after, hit})
    assert.deepEqual(after, before, action+' target moved on hover')
    assert(hit, action+' target is covered')
    await mouse('mousePressed',before)
    await mouse('mouseReleased',before)
    assert.deepEqual(await run('demo.created'),[])
    await mouse('mouseMoved', {x:1,y:1})
  }
  for (const width of [200, 320]) {
    await send('Emulation.setDeviceMetricsOverride', {width, height:516, deviceScaleFactor:1, mobile:false})
    await clickOriginalCenter('studio','pin')
    await until('!'+exists(row('studio')+'[data-pinned]'))
    await click('[data-wd=undo]')
    await until(exists(row('studio')+'[data-pinned]'))
  }
  await run('demo.status("H", {completionUnread:true,completionFailed:true})')
  await until(exists(row('docs')+' [data-status=failure][aria-label="失败未读"]'))
  assert.equal(await run(exists(row('docs')+' [data-status=unread]')),false)
  await run('demo.status("H", {completionUnread:false,completionFailed:true})')
  await until('!'+exists(row('docs')+' [data-status]'))
  await run('demo.status("E", {running:false})')
  await until('!'+exists(row('desk')+' [data-status]'))
  await run('demo.status("E", null);demo.status("H", {completionUnread:true})')
  await until(exists(row('desk')+' [data-status=running]'))
  await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  assert.equal(await run('getComputedStyle(document.querySelector(".wd-status svg")).animationName'),'none')
  await send('Emulation.setEmulatedMedia', {features:[]})
  await run('document.querySelector("[data-wd-row=desk]").focus()')
  assert(await run('document.querySelector("[data-wd-row=desk] [data-wd=pin]").offsetWidth >= 24'))
  await click(row('desk') + ' [data-wd=pin]')
  await until(exists(row('desk')+'[data-pinned]'))
  await click('[data-wd=undo]')
  await until('!' + exists(row('desk')+'[data-pinned]'))
  await run('document.activeElement.blur()')
  await run('document.querySelector("[data-wd-row=studio]").focus()')
  const key = key => send('Input.dispatchKeyEvent',{type:'keyDown',key})
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'F10',modifiers:8})
  assert.deepEqual(await run('demo.menus'),['studio'])
  await key('ArrowLeft')
  await until('!' + exists(row('ui')))
  await key('ArrowRight')
  await until(exists(row('ui')))
  await key('ArrowRight')
  await until('document.activeElement.dataset.wdRow==="ui"')
  await key('ArrowLeft')
  await until('document.activeElement.dataset.wdRow==="studio"')
  await key('End')
  await until('document.activeElement.dataset.wdRow==="notes"')
  await key('Home')
  await until('document.activeElement.dataset.wdRow==="studio"')
  // A folded parent can contain a child whose expansion is still remembered.
  // Expand-all must not demand a second collapse first.
  await click(row('ui'))
  await until(exists(row('ui')+'[aria-expanded=true]'))
  await click(row('studio'))
  await until(exists('[data-wd=expand]')+' && !'+exists(row('ui')))
  await click(row('studio'))
  await until(exists(row('ui')+'[aria-expanded=true]'))
  await click(row('ui'))
  await until(exists(row('ui')+'[aria-expanded=false]'))
  await click('[data-wd=collapse]')
  await until('!document.querySelector("[data-row-key][data-wd-row][aria-expanded=true]")')
  const folded = await run('localStorage.getItem(demo.storageKey)')
  await click('[data-wd=locate]')
  await until(exists('[data-row-key="session:A"]'))
  assert.equal(await run('localStorage.getItem(demo.storageKey)'),folded)
  await click('[data-wd=undo]')
  await until(exists(row('ui')))
  await run('demo.watch("notes"); demo.capture("notes","visibility")')
  await run('demo.action("desk","visibility")')
  await b.until('!'+exists(row('desk')))
  await b.evaluate('demo.action("notes","pin")')
  await until('!!document.querySelector("[data-wd-row=notes][data-pinned]")')
  await until('demo.observed.at(-1)==="取消置顶"')
  const otherRevision = await run('localStorage.getItem(demo.storageKey)')
  await run('demo.savedCommand()')
  assert.equal(await run('localStorage.getItem(demo.storageKey)'),otherRevision)
  assert.equal(await run('demo.notifications.findLast(args=>args[2])[2].run().then(()=>false,()=>true)'),true)
  await click('[data-wd=hidden]')
  await until(exists(row('old')))
  await delay(250)
  await click(row('old'))
  await until(exists(row('year')))
  await delay(280)
  const hidden = await send('Page.captureScreenshot')
  fs.writeFileSync(path.join(output,'hidden.png'),Buffer.from(hidden.data,'base64'))
  await clickOriginalCenter('desk','restore')
  await b.until(exists(row('desk')))
  await until('document.activeElement.dataset.wdRow==="old"')
  await click('[data-wd=main]')
  await until(exists(row('desk')))
  await run('demo.capture("desk","visibility")')
  await run('demo.workspaces.archivedSessionIds=["D","K"];demo.view.archivedFilter="only";demo.render()')
  await until(exists(row('ui')+'[aria-level="1"]')+' && !'+exists(row('studio')))
  assert.equal(await run('document.querySelector("[data-wd=main]").textContent'),'在用1')
  assert.equal(await run('document.querySelector("[data-wd=hidden]").textContent'),'已隐藏1')
  const beforeFilter = await run('JSON.parse(localStorage.getItem(demo.storageKey))')
  await run('demo.savedCommand()')
  assert.deepEqual(await run('JSON.parse(localStorage.getItem(demo.storageKey))'),beforeFilter)
  await click('[data-wd=expand]')
  await until(exists('[data-row-key="session:D"]'))
  const afterFilter = await run('JSON.parse(localStorage.getItem(demo.storageKey))')
  assert.deepEqual(afterFilter.open, [...beforeFilter.open.filter(id=>id!=='ui'),'ui'])
  assert.deepEqual(afterFilter.closed,beforeFilter.closed.filter(id=>id!=='ui'))
  await click('[data-wd=undo]')
  await until(exists(row('ui')+'[aria-expanded=false]'))
  await click('[data-wd=hidden]')
  await until(exists(row('year')+'[aria-level="1"] [data-wd=restore]'))
  assert.equal(await run('document.querySelector("[data-wd-row=year] [data-wd=restore]").title'), '恢复上级分支 · 旧版探索')
  await send('Emulation.setDeviceMetricsOverride', {width:200, height:516, deviceScaleFactor:1, mobile:false})
  await clickOriginalCenter('year','restore')
  await until(exists(row('year'))+' && '+exists(row('ui')))
  await send('Emulation.setDeviceMetricsOverride', {width:320, height:516, deviceScaleFactor:1, mobile:false})
  await click('[data-wd=undo]')
  await until('!'+exists(row('year')))
  // The only archived result lives under a hidden parent. Keep both exits available.
  await run('demo.workspaces.archivedSessionIds=["K"];demo.render()')
  await until(exists('[data-row-key=empty] [data-wd=show-hidden]'))
  assert.equal(await run('document.body.innerText.includes("empty.noneArchived")'),false)
  await click('[data-wd=show-hidden]')
  await until(exists(row('year')))
  await click('[data-wd=main]')
  await until(exists('[data-wd=leave-archives]'))
  await click('[data-wd=leave-archives]')
  await until('demo.view.archivedFilter==="default" && '+exists(row('studio')))
  await run('demo.workspaces.archivedSessionIds=[];demo.view.archivedFilter="default";demo.props.useWorkspaceAccess=()=>false;demo.render()')
  await until(exists(row('desk')+'[draggable=false]'))
  assert.equal(await run('document.querySelector("[data-row-key][data-wd-row=desk]").querySelectorAll("button:not([data-wd])").length'),1)
  await run('demo.props.useWorkspaceAccess=()=>true;demo.render()')
  await until(exists(row('desk')+'[draggable=true]'))
  const drag = async (from, to, cancel = false) => {
    await run(`window.transfer=new DataTransfer();document.querySelector('[data-row-key][data-wd-row=${from}]').dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:transfer}))`)
    await until(exists('[data-drop=yes]'))
    if (cancel) await key('Escape')
    else await run(`for (const type of ['dragover','drop']) document.querySelector('[data-wd=${to}]').dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:transfer}))`)
    await run("window.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:transfer}))")
    await until('!' + exists('[data-drop=yes]'))
  }
  await drag('lab','hidden',true)
  await drag('lab','hidden')
  await until('!' + exists(row('lab')))
  await click('[data-wd=hidden]')
  await until(exists(row('lab')))
  await drag('lab','main')
  await b.until(exists(row('lab')))
  assert.deepEqual(await run('demo.reorder'),[])
  await click('[data-wd=main]')
  await until(exists(row('desk')))
  // A real native list drop may reorder siblings. A hover followed by Escape,
  // a drop across pin partitions, or a drop on a region must leave order intact.
  async function sortWorkspace(target, cancel = false) {
    await run(`window.transfer=new DataTransfer();document.querySelector('[data-row-key][data-wd-row=lab]').dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:transfer}))`)
    await until(exists('[data-drop=yes]'))
    const dispatch = type => run(`(() => {
      const el=document.querySelector('[data-row-key][data-wd-row=${target}]')
      const rect=el.getBoundingClientRect()
      el.dispatchEvent(new DragEvent('${type}',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:rect.left+4,clientY:rect.top+1}))
    })()`)
    await dispatch('dragover')
    if (cancel) await key('Escape')
    else await dispatch('drop')
    await dispatch('dragend')
    await until('!'+exists('[data-drop=yes]'))
  }
  await sortWorkspace('desk', true)
  await sortWorkspace('studio')
  assert.deepEqual(await run('demo.reorder'),[])
  await sortWorkspace('desk')
  assert.deepEqual(await run('demo.reorder'),[['lab','desk']])
  await click('[data-sidebar-workspace-header] button[aria-expanded]')
  await until('!' + exists('[data-wd=main]'))
  await send('Input.insertText', { text:'早期草稿' })
  await until(exists('[data-sidebar-list-area] [role=treeitem]:not([data-row-key])'))
  await click('[data-sidebar-list-area] [role=treeitem]:not([data-row-key])')
  await until(exists('[data-wd=hidden][aria-pressed=true]') + ' && ' + exists('[data-row-key="session:J"]'))
  assert.deepEqual(await run('demo.opened'),['J'])
  await click('[data-wd=main]')
  await until(exists(row('desk')))
  for (const id of ['studio','desk','lab','docs','notes']) await run('demo.action("' + id + '","visibility")')
  await until(exists('.wd-empty button'))
  await click('.wd-empty button')
  await until(exists(row('studio')))
  await run('demo.action("desk","visibility")')
  await click('[data-wd=main]')
  await run('demo.view.groupBy="flat";demo.render()')
  await until('!'+exists(row('desk'))+' && '+exists('[data-row-key="session:E"]'))
  assert.equal(await run(exists('[data-row-key="session:J"]')),false)
  await run('demo.props.wide=false;demo.render()')
  await until('!'+exists('[data-wd-root]'))
  await run('demo.props.wide=true;demo.render()')
  await until(exists('[data-wd-root]'))
  await run('localStorage.setItem(demo.storageKey,"broken")')
  await b.until('document.querySelector(".wd-note").textContent.includes("preserved")')
  await b.evaluate('demo.props.open("A")')
  await b.until(exists('[data-row-key="session:A"]'))
  await b.evaluate('document.querySelector("[data-wd-row=studio]").click()')
  await b.until(exists(row('studio')+'[aria-expanded=false]'))
  await b.evaluate('document.querySelector("[data-wd=locate]").click()')
  await b.until(exists('[data-row-key="session:A"]'))
  assert.equal(await b.evaluate('localStorage.getItem(demo.storageKey)'),'broken')
  await run('demo.disposePlugin();void 0')
  await until('!' + exists('[data-wd-root]') + ' && ' + exists('[data-sidebar-workspace-header]'))
  assert.deepEqual(await run('demo.created'),[])
  assert.equal(await run('demo.dispose()'),true)
  await preview(a)
  assert.deepEqual(errors,[])
  passed = true
  console.log('Browser checks passed', report.map(r=>[r.width,r.main,r.tabs]))
} finally {
  fs.writeFileSync(path.join(output,'browser.json'), JSON.stringify({ passed, report, pointerChecks, errors },null,2))
  server.close()
  if (browser.pid && browser.exitCode === null) {
    const exited = once(browser,'exit')
    await call('Browser.close').catch(()=>{})
    await exited
  }
  if (path.dirname(profile) === output && path.basename(profile).startsWith('.browser-')) {
    fs.rmSync(profile, { recursive:true, force:true, maxRetries:3 })
  }
}

