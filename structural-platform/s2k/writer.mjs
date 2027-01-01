/**
 * Text file (.s2k) of a new SAP2000 model: load patterns, static cases, combinations, materials and frame sections.
 * Table and field names follow a file that SAP2000 26.2.0 wrote itself. Units kN, m, C.
 */
import { SAP_TYPES, symbolOf } from './patterns.mjs'
import { checkMaterial, checkSection, sapShape, validName } from './properties.mjs'

export const STEEL_CODES = Object.freeze({ '7-10': 'AISC 360-10', '7-16': 'AISC 360-16', '7-22': 'AISC 360-22' })
export const VERSION = '26.2.0'
const COMBO_TYPES = { LinearAdditive: 'Linear Add', LinearAdd: 'Linear Add', Envelope: 'Envelope', AbsoluteAdditive: 'Absolute Add', AbsoluteAdd: 'Absolute Add', SRSS: 'SRSS' }
const BY_NUMBER = ['Linear Add', 'Envelope', 'Absolute Add', 'SRSS']
export const comboType = c => COMBO_TYPES[c.type] ?? BY_NUMBER[Number(c.csiType)] ?? null
const COLORS = ['Red', 'Blue', 'Green', 'Magenta', 'Yellow', 'Cyan', 'White']
const G = 9.80665
const number = v => String(Number(Number(v).toPrecision(12))).replace('e', 'E')
const quote = v => (/^[A-Za-z][A-Za-z0-9_.+/-]*$/.test(v) ? v : `"${v}"`)
const field = ([k, v]) => `${k}=${typeof v === 'number' ? number(v) : quote(v)}`
const row = fields => `   ${Object.entries(fields).filter(([, v]) => v !== undefined && v !== null).map(field).join('   ')}`

/**
 * Problems as [{ where: 'pattern' | 'combo' | 'material' | 'section', name, code }]. Codes: NAME, DUPLICATE, TYPE, WEIGHT, EMPTY, TERM,
 * FACTOR, CASE, CLASH and the field names of checkMaterial and checkSection.
 */
export function checkModel({ patterns, combos, materials, sections }) {
  const out = []; const add = (where, name, code) => out.push({ where, name: String(name ?? ''), code })
  const unique = (where, list, of = x => x.name) => { const seen = new Set(); for (const x of list) { const key = String(of(x)).toUpperCase(); if (seen.has(key)) add(where, of(x), 'DUPLICATE'); seen.add(key) } return seen }
  const cases = unique('pattern', patterns); unique('pattern', patterns, p => p.loadCaseName); for (const p of patterns) cases.add(String(p.loadCaseName).toUpperCase())
  for (const p of patterns) { if (!validName(p.name) || !validName(p.loadCaseName)) add('pattern', p.name, 'NAME'); if (!SAP_TYPES[p.csiPatternType]) add('pattern', p.name, 'TYPE'); if (!(Number.isFinite(p.selfWtMult) && Math.abs(p.selfWtMult) <= 10)) add('pattern', p.name, 'WEIGHT') }
  if (!patterns.length) add('pattern', '', 'EMPTY')
  unique('combo', combos); const known = new Set(patterns.map(p => p.name))
  for (const c of combos) {
    if (!validName(c.name)) add('combo', c.name, 'NAME'); else if (cases.has(c.name.toUpperCase())) add('combo', c.name, 'CLASH')
    if (!comboType(c)) add('combo', c.name, 'TYPE')
    const terms = (c.terms ?? []).filter(t => Number(t.factor) !== 0)
    if (!terms.length) add('combo', c.name, 'EMPTY')
    if (terms.some(t => !known.has(t.loadCaseName))) add('combo', c.name, 'TERM')
    if (terms.some(t => !Number.isFinite(Number(t.factor)))) add('combo', c.name, 'FACTOR')
  }
  unique('material', materials); for (const m of materials) for (const code of checkMaterial(m)) add('material', m.name, code)
  unique('section', sections); for (const s of sections) for (const code of checkSection(s, materials)) add('section', s.name, code)
  return out
}

/**
 * `options`: { version, edition, design: 'LRFD' | 'ASD' | '', envelope }. `design`: combinations of this method (and manual ones)
 * are offered to the steel design; SAP2000 checks one provision at a time, so never both.
 */
