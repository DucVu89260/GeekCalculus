// SAP2000 tables (Excel sheets or connector rows) to seismic mass sources, masses, reactions and cases.
// Same behaviour as Sap2000SeismicImportService.php and SapWorkbookReader.php; nothing leaves the browser.
import { tables as code, need, number, isNumeric } from './asce7-10-seismic-rules.mjs'

const key = s => String(s ?? '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
const missing = v => !v || v === '0'
const ALIASES = {
  source: ['masssource', 'masssourcename', 'name'], pattern: ['loadpat', 'loadpattern', 'loadpatternname', 'loadname'],
  factor: ['sf', 'multiplier', 'scalefactor', 'factor'], element_mass: ['elementmass', 'fromelementmass', 'includeselfmass', 'massfromelements', 'selfmass'],
  additional_mass: ['additionalmass', 'includeadditionalmass', 'massfromadditional'], from_loads: ['fromloads', 'includeloads', 'massfromloads'],
  case: ['outputcase', 'loadcase', 'case', 'name'], case_type: ['casetype', 'type', 'analysistype'], FX: ['globalfx', 'fx'], FY: ['globalfy', 'fy'], FZ: ['globalfz', 'fz'],
  mass_x: ['massx', 'ux', 'uxmass', 'totalmassx'], mass_y: ['massy', 'uy', 'uymass', 'totalmassy'],
  step: ['steptype', 'step'], step_number: ['stepnum', 'stepnumber'], units: ['units', 'unit'],
}
const UNIT_WORDS = ['text', 'unitless', 'yes/no', 'kg', 'tonne', 'kn-s2/m', 'kip-s2/ft', 'lbm', 'kn', 'n', 'kip', 'lbf', 'kgf', 'tf', 'm', 'ft', 'sec', 's']
const MASS_KG = { kg: 1, tonne: 1000, 'kN-s2/m': 1000, 'kip-s2/ft': 4448.2216152605 / .3048, lbm: .45359237 }
const FORCE_KN = { kN: 1, N: .001, kip: 4.4482216152605, lbf: .0044482216152605, kgf: .00980665, tf: 9.80665 }
const CASE_TYPES = { linearstatic: 'linear_static', linstatic: 'linear_static', responsespectrum: 'response_spectrum', linrespspec: 'response_spectrum', combination: 'combination', combo: 'combination' }

export function previewBook(book) {
  const sheets = book.sheets.map(sheet => {
    let columns = {}, header = null
    for (const row of sheet.rows.slice(0, 40)) {
      const map = {}
      row.cells.forEach((v, i) => { for (const [field, aliases] of Object.entries(ALIASES)) if (aliases.includes(key(v))) map[field] = i })
      if (Object.keys(map).length > Object.keys(columns).length) { columns = map; header = row.row }
    }
    const name = key(sheet.name)
    const role = name.includes('loadcase') || name.includes('loadsapplied') ? 'cases' : name.includes('masssource') ? 'definition' : name.includes('basereact') ? 'reactions' : name.includes('masssummar') ? 'mass' : 'ignore'
    const next = header === null ? null : sheet.rows.find(r => r.row === header + 1)
    const words = (next?.cells ?? []).map(v => String(v ?? '').trim().toLowerCase()).filter(v => !missing(v))
    const isUnits = words.length > 0 && words.every(w => UNIT_WORDS.includes(w))
    return { name: sheet.name, units_row: isUnits ? next.row : null, units_metadata: isUnits ? next.cells : [], role, header_row: header, columns, sample: sheet.rows.slice(0, 12), row_count: sheet.rows.length, merged_cells: sheet.merged_cells ?? [] }
  })
  return { sheets, fields: Object.keys(ALIASES), roles: ['ignore', 'definition', 'mass', 'reactions', 'cases'], warnings: ['Review sheet roles, header row, column mapping and unit metadata. Merged titles are retained, never replicated as records.'] }
}

export function connectorBook(tables) {
  need(Array.isArray(tables) && tables.length > 0 && tables.length <= 20, 'Select 1–20 SAP tables')
  let model = null
  const sheets = tables.map(table => {
    need(table && typeof table === 'object', 'Each SAP table must be an object')
    need(table.truncated === false && Array.isArray(table.rows) && Array.isArray(table.columns) && table.columns.length, 'SAP table missing, unsupported or truncated')
    need(table.model && (model === null || model === table.model), 'All tables must belong to the same SAP model')
    model = table.model
    need(typeof table.table_key === 'string' && table.table_key.length <= 200, 'SAP table key required')
    need(typeof model === 'string' && model.length <= 2000 && table.columns.length <= 100 && table.rows.length <= 20000, 'SAP table size/model limit exceeded')
    need(table.columns.every(c => typeof c === 'string'), 'SAP column names must be strings')
    for (const cells of table.rows) {
      need(Array.isArray(cells) && cells.length === table.columns.length, 'SAP table dimensions do not match')
      need(cells.every(c => (c === null || typeof c !== 'object') && String(c ?? '').length <= 10000), 'Invalid SAP cell')
    }
    return { name: table.table_key, rows: [table.columns, ...table.rows].map((cells, i) => ({ row: i + 1, cells })), units: table.units ?? null }
  })
  return { schema_version: 'sap-seismic-sheets/1', origin: 'api', model, imported_at: new Date().toISOString(), sheets }
}

const columnIndex = letters => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
function address(ref) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)
  return m ? [Number(m[2]), columnIndex(m[1]) - 1] : [-1, -1]
}
function mergedIdentifier(sheet, row, column) {
  for (const range of sheet.merged_cells ?? []) {
    const ends = range.split(':')
    if (ends.length !== 2) continue
    const [top, left] = address(ends[0]), [bottom, right] = address(ends[1])
    if (row < top || row > bottom || column < left || column > right) continue
    const anchor = sheet.rows.find(r => r.row === top)
    if (anchor) return { value: anchor.cells[left] ?? '', range, anchor: ends[0] }
  }
  return null
}

