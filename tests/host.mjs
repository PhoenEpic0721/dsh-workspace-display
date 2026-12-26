import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { cssPrefixes, desktopSource, sha256 } from '../scripts/alpha2.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const arg = (flag, fallback) => process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : fallback
const peers = path.resolve(arg('--host',root), 'node_modules/@deepseek-ai')
const {Context} = await import(pathToFileURL(path.join(peers, 'cordis/lib/index.js')))
const plugin = await import(pathToFileURL(path.resolve(arg('--package',root), 'lib/index.js')))
const ctx = new Context()
const scope = ctx.plugin(plugin, {accordion:true, ignored:'discard'})
await scope.committed
await new Promise(resolve => setImmediate(resolve))
const rows = []
ctx.emit('webserver/index-inject',rows)
assert.deepEqual(rows,[{kind:'global',name:'__DSH_WSC_CONFIG__',value:{accordion:true}}])
await scope.dispose()
const after = []
ctx.emit('webserver/index-inject',after)
assert.equal(after.length,0)

const desktop = desktopSource(fs.readFileSync(path.join(peers,'dsh-client-ui-workspace/lib/client.js')))
assert.equal(sha256(desktop),'21d10aa36bad8f25e60731dd4760743172db8bef2cdfb1ce3f1d03f5cecdedb4')
let npm = desktop
for (const [from, to] of Object.entries(cssPrefixes)) npm = npm.replaceAll(to + '_', from + '_')
assert.equal(sha256(npm),'028d123a4f9c10fbef17ab46aee8f7050838396ac1ea0a96727a11589c171353')
for (const source of [npm, desktop]) {
  assert.equal(desktopSource(Buffer.from(source)), desktop)
  assert.throws(() => desktopSource(Buffer.from(source + ' ')), /Unreviewed/)
}
console.log('Verified Cordis activation and disposal, Alpha 2 npm and Windows Desktop builds and rejection of modified inputs')
