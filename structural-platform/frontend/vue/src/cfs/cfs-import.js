/**
 * Reads the user's own CFS 11 files (.cfsa beam models, .cfss and .sct sections) into the beam form. Read only.
 * The layout was worked out from the bytes of such files and the values CFS shows for them; it is not an official format
 * description. Anything not recognised is refused or reported, never guessed.
 */
import { CASES, beamRange, gradeValues, buildSection, defaultForm, newLoad, saveSection } from './beam-form.js'

const MM = 25.4 // file lengths are inches
const MPA = 6.894757 // file stresses are ksi
const KN_M = 175.12684 // file line loads are kip/in
const FILE_CASES = ['SELF', 'D', 'L', 'P', 'Lr', 'S', 'W', 'E']
const METHODS = { 0x21: 'LRFD', 0x02: 'ASD' }
const MAX_SPANS = 15

export class CfsImportError extends Error {
  constructor(code, detail = {}) { super(code); this.code = code; this.detail = detail }
}
const fail = (code, detail) => { throw new CfsImportError(code, detail) }
const round = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits + 0
const close = (a, b, tol) => Math.abs(a - b) <= tol

function reader(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const r = {
    at: 0,
    size: data.length,
    take(n) { if (r.at + n > data.length) fail('damaged'); const from = r.at; r.at += n; return from },
    u8: () => data[r.take(1)],
    u16: () => view.getUint16(r.take(2), true),
    f32() { const v = view.getFloat32(r.take(4), true); if (!Number.isFinite(v)) fail('damaged'); return v },
    f64: () => view.getFloat64(r.take(8), true),
    text: n => { const from = r.take(n); return new TextDecoder('windows-1252').decode(data.subarray(from, from + n)).trim() },
    skip: n => { r.take(n) },
  }
  return r
}

export const fileName = path => String(path).split(/[\\/]/).at(-1)
/** The thickness a file name such as "Z250 72 78 20 1.8-G450" announces, or null. */
const thicknessInName = name => { const t = Number(name.replace(/\s*-?\s*(G|SS)\d+$/i, '').match(/\s(\d+(?:\.\d+)?)$/)?.[1]); return t >= 0.5 && t <= 6 ? t : null }
const stem = path => fileName(path).replace(/\.(cfss|sct)$/i, '')

// ---- sections ----
/** {title, savedAt, Fy, Fu, section} with the section in the input form of cold-formed/geometry.mjs, mm and MPa. */
export function readSection(bytes) {
  const r = reader(bytes)
  const version = r.u8()
  if (![8, 11].includes(version)) fail('version', { version })
  r.skip(1)
  const savedAt = r.f64()
  const title = r.text(120)
  const old = version === 8
  r.skip(old ? 2 : 4)
  const materialName = r.text(24)
  const values = Array.from({ length: 19 }, r.f32)
  const Fy = round(Math.min(...values.slice(5, 9)) * MPA, 1)
  const Fu = round(values[15] * MPA, 1)
  if (!(values[0] > 25000 && values[0] < 33000 && Fy > 100 && Fy < 1000 && Fu >= Fy && Fu < 1500)) fail('damaged')
  r.at = old ? 296 : 306
  const parts = r.u8()
  if (parts !== 1) fail('shape')
  r.skip(20)
  r.skip(2)
  const closed = r.u16() !== 0
  r.skip(4 + 2 + 8) // default radius and placement
  const thickness = round(r.f32() * MM, 3)
  const elements = Array.from({ length: r.u8() }, () => {
    const length = round(r.f32() * MM, 3); const angle = r.f32() * 180 / Math.PI; const radius = round(r.f32() * MM, 3)
    r.skip(1)
    if (r.f32() !== 0 || r.f32() !== 0) fail('holes')
    r.skip(4)
    return { length, angle, radius }
  })
  if (r.f32() !== 0 || r.at !== r.size) fail('shape')
  const section = recognise(elements, thickness, closed)
  const built = buildSection(section)
  if (built.status !== 'COMPUTED') fail('geometry', { reason: built.reason })
  return { title, savedAt, materialName, Fy, Fu, section }
}

