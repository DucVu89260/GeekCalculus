/** Projects of the browser demo, with the same requests, checks and answers as ProjectController.php. Kept in localStorage. */
import { STATUSES, TYPES, changesOf, checkData, itemSections, projectSections } from '../../../../standards/project/fields.mjs'

const FORMAT = 'geekcalculus-project'
const MAX_ITEMS = 200; const MAX_LOG = 200
const copy = value => JSON.parse(JSON.stringify(value))
const SHAPES = { slot: /^[a-z0-9][a-z0-9_-]{0,79}$/, module: /^[a-z0-9][a-z0-9_/-]{0,79}$/ }
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export function projectRequest({ storage, key, user, method, path, body, page, fail }) {
  // Projects made before items existed have none of the newer values.
  const all = JSON.parse(storage.getItem(key) || '[]').map(row => ({ data: {}, version: 1, items: [], log: [], ...row }))
  const write = () => { try { storage.setItem(key, JSON.stringify(all)) } catch { fail(507, 'The browser storage is full.') } }
  const now = new Date().toISOString(); const newId = () => crypto.randomUUID()
  const rows = all.filter(row => !row.deleted_at && (user.role === 'admin' || row.user_id === user.id))
  const live = project => project.items.filter(item => !item.deleted_at)
  const show = ({ id, name, status, version, created_at, updated_at, data, kind }) => ({ id, name, status, version, created_at, updated_at, data, ...(kind ? { kind } : {}) })
  const full = project => ({ data: copy({ ...show(project), items: live(project).map(show) }) })
  const nameOf = value => (typeof value === 'string' && value.trim() && [...value].length <= 160 ? value.trim() : fail(422, 'Invalid name', { name: ['length'] }))
  const statusOf = (value, old) => (STATUSES.some(s => s[0] === value) || value === old ? value : fail(422, 'Invalid status', { status: ['option'] }))
  const kindOf = value => (TYPES.some(t => t[0] === value) ? value : fail(422, 'Invalid kind', { kind: ['option'] }))
  const dataOf = (value, kind, prefix = 'data') => {
    const { data, errors } = checkData(kind ? itemSections(kind) : projectSections, value)
    if (Object.keys(errors).length) fail(422, 'Invalid data', Object.fromEntries(Object.entries(errors).map(([k, reason]) => [`${prefix}.${k}`, [reason]])))
    return copy(data)
  }
  const log = (project, item, action, subject, changes = {}) => { project.log = [{ id: newId(), item_id: item, action, subject, changes: copy(changes), created_at: now, user_name: user.name || null }, ...project.log].slice(0, MAX_LOG) }
  /** As in ProjectController.php: edits of one row in a row by one user within ten minutes are one entry. */
  const logEdit = (project, item, subject, changes) => {
    const [last] = project.log
    if (!last || last.action !== 'updated' || last.item_id !== item || last.user_name !== (user.name || null) || Date.parse(now) - Date.parse(last.created_at) > 600000) return log(project, item, 'updated', subject, changes)
    const all = { ...last.changes }; for (const [k, [old, value]] of Object.entries(changes)) all[k] = [k in all ? all[k][0] : old, value]
    last.changes = copy(Object.fromEntries(Object.entries(all).filter(([, [a, b]]) => JSON.stringify(a) !== JSON.stringify(b)))); last.subject = subject
    if (!Object.keys(last.changes).length) project.log.shift()
  }
  const save = (project, row, item) => {
    if (body.version !== row.version) fail(409, 'The record was changed by another save. Load it again.')
    const after = { name: 'name' in body ? nameOf(body.name) : row.name, status: 'status' in body ? statusOf(body.status, row.status) : row.status, data: 'data' in body ? dataOf(body.data, row.kind) : row.data }
    const changes = changesOf({ $name: row.name, $status: row.status, ...row.data }, { $name: after.name, $status: after.status, ...after.data })
    if (Object.keys(changes).length) { Object.assign(row, after, { version: row.version + 1, updated_at: now }); project.updated_at = now; logEdit(project, item, row.name, changes); write() }
    return full(project)
  }
  const create = (name, status, data, items) => ({ id: newId(), user_id: user.id, name, status, data, version: 1, created_at: now, updated_at: now, items, log: [] })
  const createItem = (kind, name, status, data) => ({ id: newId(), kind, name, status, data, version: 1, created_at: now, updated_at: now })

  const recordOf = r => {
    if (!isObject(r) || !['wind', 'sap', 'calc', 'report'].includes(r.kind) || Object.entries(SHAPES).some(([k, p]) => typeof r[k] !== 'string' || !p.test(r[k])) || typeof r.title !== 'string' || !r.title.trim() || [...r.title].length > 200 || !isObject(r.meta) || !isObject(r.payload)) fail(422, 'Invalid record', { record: ['type'] })
    return copy({ kind: r.kind, slot: r.slot, module: r.module, title: r.title.trim(), meta: r.meta, payload: r.payload })
  }
  const addRecord = (item, record) => { item.records ??= []; item.records.push({ ...record, id: newId(), revision: 1 + Math.max(0, ...item.records.filter(r => r.kind === record.kind && r.slot === record.slot).map(r => r.revision)), created_at: now, user_name: user.name || null }) }
  const currentRecords = item => (item.records ?? []).filter(r => !r.deleted_at && !item.records.some(k => !k.deleted_at && k.kind === r.kind && k.slot === r.slot && k.revision > r.revision)).map(({ kind, slot, module, title, meta, payload }) => ({ kind, slot, module, title, meta, payload }))

  if (path === '' && method === 'GET') {
    const sorted = rows.sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0))
    return { data: sorted.slice((page - 1) * 50, page * 50).map(row => { const { data, ...rest } = show(row); return { ...rest, code: data.code ?? null, item_count: live(row).length } }), meta: { current_page: page, last_page: Math.max(1, Math.ceil(rows.length / 50)), total: rows.length } }
  }
  if (path === '' && method === 'POST') { const project = create(nameOf(body.name), 'draft', {}, []); log(project, null, 'created', project.name); all.unshift(project); write(); return full(project) }
  if (path === '/import' && method === 'POST') {
    if (body.format !== FORMAT || body.version !== 1 || !isObject(body.project) || !Array.isArray(body.items) || body.items.length > MAX_ITEMS || !body.items.every(isObject)) fail(422, 'Not a project file', { format: ['option'] })
    const items = body.items.map((item, i) => createItem(kindOf(item.kind), nameOf(item.name), statusOf(item.status), dataOf(item.data, item.kind, `items.${i}.data`)))
    body.items.forEach((item, i) => { if (!Array.isArray(item.records ?? [])) fail(422, 'Invalid record', { record: ['type'] }); for (const r of item.records ?? []) addRecord(items[i], recordOf(r)) })
    const project = create(nameOf(body.project.name), statusOf(body.project.status), dataOf(body.project.data, null, 'project.data'), items); log(project, null, 'imported', project.name); all.unshift(project); write(); return full(project)
  }
  const inItem = path.match(/^\/([A-Za-z0-9-]+)\/items\/([A-Za-z0-9-]+)\/records(?:\/([A-Za-z0-9-]+))?$/)
  if (inItem) {
    const project = rows.find(row => String(row.id) === inItem[1]) ?? fail(404, 'Project not found.'); const item = live(project).find(row => row.id === inItem[2]) ?? fail(404, 'Item not found.')
    const list = () => ({ data: copy((item.records ?? []).filter(r => !r.deleted_at).sort((a, b) => (a.kind + a.slot < b.kind + b.slot ? -1 : a.kind + a.slot > b.kind + b.slot ? 1 : b.revision - a.revision)).map(({ payload, ...rest }) => rest)) })
    if (!inItem[3] && method === 'GET') return list()
    if (!inItem[3] && method === 'POST') {
      if (item.kind !== 'steel') fail(422, 'This item holds no calculations.')
      const record = recordOf(body); addRecord(item, record); project.updated_at = now; log(project, item.id, 'stored', `${item.name}: ${record.title}`); write(); return list()
    }
    const record = (item.records ?? []).find(r => r.id === inItem[3] && !r.deleted_at) ?? fail(404, 'Record not found.')
    if (method === 'GET') return { data: copy(record) }
    if (method === 'DELETE') {
      if (record.kind === 'report') fail(422, 'An issued report is kept.')
      // The browser storage is small: the number stays used, the content goes.
      record.deleted_at = now; record.payload = {}; log(project, item.id, 'removed', `${item.name}: ${record.title}, ${record.revision}`); write(); return list()
    }
    fail(405, 'Method not allowed.')
  }
  const match = path.match(/^\/([A-Za-z0-9-]+)(?:\/(items|changes|export)(?:\/([A-Za-z0-9-]+))?)?$/); const project = match && rows.find(row => String(row.id) === match[1])
  if (!project) fail(404, 'Project not found.')
  const [, , part, id] = match
  if (!part) {
    if (method === 'GET') return full(project)
    if (method === 'PATCH') return save(project, project, null)
    if (method === 'DELETE') { project.deleted_at = now; log(project, null, 'deleted', project.name); write(); return { data: null } }
  }
  if (part === 'changes' && method === 'GET') return { data: copy(project.log) }
  if (part === 'export' && method === 'GET') return { data: copy({ format: FORMAT, version: 1, project: { name: project.name, status: project.status, data: project.data }, items: live(project).map(item => ({ name: item.name, status: item.status, kind: item.kind, data: item.data, records: currentRecords(item) })) }) }
  if (part === 'items' && !id && method === 'POST') {
    if (live(project).length >= MAX_ITEMS) fail(422, 'Too many items in one project.')
    const item = createItem(kindOf(body.kind), nameOf(body.name), 'draft', {}); project.items.push(item); project.updated_at = now; log(project, item.id, 'created', item.name); write(); return full(project)
  }
  if (part === 'items' && id) {
    const item = live(project).find(row => row.id === id) ?? fail(404, 'Item not found.')
    if (method === 'PATCH') return save(project, item, item.id)
    if (method === 'DELETE') { item.deleted_at = now; project.updated_at = now; log(project, item.id, 'deleted', item.name); write(); return full(project) }
  }
  return fail(405, 'Method not allowed.')
}
