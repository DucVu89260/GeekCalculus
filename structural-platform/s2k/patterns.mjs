/**
 * Load patterns of the s2k generator, with the names used by the office: D, RDL, MEDL, COL, COL-S, MELL, LR, WX1+, EQX+,
 * CRV-A-L (crane, vertical), CRH-A-L (horizontal, transverse), CRLG-A-L (longitudinal).
 * A pattern is { name, csiPatternType, loadCaseName, selfWtMult, symbol }, the shape of the earlier Combo generator plus
 * `symbol`, the ASCE 7 load it stands for: D, L, Lr, S, R, W, E, C (crane) or none (left out of generated combinations).
 */
export const SYMBOLS = ['D', 'L', 'Lr', 'S', 'R', 'W', 'E', 'C', 'none']
/** SAP2000 design types by the key stored in a pattern. */
export const SAP_TYPES = Object.freeze({ Dead: 'Dead', SuperDead: 'Super Dead', Live: 'Live', Rooflive: 'Roof Live', Wind: 'Wind', Quake: 'Quake', Snow: 'Snow', Notional: 'Notional', Other: 'Other' })
const TYPE_OF = { D: 'SuperDead', L: 'Live', Lr: 'Rooflive', S: 'Snow', R: 'Other', W: 'Wind', E: 'Quake', C: 'Live' }
const SYMBOL_OF = { Dead: 'D', SuperDead: 'D', Live: 'L', Rooflive: 'Lr', Snow: 'S', Wind: 'W', Quake: 'E' }

const CRANE = /^CR(V|H|LG)-(.+)-([LR])$/
/** { part: 'V' | 'H' | 'LG', crane: 'A', side: 'L' | 'R' } of a crane pattern name, otherwise null. */
export function craneOf(name) { const m = CRANE.exec(String(name ?? '').trim().toUpperCase()); return m && { part: m[1], crane: m[2], side: m[3] } }
/** { axis: 'X' | 'Y', sign: '+' | '-' } of EQX+ and the like. */
export function quakeOf(name) { const m = /^EQ([XY])\d*([+-])$/.exec(String(name ?? '').trim().toUpperCase()); return m && { axis: m[1], sign: m[2] } }
/** Hanging loads: they may not be in place yet when the wind lifts the roof. */
export const isHanging = name => /^COL(-|$|\d)/.test(String(name ?? '').trim().toUpperCase())

/** ASCE 7 load of a pattern that carries none yet (files of the earlier version): by name, then by SAP2000 type. */
export function symbolOf({ name, csiPatternType, symbol }) {
  if (SYMBOLS.includes(symbol)) return symbol
  const n = String(name ?? '').trim().toUpperCase()
  if (craneOf(n)) return 'C'
  if (/^LR(-?\d+)?$/.test(n)) return 'Lr'
  return SYMBOL_OF[csiPatternType] ?? 'none'
}
export const pattern = (name, symbol, type = TYPE_OF[symbol] ?? 'Other', selfWtMult = 0) => ({ name, csiPatternType: type, loadCaseName: name, selfWtMult, symbol })
export const normalisePattern = p => ({ ...p, loadCaseName: p.loadCaseName || p.name, csiPatternType: SAP_TYPES[p.csiPatternType] ? p.csiPatternType : 'Other', selfWtMult: Number.isFinite(Number(p.selfWtMult)) && p.selfWtMult !== undefined && p.selfWtMult !== '' ? Number(p.selfWtMult) : p.name === 'D' ? 1 : 0, symbol: symbolOf(p) })

