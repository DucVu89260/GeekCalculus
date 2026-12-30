// GitHub Pages has no Laravel, so the seismic page calculates in the browser.
// Imports stay in memory and are gone when the page is reloaded.
import { calculateSeismic } from '../../../standards/asce7-10-seismic.mjs'
import { connectorBook, normalizeBook, previewBook, readWorkbook } from '../../../standards/asce7-10-seismic-import.mjs'

const imports = new Map()
let runs = 0

export async function localSeismicRequest(path, body) {
  if (path === '/calculate') {
    const record = body.import_id ? imports.get(body.import_id) : null
    if (record && !record.dto) throw new Error('Confirm the import mapping before calculation')
    // Snapshot the reactive form so later edits do not change the shown result.
    const result = calculateSeismic(JSON.parse(JSON.stringify(body.input)), record?.dto ?? null)
    result.source_snapshot = record?.dto ?? null
    return { run_id: ++runs, result }
  }
  if (path === '/imports/preview') {
    const book = body instanceof FormData ? await readWorkbook(body.get('file')) : connectorBook(body.tables)
    const { sheets, ...provenance } = book, id = imports.size + 1, preview = previewBook(book)
    imports.set(id, { book })
    return { import_id: id, provenance, preview }
  }
  const confirm = path.match(/^\/imports\/(\d+)\/confirm$/), record = confirm && imports.get(Number(confirm[1]))
  if (!record) throw new Error('Not found')
  if (record.dto) throw new Error('Confirmed imports are immutable; upload/read again to remap')
  record.dto = normalizeBook(record.book, body.mappings)
  return { import_id: Number(confirm[1]), dto: record.dto }
}
