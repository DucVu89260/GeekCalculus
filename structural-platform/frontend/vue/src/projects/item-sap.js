/** The SAP2000 read of the active item, for the connection calculators. */
import { ref } from 'vue'
import { addBook, books, pick, removeBook } from '../sap/force-state.js'
import { bookOfRead } from '../sap/item-read.js'
import { activeItem, latest, listRecords, readRecord } from './records.js'

export const SAP_MODULE = 'steel/sap2000-design'
export const SAP_SLOTS = [['model', ['Model SAP2000', 'SAP2000 model']]]
/** What the calculators show about the stored read: null, or { revision, filename }. */
export const itemBook = ref(null)
let held = '' // book and item that are loaded now
/** Loads the newest read of the active item into the shared force books, and drops the one of another item. */
export async function loadItemBook() {
  const active = activeItem.value; const old = books.value.find(b => b.item)
  const drop = () => { if (old) removeBook(old.filename); held = ''; itemBook.value = null }
  if (!active) { drop(); return }
  const record = latest(await listRecords(active.project, active.item), 'sap', 'model'); if (activeItem.value !== active) return
  if (!record) { drop(); return }
  const key = `${active.item}/${record.id}`; if (held === key && old) return
  const { payload } = await readRecord(active.project, active.item, record.id); if (activeItem.value !== active) return
  drop(); const name = `${record.title} (${record.revision})`; addBook({ ...bookOfRead(payload, name), item: active.item }); held = key; itemBook.value = { revision: record.revision, filename: name }
  const { method, picked } = payload.working.settings; if (['LRFD', 'ASD'].includes(method)) pick(method, Object.keys(picked).filter(k => picked[k]))
}
