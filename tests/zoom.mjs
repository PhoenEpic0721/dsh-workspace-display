import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import fs from 'node:fs'
import path from 'node:path'

// Run before any device metrics overrides in a new profile. The window stays fixed.
export async function verifyZoom({ send, evaluate, until }, output) {
  await send('Page.bringToFront')
  await evaluate('document.querySelector("#host").style.maxWidth="min(320px, 45vw)"')
  const read = () => evaluate(`({ outer: [outerWidth, outerHeight], width: innerWidth, height: innerHeight,
    dpr: devicePixelRatio, pinch: visualViewport.scale, focus: document.hasFocus(),
    host: document.getElementById('host').clientWidth,
    active: document.querySelector('[data-wd=main][aria-pressed=true]')?.textContent,
    overflow: [...document.querySelectorAll('.wd-bar,.wd-switch,.wd-segment span,[data-wd-row][data-row-key]')]
      .some(el => el.scrollWidth > el.clientWidth + 1) })`)
  const shortcut = async reset => {
    const key = reset ? { key:'0', code:'Digit0', windowsVirtualKeyCode:48 } : { key:'=', code:'Equal', windowsVirtualKeyCode:187 }
    for (const type of ['rawKeyDown','keyUp']) await send('Input.dispatchKeyEvent',{
      type, ...key, nativeVirtualKeyCode:key.windowsVirtualKeyCode, modifiers:2,
    })
  }
  await until('document.hasFocus() && !!document.querySelector("[data-wd-row=docs]")')
  const start = await read()
  const doubled = value => Math.abs(value.dpr / start.dpr - 2) < .02 && Math.abs(start.width - 2 * value.width) <= 2
  assert(!doubled(start))
  const samples = [start]
  for (let i = 0; i < 7 && !doubled(samples.at(-1)); i++) {
    await shortcut(false)
    await delay(160)
    samples.push(await read())
  }
  const enlarged = samples.at(-1)
  await evaluate('document.querySelector("[data-row-key][data-wd-row=docs]").focus()')
  await until('document.activeElement.dataset.wdRow==="docs"')
  const png = await send('Page.captureScreenshot')
  fs.writeFileSync(path.join(output,'zoom.png'),Buffer.from(png.data,'base64'))
  await shortcut(true)
  await delay(250)
  const end = await read()
  fs.writeFileSync(path.join(output,'zoom.json'),JSON.stringify({samples,end},null,2))
  assert(doubled(enlarged), JSON.stringify(samples))
  assert.equal(end.width,start.width)
  assert.equal(end.dpr,start.dpr)
  for (const sample of [...samples, end]) {
    assert.deepEqual(sample.outer,start.outer)
    assert.equal(sample.pinch,1)
    assert.equal(sample.active,'在用6')
    assert(sample.focus && !sample.overflow,JSON.stringify(sample))
  }
  await evaluate('document.activeElement.blur();document.querySelector("#host").style.removeProperty("max-width")')
  console.log('Native Chrome zoom 100/200/100', [start,enlarged,end].map(m => [m.width,m.dpr,m.host]))
}
