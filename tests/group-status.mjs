import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// Capture the same four collapsed rows before and after unloading the plugin.
// The captions are assembled separately, after both screenshots have been taken.
export async function captureGroupStatus({ send, evaluate, until }, output) {
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 2, mobile: false,
  })
  await size(264, 500)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await evaluate(`
    demo.view.groupExpansion = { studio:false, old:false }
    demo.status('A', {pendingInteraction:{kind:'approval'}})
    demo.status('B', {running:true})
    demo.status('F', {completionUnread:true, completionFailed:true})
    demo.status('G', {running:true})
  `)
  await until('document.querySelectorAll(".wd-status").length === 4')
  const expected = ['等待处理', '失败未读', '运行中', '完成未读']
  async function capture({ native = false } = {}) {
    const bounds = await evaluate(`(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return [...document.querySelectorAll('[data-row-key^="workspace:"]')].slice(0,4).map(row => {
        const { y, bottom } = row.getBoundingClientRect()
        const folder = row.querySelector('svg[data-icon*="folder-close"] use')
        return { key:row.dataset.rowKey, open:row.getAttribute('aria-expanded'), y, bottom,
          title:row.querySelector('[class$="_title"]').textContent, folder:folder?.getBBox().width > 0,
          label:row.querySelector('.wd-status')?.getAttribute('aria-label') ?? null }
      })
    })()`)
    assert.deepEqual(bounds.map(r => r.key), ['studio','desk','lab','docs'].map(id => 'workspace:' + id))
    assert.deepEqual(bounds.map(r => r.title), ['设计工作台','桌面客户端','交互实验室','产品文档'])
    if (native) assert(bounds.every(r => r.folder), 'Missing DSH folder icon')
    assert(bounds.every(r => r.open === 'false'))
    const y = Math.floor(bounds[0].y) - 6
    const height = Math.ceil(bounds.at(-1).bottom) + 6 - y
    const { data } = await send('Page.captureScreenshot', { clip:{x:0, y, width:264, height, scale:1} })
    return { data, height, centers:bounds.map(r => (r.y+r.bottom)/2-y), labels:bounds.map(r => r.label) }
  }
  const enabled = await capture()
  assert.deepEqual(enabled.labels, expected)
  // The pending approval wins over B. Clearing it must reveal the running task.
  await evaluate('demo.status("A", null)')
  await until('!!document.querySelector("[data-wd-row=studio] [data-status=running]")')
  await evaluate('demo.status("A", {pendingInteraction:{kind:"approval"}})')
  await until('!!document.querySelector("[data-wd-row=studio] [data-status=waiting]")')
  await evaluate('document.querySelector("[data-wd-row=studio]").click()')
  await until(`!!document.querySelector('[data-row-key="session:A"]')`)
  assert.equal(await evaluate('!!document.querySelector("[data-wd-row=studio] .wd-status")'), false)
  await evaluate('demo.disposePlugin(); demo.render()')
  await until(`!document.querySelector('[data-wd-root]') && !!document.querySelector('[data-row-key="workspace:studio"]')`)
  const native = await capture({ native:true })
  assert(native.labels.every(label => label === null))
  await evaluate('demo.dispose(); localStorage.removeItem(demo.storageKey)')
  const height = Math.max(enabled.height, native.height)
  await size(810, height + 102)
  await evaluate(`(async () => {
    const style = document.createElement('style')
    style.textContent = \`
      body{background:#edf2fa;padding:22px 24px;display:grid;grid-template-columns:264px 264px auto;gap:22px;color:#203149}
      section{min-width:0}h2{font-size:16px;margin:0 0 12px 2px;font-weight:600}section:nth-child(2) h2{color:#2153c8}
      figure{margin:0;background:#f7f8fa;border-radius:12px;box-shadow:0 1px 2px #1023440b,0 0 0 1px #213a6512;overflow:hidden;display:grid;place-items:center;height:${height+20}px}
      img{display:block;width:264px}aside{position:relative}p{position:absolute;margin:0;display:flex;align-items:center;gap:10px;white-space:nowrap;transform:translateY(-50%);font-size:13px;color:#495d75}
      p:before{content:"";width:14px;height:1px;background:#9eb1ce}b{font-size:14px;color:#1d365a}
    \`
    document.head.append(style)
    document.body.replaceChildren()
    const panels = ${JSON.stringify([['原版 DSH',native.data],['开启工作区显示',enabled.data]])}
    for (const [title, data] of panels) {
      const section = document.createElement('section')
      section.innerHTML = '<h2>'+title+'</h2><figure><img src="data:image/png;base64,'+data+'"></figure>'
      document.body.append(section)
      await section.querySelector('img').decode()
    }
    const labels = ${JSON.stringify(expected)}
    const centers = ${JSON.stringify(enabled.centers)}
    const aside = document.createElement('aside')
    const hints = ['等你来确认','有任务出错','任务还在跑','有新结果']
    aside.innerHTML = '<h2>组头提示</h2>'
    const offset = document.querySelector('section:nth-of-type(2) img').getBoundingClientRect().y - 22
    labels.forEach((label, i) => {
      const row = document.createElement('p')
      row.style.top = (offset+centers[i])+'px'
      row.innerHTML = '<b>'+label+'</b>'+hints[i]
      aside.append(row)
    })
    document.body.append(aside)
    await document.fonts.ready
  })()`)
  const png = await send('Page.captureScreenshot')
  fs.writeFileSync(path.join(output, 'group-status.png'), Buffer.from(png.data,'base64'))
}