export function normalizeBook(book, mappings) {
  // Names come from the file, so use objects without inherited keys.
  const definitions = Object.create(null), cases = Object.create(null), masses = [], reactions = []
  for (const mapping of mappings) {
    if ((mapping.role ?? 'ignore') === 'ignore') continue
    const found = book.sheets.filter(s => s.name === mapping.name)
    need(found.length === 1, 'Mapped sheet not found')
    const sheet = found[0]
    need(['definition', 'mass', 'reactions', 'cases'].includes(mapping.role), 'Unknown sheet role')
    const header = number(mapping.header_row, 'Header row', 0, true)
    for (const row of sheet.rows) {
      if (row.row <= header || row.row === (mapping.units_row ?? null)) continue
      const data = {}, merged = {}
      for (const [field, index] of Object.entries(mapping.columns ?? {})) {
        need(Object.hasOwn(ALIASES, field) && isNumeric(index) && Number(index) >= 0, 'Invalid column map')
        data[field] = String(row.cells[Math.trunc(index)] ?? '').trim()
        // Only textual identity/settings may inherit an explicit merged anchor, never quantities.
        if (data[field] === '' && ['source', 'case', 'case_type', 'element_mass', 'additional_mass', 'from_loads'].includes(field)) {
          const merge = mergedIdentifier(sheet, row.row, Math.trunc(index))
          if (merge) { data[field] = String(merge.value ?? '').trim(); merged[field] = { range: merge.range, anchor: merge.anchor } }
        }
      }
      if (!Object.values(data).some(v => v !== '')) continue
      const provenance = { origin: book.origin, filename: book.filename ?? null, sha256: book.sha256 ?? null, model: book.model ?? null, sheet: sheet.name, row: row.row, imported_at: book.imported_at, original_units: mapping.units ?? null, units_row: mapping.units_row ?? null, api_units: sheet.units ?? null, merged_identifiers: merged }
      const quantity = field => { need(isNumeric(data[field]), `Missing/non-numeric SAP ${field}`); return Number(data[field]) }
      const flag = field => { const v = (data[field] ?? '').toLowerCase(); need(['yes', 'no', 'true', 'false', '1', '0'].includes(v), `SAP ${field} flag missing; map/choose explicit source settings`); return ['yes', 'true', '1'].includes(v) }
      const id = `${sheet.name}:${row.row}`
      if (mapping.role === 'cases') {
        need(!missing(data.case), 'Case definition name required')
        const entry = cases[data.case] ??= { name: data.case, type: 'unknown', patterns: Object.create(null), provenance: [] }
        const typeKey = key(data.case_type), type = Object.hasOwn(CASE_TYPES, typeKey) ? CASE_TYPES[typeKey] : 'unknown'
        if (type !== 'unknown') { need(entry.type === 'unknown' || entry.type === type, 'Conflicting case type metadata'); entry.type = type }
        if (!missing(data.pattern)) { need(!(data.pattern in entry.patterns), 'Duplicate case load-pattern definition'); entry.patterns[data.pattern] = quantity('factor') }
        entry.provenance.push(provenance)
      } else if (mapping.role === 'definition') {
        need(!missing(data.source), 'Mass Source name required')
        const flags = Object.fromEntries(['element_mass', 'additional_mass', 'from_loads'].map(f => [f, mapping[f] === undefined || mapping[f] === null ? flag(f) : Boolean(mapping[f])]))
        const entry = definitions[data.source] ??= { name: data.source, patterns: Object.create(null), flags, provenance: [] }
        need(Object.keys(flags).every(f => entry.flags[f] === flags[f]), 'Inconsistent Mass Source flags')
        if (!missing(data.pattern)) {
          const factor = quantity('factor')
          need(factor >= 0, 'Negative mass-source multiplier requires separate review')
          need(!(data.pattern in entry.patterns), 'Duplicate load-pattern row in Mass Source')
          entry.patterns[data.pattern] = factor
        }
        entry.provenance.push(provenance)
      } else if (mapping.role === 'mass') {
        need(Object.hasOwn(MASS_KG, mapping.units ?? ''), 'Mass unit required: kg, tonne, kN-s2/m, kip-s2/ft, lbm')
        const factor = MASS_KG[mapping.units]
        masses.push({ id, source: data.source ?? '', mass_x_kg: quantity('mass_x') * factor, mass_y_kg: quantity('mass_y') * factor, provenance })
      } else {
        need(Object.hasOwn(FORCE_KN, mapping.units ?? ''), 'Force units required: kN, N, kip, lbf, kgf, tf')
        need(!missing(data.case), 'Output case name required')
        const r = { id, case: data.case, step: data.step ?? '', step_number: data.step_number ?? '', provenance }
        for (const f of ['FX', 'FY', 'FZ']) r[`${f}_kN`] = data[f] ? quantity(f) * FORCE_KN[mapping.units] : null
        reactions.push(r)
      }
    }
  }
  const { sheets, ...provenance } = book
  return { schema_version: 'sap-seismic/1', code_version: code.version, origin: book.origin, provenance, definitions: Object.values(definitions), masses, reactions, cases }
}

