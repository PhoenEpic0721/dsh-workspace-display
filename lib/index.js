import { CONFIG_KEY, optionsFrom } from './options.js'

export const name = '@local/dsh-workspace-collapse'
export const inject = []

function warn(field) {
  try { console.warn('[dsh-workspace-collapse]', field) } catch { /* optional diagnostics */ }
}

// Cordis collects browser globals synchronously, before business services exist.
export function apply(ctx, config) {
  let options, unsubscribe
  let active = true
  function dispose() {
    if (!active) return
    active = false
    try { unsubscribe?.() } catch { warn('unsubscribe') }
  }
  function publish(rows) {
    if (!active || !Array.isArray(rows)) return
    try {
      if (rows.some(row => row?.kind === 'global' && row.name === CONFIG_KEY)) return
      options ??= optionsFrom(config, warn)
      rows.push({ kind: 'global', name: CONFIG_KEY, value: { ...options } })
    } catch { warn('index-inject') }
  }
  try {
    unsubscribe = ctx.on('webserver/index-inject', publish)
    if (typeof ctx.effect === 'function') ctx.effect(() => dispose)
    else return dispose
  } catch {
    dispose()
    warn('registration')
  }
}
