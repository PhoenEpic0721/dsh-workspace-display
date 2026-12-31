import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { cssPrefixes, desktopSource, fingerprint, npmFingerprint, sha256, version } from '../scripts/workspace.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const arg = (flag, fallback) => process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : fallback
const peers = path.resolve(arg('--host',root), 'node_modules/@deepseek-ai')
const {Context} = await import(pathToFileURL(path.join(peers, 'cordis/lib/index.js')))
const plugin = await import(pathToFileURL(path.resolve(arg('--package',root), 'lib/index.js')))
const ctx = new Context()
const scope = await ctx.use(plugin, {accordion:true, ignored:'discard'})
assert(scope.isReady)
await new Promise(resolve => setImmediate(resolve))
const rows = []
ctx.emit('webserver/index-inject',rows)
assert.deepEqual(rows,[{kind:'global',name:'__DSH_WSC_CONFIG__',value:{accordion:true}}])
await scope.dispose()
assert(scope.isDisposed)
const after = []
ctx.emit('webserver/index-inject',after)
assert.equal(after.length,0)

const desktop = desktopSource(fs.readFileSync(path.join(peers,'dsh-client-ui-workspace/lib/client.js')))
assert.equal(sha256(desktop),fingerprint)
let npm = desktop
for (const [from, to] of Object.entries(cssPrefixes)) npm = npm.replaceAll(to + '_', from + '_')
assert.equal(sha256(npm),npmFingerprint)
for (const source of [npm, desktop]) {
  assert.equal(desktopSource(Buffer.from(source)), desktop)
  assert.throws(() => desktopSource(Buffer.from(source + ' ')), /Unreviewed/)
}
console.log('Verified Cordis activation and disposal,', version, 'npm and Windows Desktop builds and rejection of modified inputs')