// Minimal XLSX reader: stored values only; formulas, macros and links are never evaluated.
export async function unzip(bytes, { part = 12_000_000, all = 40_000_000 } = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  need(end >= 0, 'Invalid XLSX archive')
  const entries = new Map(), count = view.getUint16(end + 10, true)
  need(count <= 2000, 'XLSX uncompressed-size/entry limit exceeded')
  let at = view.getUint32(end + 16, true), total = 0
  for (let i = 0; i < count; i++) {
    need(at + 46 <= bytes.length && view.getUint32(at, true) === 0x02014b50, 'Invalid XLSX archive')
    const nameLength = view.getUint16(at + 28, true), size = view.getUint32(at + 24, true)
    total += size
    need(total <= all, 'XLSX uncompressed-size/entry limit exceeded')
    entries.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)), { method: view.getUint16(at + 10, true), packed: view.getUint32(at + 20, true), size, offset: view.getUint32(at + 42, true) })
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  async function* chunks(name) {
    const e = entries.get(name)
    need(e && e.size <= part, `Missing/oversize XLSX part: ${name}`)
    need(e.offset + 30 <= bytes.length && [0, 8].includes(e.method), 'Invalid XLSX archive')
    const start = e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true)
    const body = bytes.subarray(start, start + e.packed)
    if (e.method === 0) { yield new TextDecoder().decode(body); return }
    const reader = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const decoder = new TextDecoder()
    let length = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) { yield decoder.decode(); return }
      length += value.length
      // The size in the archive header is not trusted.
      if (length > part) { await reader.cancel(); need(false, `Missing/oversize XLSX part: ${name}`) }
      yield decoder.decode(value, { stream: true })
    }
  }
  return { has: name => entries.has(name), chunks, async text(name) { let out = ''; for await (const c of chunks(name)) out += c; return out } }
}

