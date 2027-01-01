/** Loopback SAP2000-API V2 client. The token stays in this tab's session storage and only goes to 127.0.0.1. */
export const CONNECTOR = 'http://127.0.0.1:8010'
export const PREFIX = '/API_IF_SAP26.2.0_V2'; const TOKEN = 'sap2000-v2-connector-token'
export const GROUPS = ['sections', 'materials', 'geometry', 'assignments', 'design_overwrites', 'design_results']
const SNAPSHOT_FRAMES = 200; const FORCE_FRAMES = 1000; const MAX_ROWS = 100000

export class SapClientError extends Error { constructor(code, message) { super(message); this.code = code } }
export const readToken = () => { try { return sessionStorage.getItem(TOKEN) || '' } catch { return '' } }
export const keepToken = value => { try { value ? sessionStorage.setItem(TOKEN, value) : sessionStorage.removeItem(TOKEN) } catch { /* the token then lives only in the page */ } }

export function connectClient(token, { base = CONNECTOR, fetcher = (...a) => fetch(...a) } = {}) {
  return async function api(path, payload, method = payload ? 'POST' : 'GET') {
    let response
    try {
      response = await fetcher(base + PREFIX + path, { method, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) }, body: payload ? JSON.stringify(payload) : undefined })
    } catch { throw new SapClientError('OFFLINE', 'SAP2000-API · 127.0.0.1:8010') }
    if (response.ok) return response.json()
    const detail = await response.json().then(d => (typeof d?.detail === 'string' ? d.detail : ''), () => '')
    throw new SapClientError(response.status === 401 ? 'TOKEN' : response.status === 404 ? 'OLD_KIT' : 'SAP', detail || `HTTP ${response.status}`)
  }
}
export const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

/** Section, material, end and overwrite data of any number of frames as one snapshot. */
export async function readSnapshot(api, model, frames, onProgress = () => {}) {
  let all = null; let done = 0
  for (const part of chunks(frames, SNAPSHOT_FRAMES)) {
    const next = await api('/snapshot', { frames: part, expected_model: model.model, groups: GROUPS })
    if (next.model !== model.model || next.pid !== model.pid) throw new SapClientError('MODEL_CHANGED', next.model)
    if (all) { all.members.push(...next.members); Object.assign(all.sections, next.sections); Object.assign(all.materials, next.materials) } else all = next
    onProgress(done += part.length, frames.length)
  }
  return all
}
/** Frames selected in the SAP2000 window. SAP2000 may answer an empty selection with a failed call. */
export async function readSelection(api, model) {
  let reply
  try { reply = await api('/selection') } catch (error) {
    if (/GetSelected/.test(error.message)) return []
    if (/MODEL_CHANGED/.test(error.message)) error.code = 'MODEL_CHANGED'
    throw error
  }
  if (reply.model !== model.model) throw new SapClientError('MODEL_CHANGED', reply.model)
  return reply.frames
}
/** Sorts the names from SAP2000 into frames of the page's list, frames left out of it and names the page has not read yet. */
export function sortSelection(names, list, skipped = []) {
  const known = new Set(list.map(f => f.frame)); const out = new Set(skipped.map(f => f.frame))
  return { found: names.filter(n => known.has(n)), left: names.filter(n => out.has(n)), unknown: names.filter(n => !known.has(n) && !out.has(n)) }
}
/** Forces at every exported station. Reads fewer frames at a time when SAP2000-API reports too many rows. */
export async function readForces(api, model, frames, combos, onProgress = () => {}) {
  const output_cases = combos.map(name => ({ name, kind: 'combination' })); let all = null; let done = 0
  let size = Math.max(1, Math.min(FORCE_FRAMES, Math.floor(MAX_ROWS / (Math.max(1, combos.length) * 25)))); const queue = [...frames]
  while (queue.length) {
    const part = queue.slice(0, size); let next
    try { next = await api('/frame-forces', { frames: part, output_cases, expected_model: model.model }) } catch (error) {
      if (part.length > 1 && /exceeds 100000 rows/.test(error.message)) { size = Math.max(1, Math.floor(part.length / 2)); continue }
      throw error
    }
    if (next.model !== model.model) throw new SapClientError('MODEL_CHANGED', next.model)
    queue.splice(0, part.length)
    // Record ids restart in every reply; one shared time keeps the merged rows one dataset.
    const from = all?.rows.length ?? 0; const rows = next.rows.map((r, i) => ({ ...r, record_id: String(from + i + 1) }))
    if (all) { for (const r of rows) all.rows.push(r); all.members.push(...(next.members ?? [])); all.missing_results.push(...(next.missing_results ?? [])) } else all = { ...next, rows, missing_results: next.missing_results ?? [], members: next.members ?? [] }
    onProgress(done += part.length, frames.length)
  }
  return all
}
