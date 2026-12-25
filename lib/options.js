export const CONFIG_KEY = '__DSH_WSC_CONFIG__'
export const defaults = Object.freeze({
  defaultCollapsed: true,
  expandCurrent: true,
  collapseTransientOnLeave: true,
  accordion: false,
  showGroupStatus: true,
  statusBubbleUp: true,
})

// Never enumerate a host configuration object. It may contain unrelated getters.
export function optionsFrom(source, warn = () => {}) {
  const result = {}
  for (const name of Object.keys(defaults)) {
    try {
      if (source == null || !Object.hasOwn(source, name)) continue
      const value = source[name]
      if (typeof value === 'boolean') result[name] = value
      else warn(name)
    } catch { warn(name) }
  }
  return result
}
