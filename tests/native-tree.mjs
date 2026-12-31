import fs from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { adapt } from '../scripts/workspace.mjs'
import { indexWorkspaces as index } from '../src/model.js'

// Exercise the pinned bundle, including the desktop CSS mapping. No second
// implementation of the host's path rules or interaction vocabulary in fixtures.
const file = new URL('../node_modules/@deepseek-ai/dsh-client-ui-workspace/lib/client.js', import.meta.url)
const { testTree } = adapt(fs.readFileSync(file), createRequire(import.meta.url))
export const native = runInNewContext(testTree)
export const indexWorkspaces = rows => index(rows, native)