export function writeS2k(model, { version = VERSION, edition = '7-10', design = 'LRFD', envelope = false } = {}) {
  const { patterns, combos, materials, sections } = model; const tables = []
  const table = (name, rows) => { if (rows.length) tables.push([`TABLE:  "${name}"`, ...rows].join('\r\n')) }
  table('PROGRAM CONTROL', [row({ ProgramName: 'SAP2000', Version: version, CurrUnits: 'KN, m, C', SteelCode: STEEL_CODES[edition] }).replace(`Version="${version}"`, `Version=${version}`)])
  // Without this SAP2000 checks ASD combinations against LRFD strengths.
  if (design) table(`PREFERENCES - STEEL DESIGN - ${STEEL_CODES[edition]}`, [row({ Provision: design })])
  table('ACTIVE DEGREES OF FREEDOM', [row({ UX: 'Yes', UY: 'Yes', UZ: 'Yes', RX: 'Yes', RY: 'Yes', RZ: 'Yes' })])
  const steel = materials.filter(m => m.type !== 'Concrete'); const concrete = materials.filter(m => m.type === 'Concrete')
  table('MATERIAL PROPERTIES 01 - GENERAL', materials.map((m, i) => row({ Material: m.name, Type: m.type === 'Concrete' ? 'Concrete' : 'Steel', Grade: m.grade || m.name, SymType: 'Isotropic', TempDepend: 'No', Color: COLORS[i % COLORS.length], Notes: 'GeekCalculus s2k generator' })))
  table('MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES', materials.map(m => row({ Material: m.name, UnitWeight: m.density * G / 1000, UnitMass: m.density / 1000, E1: m.E * 1000, G12: m.E * 1000 / (2 * (1 + m.nu)), U12: m.nu, A1: m.alpha })))
  table('MATERIAL PROPERTIES 03A - STEEL DATA', steel.map(m => row({ Material: m.name, Fy: m.Fy * 1000, Fu: m.Fu * 1000, EffFy: m.Fy * m.Ry * 1000, EffFu: m.Fu * m.Rt * 1000, SSCurveOpt: 'Simple', SSHysType: 'Kinematic', SHard: 0.015, SMax: 0.11, SRup: 0.17, FinalSlope: -0.1, CoupModType: 'Von Mises' })))
  table('MATERIAL PROPERTIES 03B - CONCRETE DATA', concrete.map(m => row({ Material: m.name, Fc: m.Fc * 1000, eFc: m.Fc * 1000, LtWtConc: 'No', SSCurveOpt: 'Mander', SSHysType: 'Takeda', SFc: 0.0022, SCap: 0.005, FinalSlope: -0.1, FAngle: 0, DAngle: 0 })))
  table('FRAME SECTION PROPERTIES 01 - GENERAL', sections.map((s, i) => { const [Shape, size] = sapShape(s); return row({ SectionName: s.name, Material: s.material, Shape, ...size, Color: COLORS[i % COLORS.length], FromFile: 'No', AMod: 1, A2Mod: 1, A3Mod: 1, JMod: 1, I2Mod: 1, I3Mod: 1, MMod: 1, WMod: 1 }) }))
  const auto = p => (['Wind', 'Quake'].includes(p.csiPatternType) ? 'None' : undefined)
  table('LOAD PATTERN DEFINITIONS', patterns.map(p => row({ LoadPat: p.name, DesignType: SAP_TYPES[p.csiPatternType], SelfWtMult: p.selfWtMult, AutoLoad: auto(p) })))
  const act = { Dead: 'Non-Composite', SuperDead: 'Long-Term Composite', Other: 'Other', Notional: 'Other' }
  table('LOAD CASE DEFINITIONS', patterns.map(p => row({ Case: p.loadCaseName, Type: 'LinStatic', InitialCond: 'Zero', DesTypeOpt: 'Prog Det', DesignType: SAP_TYPES[p.csiPatternType], DesActOpt: 'Prog Det', DesignAct: act[p.csiPatternType] ?? 'Short-Term Composite', AutoType: 'None', RunCase: 'Yes' })))
  table('CASE - STATIC 1 - LOAD ASSIGNMENTS', patterns.map(p => row({ Case: p.loadCaseName, LoadType: 'Load pattern', LoadName: p.name, LoadSF: 1 })))
  const caseOf = new Map(patterns.map(p => [p.name, p.loadCaseName]))
  const comboRows = (name, type, steelDesign, terms) => terms.map(([c, f], i) => row({ ComboName: name, ...(i ? {} : { ComboType: type, AutoDesign: 'No' }), CaseName: c, ScaleFactor: f, ...(i ? {} : { SteelDesign: steelDesign ? 'Strength' : 'None', ConcDesign: 'None', AlumDesign: 'None', ColdDesign: 'None' }) }))
  const rows = combos.flatMap(c => comboRows(c.name, comboType(c), Boolean(design) && (!c.method || c.method === design) && comboType(c) === 'Linear Add', c.terms.filter(t => Number(t.factor) !== 0).map(t => [caseOf.get(t.loadCaseName), Number(t.factor)])))
  if (envelope) for (const [method, list] of Map.groupBy(combos, c => c.method || 'USER')) { const name = envelopeName(method, combos); rows.push(...comboRows(name, 'Envelope', false, list.map(c => [c.name, 1]))) }
  table('COMBINATION DEFINITIONS', rows)
  return `${tables.join('\r\n \r\n')}\r\n \r\nEND TABLE DATA\r\n`
}
export function envelopeName(method, combos) { const used = new Set(combos.map(c => c.name)); let name = `ENV-${method}`; while (used.has(name)) name += '_'; return name }
export const hasSelfWeightTwice = patterns => patterns.filter(p => symbolOf(p) === 'D' && p.selfWtMult > 0).length > 1
