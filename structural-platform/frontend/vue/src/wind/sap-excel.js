/** Excel workbook (.xlsx) of the SAP2000 table "Area Loads - Uniform To Frame", laid out to copy rows from line 9. Written here, without a library: plain XML parts in an uncompressed zip. */
import { SAP_COLUMNS, SAP_TABLE, sapRows } from '../../../../standards/wind/sap-loads.mjs'

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
/** Zip archive of { path: text }, stored without compression. */
export function zipText(files) {
  const encoder = new TextEncoder(); const parts = []; const directory = []; let offset = 0
  const record = (size, fields) => { const view = new DataView(new ArrayBuffer(size)); for (const [at, bytes, value] of fields) view[bytes === 2 ? 'setUint16' : 'setUint32'](at, value, true); return new Uint8Array(view.buffer) }
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path); const data = encoder.encode(text); const sum = crc32(data); const common = at => [[at, 2, 20], [at + 2, 2, 0x800], [at + 4, 2, 0], [at + 6, 2, 0], [at + 8, 2, 0x21], [at + 10, 4, sum], [at + 14, 4, data.length], [at + 18, 4, data.length], [at + 22, 2, name.length]]
    parts.push(record(30, [[0, 4, 0x04034b50], ...common(4)]), name, data); directory.push(record(46, [[0, 4, 0x02014b50], [4, 2, 20], ...common(6), [42, 4, offset]]), name); offset += 30 + name.length + data.length
  }
  const size = directory.reduce((s, p) => s + p.length, 0); const count = directory.length / 2
  const all = [...parts, ...directory, record(22, [[0, 4, 0x06054b50], [8, 2, count], [10, 2, count], [12, 4, size], [16, 4, offset]])]; const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of all) { out.set(p, at); at += p.length }
  return out
}

const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const BOLD = 1; const NUMBER = 2
/** Rows of cells: text, number or { v, s } with a style. Missing rows and null cells stay empty. */
function sheetXml(rows, widths) {
  const cell = (c, r, k) => {
    if (c === null || c === undefined || c === '') return ''
    const { v, s = typeof c === 'number' && !Number.isInteger(c) ? NUMBER : 0 } = typeof c === 'object' ? c : { v: c }; const at = `r="${String.fromCharCode(65 + k)}${r + 1}"${s ? ` s="${s}"` : ''}`
    return typeof v === 'number' ? `<c ${at}><v>${v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${Array.from(rows, (row, r) => (row ? `<row r="${r + 1}">${row.map((c, k) => cell(c, r, k)).join('')}</row>` : '')).join('')}</sheetData></worksheet>`
}
export function workbook(sheets) {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'; const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'; const pack = 'http://schemas.openxmlformats.org/package/2006'; const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'; const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zipText({
    '[Content_Types].xml': `${head}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, k) => `<Override PartName="/xl/worksheets/sheet${k + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s, k) => `<sheet name="${escape(s.name)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="${pack}/relationships">${sheets.map((_, k) => `<Relationship Id="rId${k + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(sheets.map((s, k) => [`xl/worksheets/sheet${k + 1}.xml`, sheetXml(s.rows, s.widths)])),
  })
}
/** First sheet: dead and roof live load on lines 3 and 4, the table from line 6, data from line 9. Second sheet: where each area is, and the notes. */
export function sapWorkbook(loads, form, { title, vi }) {
  const m = (a, b) => (vi ? a : b); const say = pair => pair[vi ? 0 : 1].replace(/[_^]\{([^}]*)\}/g, '$1'); const bold = v => ({ v, s: BOLD })
  const rows = [[bold(title)], , [m('- Tĩnh tải mái tiêu chuẩn', '- Roof dead load'), null, null, null, form.D, 'KN/m2'], [m('- Hoạt tải mái tiêu chuẩn', '- Roof live load'), null, null, null, form.Lr, 'KN/m2'], , [bold(`TABLE:  ${SAP_TABLE}`)], SAP_COLUMNS.map(bold), [null, null, null, null, 'KN/m2'], // eslint-disable-line no-sparse-arrays
    ...sapRows(loads, form).map(r => r.map((v, k) => (k === 4 ? { v, s: NUMBER } : v)))]
  return workbook([{ name: SAP_TABLE, rows, widths: [12, 12, 12, 10, 12, 12] }, { name: m('Tên tấm', 'Areas'), widths: [12, 60], rows: [[bold(m('Tấm', 'Area')), bold(m('Vị trí', 'Position'))], ...loads.rows.map(r => [r.area, say(r.name)]), , ...loads.notes.map(n => [say(n)])] }]) // eslint-disable-line no-sparse-arrays
}