export async function readWorkbook(file) {
  need(file.size <= 10 * 1024 * 1024, 'XLSX file exceeds 10 MB')
  const bytes = new Uint8Array(await file.arrayBuffer()), zip = await unzip(bytes)
  const xml = async name => {
    const source = await zip.text(name)
    need(!/<!DOCTYPE|<!ENTITY/i.test(source), 'XML entities are not permitted')
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    need(!doc.getElementsByTagName('parsererror').length, `Malformed XLSX XML: ${name}`)
    return doc
  }
  const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)]
  const children = (node, tag) => [...node.children].filter(c => c.localName === tag)
  const joined = node => all(node, 't').map(t => t.textContent).join('')
  const strings = zip.has('xl/sharedStrings.xml') ? all(await xml('xl/sharedStrings.xml'), 'si').map(joined) : []
  const targets = new Map()
  for (const r of all(await xml('xl/_rels/workbook.xml.rels'), 'Relationship')) {
    if (r.getAttribute('TargetMode') === 'External') continue
    const target = r.getAttribute('Target') ?? ''
    need(!target.includes('..'), 'Invalid worksheet target')
    targets.set(r.getAttribute('Id'), target.startsWith('/') ? target.replace(/^\/+/, '') : `xl/${target}`)
  }
  const sheets = []
  for (const s of all(await xml('xl/workbook.xml'), 'sheet')) {
    const target = targets.get(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
    if (!target) continue
    const doc = await xml(target), rows = []
    for (const row of all(doc, 'sheetData').flatMap(d => children(d, 'row'))) {
      need(rows.length < 20000, 'Maximum 20000 rows per sheet')
      const cells = []
      for (const cell of children(row, 'c')) {
        const [line, column] = address(cell.getAttribute('r') ?? '')
        need(line > 0, 'Invalid cell address')
        need(column < 100, 'Maximum 100 columns')
        let value = children(cell, 'v')[0]?.textContent ?? ''
        need(!children(cell, 'f').length || value !== '', 'Formula has no cached value; export SAP2000 values, not formulas')
        if (cell.getAttribute('t') === 's') value = strings[Number(value)] ?? ''
        else if (cell.getAttribute('t') === 'inlineStr') value = joined(cell)
        cells[column] = value
      }
      if (cells.length) rows.push({ row: Number(row.getAttribute('r')), cells: Array.from(cells, v => v ?? '') })
    }
    sheets.push({ name: s.getAttribute('name') ?? '', rows, merged_cells: all(doc, 'mergeCell').map(m => m.getAttribute('ref')) })
  }
  need(sheets.length > 0 && sheets.length <= 50, 'XLSX requires 1–50 sheets')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return { schema_version: 'sap-seismic-sheets/1', origin: 'excel', filename: file.name, sha256: Array.from(digest, b => b.toString(16).padStart(2, '0')).join(''), imported_at: new Date().toISOString(), sheets }
}
