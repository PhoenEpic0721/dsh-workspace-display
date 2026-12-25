// Hand-drawn on a 24-unit grid. The host supplies color and type, no font dependency.
const paths = {
  hide: 'M3 3l18 18M10 5.2A10.7 10.7 0 0 1 12 5c6.3 0 10 7 10 7a20 20 0 0 1-3.1 3.9M6.2 6.4C3.6 8.4 2 12 2 12s3.7 7 10 7a10 10 0 0 0 5.6-1.7M10 10a3 3 0 0 0 4 4',
  undo: 'M9 5l-6 6 6 6M4 11h10c5 0 7 3 7 8',
  collapse: 'M6 3l6 5 6-5M6 21l6-5 6 5M4 12h16',
  expand: 'M6 8l6-5 6 5M6 16l6 5 6-5M4 12h16',
  locate: 'M12 2v3m0 14v3M2 12h3m14 0h3M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  pin: 'M6 3h12l-2 3v5l3.5 4h-15L8 11V6ZM12 15v6',
  restore: 'M3 6v6h6M3.5 12a8.5 8.5 0 1 1 2 5.5M9.5 12.5l2 2 4-4.5',
  running: 'M20 12a8 8 0 1 1-8-8',
  waiting: 'M12 3 2.5 20h19L12 3ZM12 9v4m0 3v.1',
  failure: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9l6 6m0-6-6 6',
  unread: 'M5 12l4 4L19 6',
  arrow: 'm9 6 6 6-6 6',
  folder: 'M2.5 7a2 2 0 0 1 2-2H10l2.5 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2Z',
  open: 'M3 17V6.5a2 2 0 0 1 2-2h5l2.5 2.6h6A1.5 1.5 0 0 1 20 8.6V10M3 18l2.6-7a1 1 0 0 1 1-.7H22l-2.7 7.5a2 2 0 0 1-1.9 1.3H4a1 1 0 0 1-1-1.1Z',
}

export function icons(h) {
  return (name, size = 16) => h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    strokeWidth: name === 'arrow' ? 2.5 : 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  }, h('path', { d: paths[name] }))
}