function recognise(parts, thickness, closed) {
  const insideRadius = parts[0]?.radius
  if (!parts.length || parts.some(p => !close(p.radius, insideRadius, 0.002))) fail('shape')
  const turn = (a, b) => { let d = (b.angle - a.angle) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d }
  const turns = parts.slice(1).map((p, i) => turn(parts[i], p))
  const right = v => close(Math.abs(v), 90, 0.05)
  const upright = p => close(Math.abs(Math.sin(p.angle * Math.PI / 180)), 1, 1e-6)
  if (closed) {
    if (parts.length !== 4 || !turns.every(v => right(v) && v * turns[0] > 0)) fail('shape')
    const [a, b, c, d] = parts
    if (!close(a.length, c.length, 0.01) || !close(b.length, d.length, 0.01) || !(upright(a) || upright(b))) fail('shape')
    return { type: 'BOX', depth: upright(a) ? a.length : b.length, width: upright(a) ? b.length : a.length, thickness, insideRadius }
  }
  if (parts.length !== 5 || !upright(parts[2]) || !right(turns[1]) || !right(turns[2])) fail('shape')
  // Each lip must turn the same way as its flange-web corner, so it points towards the web side.
  if (!(turns[0] * turns[1] > 0 && turns[3] * turns[2] > 0) || !close(Math.abs(turns[0]), Math.abs(turns[3]), 0.05)) fail('shape')
  const up = Math.sin(parts[2].angle * Math.PI / 180) > 0
  const [bottomLip, bottom, web, top, topLip] = up ? parts : parts.toReversed()
  return { type: turns[1] * turns[2] > 0 ? 'C' : 'Z', depth: web.length, flangeTop: top.length, flangeBottom: bottom.length, lipTop: topLip.length, lipBottom: bottomLip.length, thickness, insideRadius, lipAngleDeg: round(Math.abs(turns[0]), 2) }
}

// ---- beam model ----
export function readModel(bytes) {
  const r = reader(bytes)
  const version = r.u8()
  if (version !== 11) fail('version', { version })
  r.skip(9)
  const title = r.text(120)
  r.skip(2)
  const members = Array.from({ length: r.u8() }, () => {
    const file = r.text(r.u16()); const savedAt = r.f64(); const start = r.f32() * MM; const end = r.f32() * MM
    const flange = r.u8(); const kf = r.f32(); const R = r.f32()
    r.skip(12)
    if (!(end > start)) fail('damaged')
    return { file, savedAt, start, end, flange, extra: kf !== 0 || R !== 0 }
  })
  const supports = Array.from({ length: r.u8() }, () => { const code = r.u8(); const x = r.f32() * MM; const bearing = r.f32() * MM; const k = r.f32(); r.skip(2); return { code, x, bearing, k } })
  const cases = Array.from({ length: r.u8() }, () => ({
    name: r.text(20),
    rows: Array.from({ length: r.u8() }, () => ({ type: r.u8(), angle: r.f32(), x1: r.f32() * MM, x2: r.f32() * MM, w1: r.f32() * KN_M, w2: r.f32() * KN_M, factor: r.f32() })),
  }))
  const combinations = Array.from({ length: r.u8() }, () => {
    const name = r.text(30); const code = r.u8()
    r.skip(3)
    return { name, code, factors: Array.from({ length: r.u8() }, () => [r.u8(), round(r.f32(), 5)]) }
  })
  if (!members.length || supports.length < 2 || cases.length !== 7) fail('damaged')
  return { title, members, supports, cases, combinations }
}

/** Section files the model needs, as file names in lower case. */
export const neededFiles = model => [...new Set(model.members.map(m => fileName(m.file).toLowerCase()))]

/**
 * files: Map of lower-case file name to bytes. Returns {form, library, method, notes}; notes are {code, ...detail}
 * for everything the user must look at. Throws CfsImportError when the beam cannot be represented faithfully.
 */
