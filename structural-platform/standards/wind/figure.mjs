/** SVG shapes of the wind figures: [tag, attributes, text]. Coordinates in the view box. */
export const INK = '#1f2f45'; export const MUTED = '#50627a'; export const WALL = '#dfe8f0'; export const ROOF = '#a9c1d6'; export const WIND = '#b0673a'; export const PUSH = '#c0392b'; export const PULL = '#2d6ea3'; export const ZONES = ['#e4edf5', '#b9cfe2', '#8fb0cf', '#f0dcc4', '#dba878']
const r = v => Number(v.toFixed(1))
export function canvas(width = 760, height = 320) {
  const shapes = []
  const f = {
    width, height, shapes,
    text: (x, y, value, more = {}) => shapes.push(['text', { x: r(x), y: r(y), 'font-size': 12, 'text-anchor': 'middle', fill: INK, ...more }, String(value).replace(/[_^]\{([^}]*)\}/g, '$1')]),
    path: (points, more = {}, close = false) => shapes.push(['path', { d: `M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}${close ? 'Z' : ''}`, fill: 'none', stroke: INK, 'stroke-width': 1, ...more }]),
    poly: (points, fill = WALL, more = {}) => f.path(points, { fill, ...more }, true),
    rect: (x, y, w, h, fill = WALL, more = {}) => f.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, more),
    circle: (x, y, radius, fill = WALL, more = {}) => shapes.push(['circle', { cx: r(x), cy: r(y), r: r(radius), fill, stroke: INK, 'stroke-width': 1, ...more }]),
    curve: (d, more = {}) => shapes.push(['path', { d, fill: 'none', stroke: INK, 'stroke-width': 1, ...more }]),
    arrow: (x1, y1, x2, y2, color = WIND, w = 1.6) => {
      const a = Math.atan2(y2 - y1, x2 - x1); const s = 6
      f.path([[x1, y1], [x2, y2]], { stroke: color, 'stroke-width': w })
      f.poly([[x2, y2], [x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)], [x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)]], color, { stroke: color })
    },
    wind: (x, y, label) => { f.arrow(x, y, x + 44, y, WIND, 2.4); f.text(x + 22, y - 8, label, { fill: WIND, 'font-weight': 600 }) },
    dimH: (y, a, b, label) => { f.path([[a, y], [b, y]], { stroke: MUTED }); f.path([[a, y - 4], [a, y + 4]], { stroke: MUTED }); f.path([[b, y - 4], [b, y + 4]], { stroke: MUTED }); f.text((a + b) / 2, y + 15, label, { fill: MUTED }) },
    dimV: (x, a, b, label, side = 1) => { f.path([[x, a], [x, b]], { stroke: MUTED }); f.path([[x - 4, a], [x + 4, a]], { stroke: MUTED }); f.path([[x - 4, b], [x + 4, b]], { stroke: MUTED }); f.text(x + 7 * side, (a + b) / 2 + 4, label, { fill: MUTED, 'text-anchor': side > 0 ? 'start' : 'end' }) },
    ground: (y, a = 10, b = width - 10) => f.path([[a, y], [b, y]], { stroke: MUTED, 'stroke-width': 1.6 }),
    /** Pressure arrow normal to a surface from (x1, y1) to (x2, y2) whose outside is on the left of that direction. */
    pressure: (x1, y1, x2, y2, value, label, size = 26) => {
      const L = Math.hypot(x2 - x1, y2 - y1); const nx = (y2 - y1) / L; const ny = -(x2 - x1) / L; const color = value >= 0 ? PUSH : PULL
      for (const t of L > 90 ? [0.2, 0.5, 0.8] : [0.5]) { const x = x1 + t * (x2 - x1) + nx * 3; const y = y1 + t * (y2 - y1) + ny * 3; if (value >= 0) f.arrow(x + nx * size, y + ny * size, x, y, color); else f.arrow(x, y, x + nx * size, y + ny * size, color) }
      const mx = (x1 + x2) / 2 + nx * (size + 16); const my = (y1 + y2) / 2 + ny * (size + 12) + 4
      f.text(mx, my, label, { fill: color, 'font-weight': 600, 'text-anchor': nx < -0.6 ? 'end' : nx > 0.6 ? 'start' : 'middle' })
    },
  }
  return f
}
export const short = (v, digits = 2) => (Math.round(v * 10 ** digits) / 10 ** digits).toString()
/** Number written for the language of the figure. */
export const local = (v, vi, digits = 2) => { const t = v.toFixed(digits).replace('-', '−'); return vi ? t.replace('.', ',') : t }