export const DEFAULT_SETUP = Object.freeze({ RDL: true, MEDL: false, MELL: false, COL: 1, COLS: false, LR: 1, wind: 2, windX: true, windY: true, quake: false, cranes: 0, longitudinal: true })
const letter = i => String.fromCharCode(65 + i)
const split = (name, n) => (n === 1 ? [name] : Array.from({ length: n }, (_, i) => `${name}-${i + 1}`))
/** Patterns of a building from a few choices. `COL`, `LR`: number of parts (0 none, 1 undivided); `wind`: cases per direction; `cranes`: A, B, ... */
export function buildPatterns(setup = {}) {
  const s = { ...DEFAULT_SETUP, ...setup }; const out = [pattern('D', 'D', 'Dead', 1)]
  if (s.RDL) out.push(pattern('RDL', 'D'))
  if (s.MEDL) out.push(pattern('MEDL', 'D'))
  for (const n of split('COL', s.COL)) out.push(pattern(n, 'D'))
  if (s.COLS) out.push(pattern('COL-S', 'D'))
  if (s.MELL) out.push(pattern('MELL', 'L'))
  for (const n of split('LR', s.LR)) out.push(pattern(n, 'Lr'))
  for (const axis of ['X', 'Y']) if (s[`wind${axis}`]) for (const sign of ['+', '-']) for (let i = 1; i <= s.wind; i++) out.push(pattern(`W${axis}${i}${sign}`, 'W'))
  if (s.quake) for (const n of ['EQX+', 'EQX-', 'EQY+', 'EQY-']) out.push(pattern(n, 'E'))
  for (let i = 0; i < s.cranes; i++) for (const part of ['CRV', 'CRH', ...(s.longitudinal ? ['CRLG'] : [])]) for (const side of ['L', 'R']) out.push(pattern(`${part}-${letter(i)}-${side}`, 'C'))
  return out
}
/** What the names mean, for the page. Keys are name prefixes. */
export const PATTERN_TEXT = Object.freeze({
  D: ['Trọng lượng bản thân (hệ số 1)', 'Self weight (multiplier 1)'], RDL: ['Tĩnh tải cấu tạo mái', 'Roof dead load'], MEDL: ['Tĩnh tải sàn', 'Floor dead load'], MELL: ['Hoạt tải sàn', 'Floor live load'],
  COL: ['Tải treo cơ điện, trần', 'Hanging services and ceilings'], 'COL-S': ['Tải pin mặt trời', 'Solar panels'], LR: ['Hoạt tải sửa chữa mái', 'Roof live load'],
  W: ['Gió', 'Wind'], EQ: ['Động đất', 'Earthquake'], CRV: ['Cầu trục: tải đứng, WLmax tại vai', 'Crane: vertical, largest wheel load on the side'], CRH: ['Cầu trục: lực hãm ngang về phía', 'Crane: transverse force towards'], CRLG: ['Cầu trục: lực hãm dọc về phía', 'Crane: longitudinal force towards'],
})
export function describePattern(name) {
  const n = String(name ?? '').trim().toUpperCase(); const crane = craneOf(n); const quake = quakeOf(n); const wind = /^W([XY])(\d+)([+-])/.exec(n)
  if (crane) { const t = PATTERN_TEXT[`CR${crane.part}`]; const side = crane.side === 'L' ? ['trái', 'left'] : ['phải', 'right']; return [`${t[0]} ${side[0]}, cầu trục ${crane.crane}`, `${t[1]} ${side[1]}, crane ${crane.crane}`] }
  const along = s => (s === '+' ? ['cùng chiều', 'along'] : ['ngược chiều', 'against'])
  if (wind) return [`Gió phương ${wind[1]}, trường hợp ${wind[2]}, ${along(wind[3])[0]} trục`, `Wind ${wind[1]}, case ${wind[2]}, ${along(wind[3])[1]} the axis`]
  if (quake) return [`Động đất phương ${quake.axis}, ${along(quake.sign)[0]} trục`, `Earthquake ${quake.axis}, ${along(quake.sign)[1]} the axis`]
  const part = /^(COL|LR)-(\d+)$/.exec(n)
  if (part) return [`${PATTERN_TEXT[part[1]][0]}, phần ${part[2]}`, `${PATTERN_TEXT[part[1]][1]}, part ${part[2]}`]
  return PATTERN_TEXT[n] ?? ['', '']
}