export function modelToForm(model, files, library = []) {
  const notes = []
  const note = (code, detail = {}) => { if (!notes.some(n => n.code === code)) notes.push({ code, ...detail }) }
  const form = defaultForm()

  const missing = neededFiles(model).filter(name => !files.has(name))
  if (missing.length) fail('missing', { files: missing })

  // ---- spans, laps and braces ----
  const other = model.supports.find(s => ![5, 7].includes(s.code))
  if (other) fail('support', { x: round(other.x, 0) })
  if (model.supports.some(s => !close(s.k, 1, 1e-6))) note('kFactor')
  const at = model.supports.filter(s => s.code === 7).map(s => s.x).sort((a, b) => a - b)
  if (at.length < 2) fail('damaged')
  const origin = at[0]
  const members = model.members.toSorted((a, b) => a.start - b.start)
  const tol = 1 // mm
  const past = v => (Math.abs(v) <= tol ? 0 : round(v, 1))
  const left = past(origin - members[0].start)
  const right = past(Math.max(...members.map(m => m.end)) - at.at(-1))
  if (left < 0 || right < 0) fail('short')
  form.spans = at.slice(1).map((x, i) => round(x - at[i], 1))
  if (form.spans.length > MAX_SPANS) fail('spans', { count: form.spans.length })
  if (members.length === 1) {
    form.scheme = form.spans.length === 1 ? 'SIMPLE' : 'CONTINUOUS'
    form.laps = form.spans.slice(1).map(() => ({ left: 0, right: 0 }))
  } else {
    // One member per span, each running past both of its interior supports.
    if (members.length !== form.spans.length) fail('members')
    form.scheme = 'CONTINUOUS_LAPPED'
    form.laps = at.slice(1, -1).map((x, i) => ({ left: round(x - members[i + 1].start, 1), right: round(members[i].end - x, 1) }))
    if (form.laps.some(l => !(l.left > 0 && l.right > 0))) fail('members')
  }
  const braces = model.supports.filter(s => s.code === 5).map(s => s.x)
  form.braceMode = 'MANUAL'
  form.braces = form.spans.map((_, i) => {
    const own = braces.filter(x => x > at[i] + tol && x < at[i + 1] - tol).map(x => round(x - at[i], 1)).sort((a, b) => a - b)
    return { count: own.length ? own.length : 0, positions: own.join(', ') }
  })
  // Brace points of an overhang are measured from its support; one at the free end is kept inside the length.
  const outside = (length, list) => ({ length, braces: list.filter(d => d > tol && d <= length + tol).map(d => Math.min(length, round(d, 1))).sort((a, b) => a - b).join(', ') })
  form.overhangs = { left: outside(left, braces.map(x => origin - x)), right: outside(right, braces.map(x => x - at.at(-1))) }
  const top = members.every(m => m.flange === 2)
  form.topBrace = top ? 'CONTINUOUS' : 'POINTS'
  form.bottomBrace = 'POINTS'
  if (!top) note('flange')
  if (members.some(m => m.extra)) note('memberFactors')
  form.lapsBraced = false
  form.cbAuto = true
  form.support = { webBolted: false, bearingLength: round(Math.min(...model.supports.filter(s => s.code === 7).map(s => s.bearing)), 1), fastened: true }
  note('supportDetail')

  // ---- sections and material ----
  let rows = library
  const names = new Map()
  const read = members.map(member => {
    const key = fileName(member.file).toLowerCase()
    let s
    try { s = readSection(files.get(key)) } catch (error) { if (error instanceof CfsImportError) fail('section', { file: fileName(member.file), cause: error }); throw error }
    if (!close(s.savedAt, member.savedAt, 1e-5)) note('changed', { file: fileName(member.file) })
    if (!names.has(key)) { const added = addSection(rows, stem(member.file), s.section); rows = added.rows; names.set(key, added.name) }
    return { ...s, name: names.get(key) }
  })
  form.spanSections = form.spans.map((_, i) => (members.length === 1 ? read[0] : read[i]).name)
  form.section = { ...read[0].section }
  const Fy = Math.min(...read.map(s => s.Fy)); const Fu = Math.min(...read.map(s => s.Fu))
  // The nominal values of the grade are used; what the files say is reported, because the two often differ.
  const named = members.map(m => stem(m.file).match(/G(350|450)\b/i)?.[0].toUpperCase())
  const grade = named[0] && named.every(g => g === named[0]) ? named[0] : Fy > 400 ? 'G450' : 'G350'
  form.material = { grade, ...gradeValues(grade), ductilityTests: false }
  if (named.some(g => g && g !== grade)) note('grades', { grade })
  const values = [...new Set(read.map(s => `${s.Fy}/${s.Fu}`))]
  if (values.length > 1 || Math.abs(Fy - form.material.Fy) > 0.5 || Math.abs(Fu - form.material.Fu) > 0.5) note('material', { grade, Fy: form.material.Fy, Fu: form.material.Fu, values })
  const odd = members.flatMap((m, i) => { const t = thicknessInName(stem(m.file)); const own = read[i].section.thickness; return t && Math.abs(t - own) > 0.005 ? [{ file: fileName(m.file), t: own }] : [] })
  if (odd.length) note('thickness', { list: [...new Map(odd.map(o => [o.file, o])).values()] })

  // ---- loads ----
  form.loadItems = []
  const loaded = new Set()
  const { start, end } = beamRange(form)
  model.cases.forEach(({ rows: list }, i) => {
    const id = FILE_CASES[i + 1]
    for (const l of list) {
      if (l.w1 === 0 && l.w2 === 0) continue
      if (l.type !== 1 || l.factor !== 1) fail('load')
      const even = close(l.w1, l.w2, 1e-6)
      const x1 = Math.max(start, l.x1 - origin); const x2 = Math.min(end, l.x2 - origin)
      if (!even && (l.x1 - origin < start - tol || l.x2 - origin > end + tol)) fail('load')
      if (x2 - x1 <= tol) continue
      // In the file 90 degrees points up; here 0 points down and 90 to the right.
      const turn = ((Math.round((l.angle * 180 / Math.PI + 90) * 1e3) / 1e3) % 360 + 360) % 360
      // Loads along the web and across it keep a plain sign: down and to the right are positive.
      const [angle, sign] = turn === 180 ? [0, -1] : turn === 270 ? [90, -1] : [turn, 1]
      const whole = x1 <= start + tol && x2 >= end - tol
      loaded.add(id)
      form.loadItems.push(newLoad(id, round(sign * l.w1, 4), { type: even ? 'UNIFORM' : 'LINEAR', angle, w2: round(sign * l.w2, 4), x1: whole ? null : Math.max(round(x1, 0), Math.ceil(start)), x2: whole ? null : Math.min(round(x2, 0), Math.floor(end)) }))
    }
  })
  const acrossDead = form.loadItems.some(l => l.case === 'D' && l.angle % 180 !== 0)
  const alongDead = form.loadItems.some(l => l.case === 'D' && l.angle % 180 !== 90)

  // ---- combinations ----
  const factor = (c, id) => c.factors.find(([k]) => k === FILE_CASES.indexOf(id))?.[1] ?? 0
  const known = model.combinations.filter(c => METHODS[c.code])
  if (known.length < model.combinations.length) note('combinations', { names: model.combinations.filter(c => !METHODS[c.code]).map(c => c.name) })
  form.selfWeight = known.some(c => factor(c, 'SELF') !== 0)
  if (form.selfWeight && acrossDead && !alongDead) note('selfWeightAxis')
  if (form.selfWeight && known.some(c => factor(c, 'SELF') !== factor(c, 'D'))) note('selfWeight')
  form.cases = CASES.filter(id => id === 'D' || loaded.has(id))
  const seen = new Set()
  const combos = known.flatMap(c => {
    const out = { method: METHODS[c.code] }
    for (const id of form.cases) out[id] = factor(c, id)
    if (form.selfWeight) out.D = Math.max(out.D, 0) === 0 ? factor(c, 'SELF') : out.D
    const key = JSON.stringify(out)
    if (seen.has(key) || form.cases.every(id => out[id] === 0)) return []
    seen.add(key)
    return [out]
  })
  const live = form.cases.filter(id => ['L', 'P', 'Lr', 'S'].includes(id))
  form.combinations = [...combos, ...[live, form.cases.includes('W') ? ['W'] : []].filter(ids => ids.length).map(ids => ({ method: 'deflection', ...Object.fromEntries(form.cases.map(id => [id, id === 'D' ? 1 : ids.includes(id) ? (id === 'W' ? 0.42 : 1) : 0])) }))]
  if (!form.combinations.some(c => c.method === 'deflection')) form.combinations.push({ method: 'deflection', D: 1 })
  note('deflection')
  if (form.loadItems.some(l => l.angle % 180 !== 0)) note('weakAxis')
  return { form, library: rows, method: combos[0]?.method ?? 'LRFD', notes }
}

const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
/** Adds a section without overwriting a different one of the same name. */
export function addSection(rows, wanted, section) {
  for (let i = 1; ; i += 1) {
    const name = i === 1 ? wanted : `${wanted} (${i})`
    const existing = rows.find(r => r.name === name)
    if (existing && same(existing.section, section)) return { rows, name }
    if (!existing) return { rows: saveSection(rows, name, section), name }
  }
}
