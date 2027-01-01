/** State of the SAP2000 design workspace. It outlives the page so that a visit to a connection calculator loses nothing. */
import { markRaw, reactive } from 'vue'
import { calculateHss } from '../../../../standards/aisc360-10-hss'
import { calculateOpen } from '../../../../standards/aisc360-10-open'
import { CALCULATORS } from '../../../../steel-connections/modules/index.mjs'
import * as endPlate from '../connections/end-plate-form.js'
import { makeProject, openProject, readProjects, writeProjects } from '../connections/module-projects.js'
import { connectClient, keepToken, readForces, readSelection, readSnapshot, readToken, sortSelection } from './client.js'
import { blockedReason, codesOf, confirmMethod, hasWind, methodOf, readConfirmed, readWind, saveWind } from './combos.js'
import { DEFAULT_PREFIXES, ROLES, classifyFrames } from './roles.js'
import { endContext, endNeighbours } from './joints.js'
import { defaultModuleSettings, defaultPositions, designMember, prepareMembers, rowsAt, sectionFamily, segmentLayout } from './design.js'
import { EXTENDED, checkForm, endData, fillForm, judge, leftOver, refreshForm, sectionAt, sizeForm } from './fit.js'
import { keepPairing } from './pairing.js'
import { stationBlock } from './ih-design.js'
import { askOpen } from './handoff.js'
import { workedMembers } from './item-report.js'

const DESIGNED = ROLES
const perRole = make => Object.fromEntries(DESIGNED.map(r => [r, make()]))
export const state = reactive({
  token: readToken(), instances: [], pid: null, model: null, inventory: null, combos: null, busy: '', progress: 0, error: null, notice: null,
  prefixes: { ...DEFAULT_PREFIXES }, manual: {}, chosen: {}, method: 'LRFD', code: '7-10', confirmed: {}, wind: '', picked: {},
  positions: perRole(defaultPositions), lengths: perRole(() => ({ Lx: '', Ly: '', Lb: '', Lz: '' })), own: {}, settings: defaultModuleSettings(),
  results: {}, runKey: '', links: {}, offline: false, onlyChosen: false, stage: '', readAt: null, listVersion: 0, item: null,
})
/** Large SAP2000 replies are kept outside Vue's deep reactivity. */
const data = { snapshot: null, dataset: null, items: new Map(), engines: null, list: [] }
const text = value => (Array.isArray(value) ? value : [String(value), String(value)])
const ERRORS = {
  OFFLINE: ['Không kết nối được SAP2000-API trên máy này. Bấm "Mở kết nối SAP2000", giữ cửa sổ connector mở rồi thử lại. Trình duyệt có thể hỏi quyền truy cập mạng nội bộ: chọn Cho phép.', 'SAP2000-API on this PC cannot be reached. Press "Open SAP2000 connection", keep the connector window open and try again. The browser may ask for local network access: choose Allow.'],
  TOKEN: ['Mã kết nối không đúng hoặc đã hết hạn. Mở lại kết nối SAP2000.', 'The connection code is wrong or expired. Open the SAP2000 connection again.'],
  OLD_KIT: ['Bộ kết nối trên máy là bản cũ. Tải bản mới, giải nén đè vào C:\\geek_calculus\\SAP2000-API, chạy install-web-launcher.cmd rồi mở lại kết nối.', 'The connector on this PC is an old version. Download the new one, extract it over C:\\geek_calculus\\SAP2000-API, run install-web-launcher.cmd and open the connection again.'],
  MODEL_CHANGED: ['Model đang mở trong SAP2000 đã đổi. Đọc lại model.', 'The model open in SAP2000 changed. Read the model again.'],
}
async function task(name, work) {
  if (state.busy) return
  state.busy = name; state.progress = 0; state.error = null; state.notice = null
  try { await work(value => { state.progress = value }) } catch (error) { state.error = ERRORS[error.code] ? [...ERRORS[error.code], error.code] : text(error.message); if (error.code === 'TOKEN') { state.token = ''; keepToken('') } } finally { state.busy = '' }
}
const client = () => connectClient(state.token)
export const setToken = value => { state.token = value.trim(); keepToken(state.token) }

export const scan = () => task('scan', async () => {
  const { data: found } = await client()('/instances'); state.instances = found.filter(i => i.available && i.model)
  if (!state.instances.length) throw Error('SAP2000: 0')
  if (!state.instances.some(i => i.pid === state.pid)) state.pid = state.instances[0].pid
})
export const readModel = () => task('model', async progress => {
  const api = client(); const chosen = state.instances.find(i => i.pid === state.pid); const now = await api('/connection'); keepPairing(now.pairing === true)
  await api('/connection', { pid: chosen.pid, dll_path: now.dll_path, expected_model: chosen.model }, 'PUT')
  const model = await api('/model'); const inventory = await api('/frames'); progress(0.5); const combos = await api('/load-combinations')
  const before = state.offline && state.model.filename === model.filename ? { ...working(), links: data.savedLinks ?? working().links } : null
  reset(); state.offline = false; useModel(model, inventory, combos)
  if (before) { keepChoices(before); return }
  // A selection made in SAP2000 before reading is what the user wants to work on.
  if (inventory.selected?.length) pickFrames(inventory.selected)
})
/** A stored read of the same model is read again: its members, combinations and connections stay chosen where the model still has them. */
function keepChoices({ settings, links }) {
  const names = new Set(state.inventory.frames.map(f => f.frame)); const own = o => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => names.has(k)))
  Object.assign(state, { manual: own(settings.manual), own: own(settings.own), chosen: own(settings.chosen), method: settings.method }); classify(); chooseMethod()
  state.picked = Object.fromEntries(state.combos.data.filter(i => settings.picked[i.name] && !why(i)).map(i => [i.name, true])); state.onlyChosen = true; data.savedLinks = links.filter(l => names.has(l.frame))
}
function reset() { Object.assign(data, { snapshot: null, dataset: null, items: new Map(), savedLinks: null }); Object.assign(state, { results: {}, links: {}, own: {}, manual: {}, runKey: '', onlyChosen: false }) }
function useModel(model, inventory, combos) {
  Object.assign(state, { model, inventory: markRaw(inventory), combos: markRaw(combos) })
  state.confirmed = readConfirmed(localStorage, model.model); state.wind = readWind(localStorage, model.model, combos.wind_patterns)
  if (combos.design_method) state.method = combos.design_method
  classify(); pickRecognised(); chooseMethod()
}
export const frames = () => data.list
/** Picks the frames SAP2000 reports as selected, replacing the present choice or adding to it. */
function pickFrames(names, add = false) {
  const { found, left, unknown } = sortSelection(names, data.list, state.inventory.skipped)
  if (found.length) { state.chosen = { ...(add ? state.chosen : {}), ...Object.fromEntries(found.map(f => [f, true])) }; state.onlyChosen = true }
  const parts = [found.length ? [`Đã lấy ${found.length} thanh đang chọn trong SAP2000.`, `Took the ${found.length} frames selected in SAP2000.`] : ['Không có thanh nào đang chọn trong SAP2000 dùng được. Danh sách giữ nguyên.', 'No usable frame is selected in SAP2000. The list is unchanged.']]
  if (left.length) parts.push([`Bỏ qua ${left.length} thanh không có tiết diện đọc được.`, `${left.length} frames without a readable section were left out.`])
  if (unknown.length) parts.push([`${unknown.length} thanh chưa có trong danh sách; bấm "Đọc lại model".`, `${unknown.length} frames are not in the list yet; press "Read the model again".`])
  state.notice = [0, 1].map(k => parts.map(p => p[k]).join(' '))
}
export const pickFromSap = add => task('selection', async () => { pickFrames(await readSelection(client(), state.model), add) })
export function pickRecognised() { state.chosen = Object.fromEntries(data.list.filter(f => f.role !== 'other' && f.direction !== 'SHAPE').map(f => [f.frame, true])); state.onlyChosen = false }
export function classify() { data.list = classifyFrames(state.inventory, state.prefixes, state.manual).map(markRaw); contexts.clear(); state.listVersion++ }
export const setRole = (frame, role) => { state.manual = { ...state.manual, [frame]: role }; classify() }
export const shapeOf = f => sectionFamily(data.snapshot?.sections[f.section] ? data.snapshot.sections : state.inventory.sections, f.section)

// ---- combinations ----
export function chooseMethod() {
  const codes = codesOf(state.combos.data, state.confirmed, state.method); if (codes.length && !codes.includes(state.code)) state.code = codes[0]
  pickAll()
}
export const why = item => blockedReason(item, state)
export function pickAll() { state.picked = Object.fromEntries(state.combos.data.filter(i => !why(i)).map(i => [i.name, true])) }
export function confirmCombo(item, method) { state.confirmed = confirmMethod(localStorage, state.model.model, item, method); chooseMethod() }
export function setWind(period) { state.wind = period; saveWind(localStorage, state.model.model, state.combos.wind_patterns, period); pickAll() }
export const comboMethod = item => methodOf(item, state.confirmed)

// ---- joints ----
const contexts = new Map()
export function contextOf(f, end) {
  const key = f.frame + end
  if (!contexts.has(key)) contexts.set(key, endContext(f, end, data.list, state.inventory.points[end === 'I' ? f.point_i : f.point_j]?.restraint))
  return contexts.get(key)
}
const basesOf = f => ({ I: contextOf(f, 'I').kinds[0].kind === 'base', J: contextOf(f, 'J').kinds[0].kind === 'base' })

// ---- design ----
async function engines() {
  if (data.engines) return data.engines
  const load = name => import(/* @vite-ignore */ new URL(import.meta.env.BASE_URL + name, location.href).href)
  const script = (name, ready) => ready || new Promise((done, fail) => { const s = document.createElement('script'); s.src = import.meta.env.BASE_URL + name; s.onload = done; s.onerror = () => fail(Error(name)); document.head.append(s) })
  await Promise.all([script('aisc360-10-resistance.js', window.Aisc36010Resistance), script('ih-sap-station.js', window.IhSapStation)])
  const block = stationBlock(window.IhSapStation)
  const [handoff, ...parts] = await Promise.all(['sap2000-api/26.2.0/design_handoff.mjs', 'sap-steel-report.mjs', 'sap-component-bridge.mjs', 'aisc360-10-verified-hi.mjs', 'hi-section-properties-core.mjs', 'hi-design-steps.mjs'].map(load))
  return (data.engines = { block, layout: job => segmentLayout(job, block), ih: Object.assign({}, ...parts), handoff, factors: window.Aisc36010Resistance, calculateHss, calculateOpen, load })
}
const numbers = o => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, Number(v)]))
const chosenFrames = () => data.list.filter(f => state.chosen[f.frame])
const pickedCombos = () => state.combos.data.filter(i => state.picked[i.name] && !why(i)).map(i => i.name)
/** Everything a result depends on; a different value marks the results as out of date. */
export const inputKey = () => (state.model ? JSON.stringify([chosenFrames().map(f => [f.frame, f.role]), pickedCombos(), state.method, state.positions, state.lengths, state.own, state.settings]) : '')

export const run = ({ fresh = false } = {}) => task('run', async progress => {
  const targets = chosenFrames(); const combos = pickedCombos()
  if (!targets.length) throw Object.assign(Error('Chưa chọn cấu kiện · No member selected')); if (!combos.length) throw Error('Chưa chọn tổ hợp dùng được · No usable combination selected')
  const e = await engines()
  // Members that share an end are read as well: the connections need their sections and forces.
  const near = targets.flatMap(f => ['I', 'J'].flatMap(end => endNeighbours(f, end, data.list).map(o => o.frame))); const wanted = [...new Set([...targets.map(f => f.frame), ...near])]
  const known = new Set(data.snapshot?.members.map(m => m.frame)); const had = new Set(data.combos)
  if (fresh || !data.dataset || wanted.some(f => !known.has(f)) || combos.some(c => !had.has(c))) {
    if (state.offline) throw Error('File làm việc không có đủ cấu kiện hoặc tổ hợp này; hãy kết nối SAP2000 · The saved file lacks these members or combinations; connect to SAP2000')
    const api = client(); state.stage = 'snapshot'; const snapshot = await readSnapshot(api, state.model, wanted, (a, b) => progress(0.2 * a / b))
    state.stage = 'forces'; const dataset = await readForces(api, state.model, wanted, combos, (a, b) => progress(0.2 + 0.3 * a / b))
    Object.assign(data, { snapshot, dataset, combos })
  }
  state.stage = 'design'; const use = new Set(combos); const dataset = { ...data.dataset, rows: data.dataset.rows.filter(r => use.has(r.output_case)) }
  const items = prepareMembers({ snapshot: data.snapshot, dataset, list: { all: data.list, selected: wanted }, handoff: e.handoff, method: state.method, lengthBase: state.settings.lengthBase, lengths: Object.fromEntries(DESIGNED.map(r => [r, numbers(state.lengths[r])])), own: Object.fromEntries(Object.entries(state.own).map(([k, v]) => [k, numbers(v)])) })
  data.items = new Map(items.map(i => [i.frame, i])); const results = {}
  for (const [n, f] of targets.entries()) {
    const item = data.items.get(f.frame)
    results[f.frame] = markRaw(await designMember(item, { engines: e, method: state.method, positions: state.positions[f.role], bases: basesOf(f), snapshot: data.snapshot, settings: state.settings }))
    progress(0.5 + 0.5 * (n + 1) / targets.length); if (n % 5 === 0) await new Promise(r => setTimeout(r, 0))
  }
  state.results = results; state.runKey = inputKey(); state.readAt = data.dataset.extracted_at
  for (const key of Object.keys(state.links)) refreshLink(key)
  restoreLinks()
})
export const itemOf = frame => data.items.get(frame)
/** Forces of the governing combination, or of `combo`, at the chosen positions of one member. */
export function forcesAt(frame, marks, combo) { const item = data.items.get(frame); return item ? rowsAt({ ...item, cases: item.cases.filter(r => r.output_case === combo) }, marks) : [] }

// ---- connections ----
const layout = job => data.engines.layout(job)
export function endOf(frame, end) { const item = data.items.get(frame); return item ? endData(item, end, contextOf(item, end), data.snapshot, layout) : null }
/** The joined member at this joint: its own end, or the point along it when the joint lies on its span. */
function joined(o) {
  const item = data.items.get(o?.frame); if (!item) return null
  if (o.at !== 'span') return endOf(o.frame, o.at)
  return { item, end: 'span', station: o.x, rows: rowsAt(item, [['end', o.x]]).filter(r => Number.isFinite(r.forces?.P)), section: sectionAt(item, o.x, data.snapshot, layout) }
}
export function judgeEnd(id, frame, end) { const own = endOf(frame, end); return own ? { own, ...judge(id, own, contextOf(own.item, end), joined) } : { ok: false, reason: ['Chưa tính cấu kiện này', 'This member has not been calculated'] } }
const nameOf = (frame, end) => `SAP2000 ${state.model.filename ?? ''} ${frame}-${end}`.replace(/\s+/g, ' ').trim().slice(0, 110)
function record(id, frame, end, fit, form, sized) { return { id, frame, end, form: markRaw(form), result: markRaw(checkForm(id, form)), notes: fit.notes, left: leftOver(id, fit.own), moved: fit.own.moved ? fit.own.station : null, name: nameOf(frame, end), sized } }
/** Sets a connection only when the calculator suits this end; returns the reason otherwise. */
export function setLink(frame, end, id) {
  const key = `${frame}:${end}`; if (!id) { delete state.links[key]; return null }
  const fit = judgeEnd(id, frame, end); if (!fit.ok) return fit.reason
  state.links[key] = record(id, frame, end, fit, sizeForm(id, fillForm(id, fit.own, fit, state.method)), true); return null
}
function refreshLink(key) {
  const link = state.links[key]; const fit = judgeEnd(link.id, link.frame, link.end)
  if (!fit.ok) { delete state.links[key]; state.notice = [`Đã gỡ liên kết tại ${link.frame}-${link.end}: ${fit.reason[0]}`, `Connection removed at ${link.frame}-${link.end}: ${fit.reason[1]}`]; return }
  state.links[key] = record(link.id, link.frame, link.end, fit, refreshForm(link.form, fillForm(link.id, fit.own, fit, state.method)), link.sized)
}
/** Same calculator at the same end of every calculated member with this type and section, each with its own forces. */
export function copyLink(frame, end) {
  const from = data.items.get(frame); const { id } = state.links[`${frame}:${end}`]; let done = 0; let skipped = 0
  for (const f of Object.keys(state.results)) { const item = data.items.get(f); if (f === frame || item.role !== from.role || item.section !== from.section) continue; if (setLink(f, end, id)) skipped++; else done++ }
  state.notice = [`Đã gán cho ${done} cấu kiện khác${skipped ? `; ${skipped} đầu không phù hợp nên bỏ qua` : ''}.`, `Applied to ${done} other members${skipped ? `; ${skipped} unsuitable ends skipped` : ''}.`]
}
/** Hands the form to the calculator page as a saved project. */
export function openLink(key, user) {
  const link = state.links[key]; const savedAt = new Date().toISOString()
  if (link.id === EXTENDED) endPlate.writeProjects(localStorage, user, [endPlate.makeProject({ name: link.name, form: link.form, savedAt }), ...endPlate.readProjects(localStorage, user).filter(r => r.name !== link.name)])
  else { const calculator = CALCULATORS[link.id]; writeProjects(localStorage, user, calculator, [makeProject({ calculator, name: link.name, form: link.form, savedAt }), ...readProjects(localStorage, user, calculator).filter(r => r.name !== link.name)]) }
  askOpen(link.name); link.opened = true
  return link.id === EXTENDED ? 'steel/end-plate' : `steel/connection/${link.id.replaceAll('_', '-')}`
}
/** Takes over what the user saved in the calculator pages. */
export function collectLinks(user) {
  for (const link of Object.values(state.links).filter(k => k.opened)) {
    const project = link.id === EXTENDED ? endPlate.openProject(endPlate.readProjects(localStorage, user).find(r => r.name === link.name)) : openProject(CALCULATORS[link.id], readProjects(localStorage, user, CALCULATORS[link.id]).find(r => r.name === link.name))
    link.opened = false; if (project) { link.form = markRaw(project.form); link.result = markRaw(checkForm(link.id, project.form)) }
  }
}

// ---- report of the governing case ----
/** Frames whose governing case is reported in the I/H document; the other section types have a report in their own calculator. */
export const reportable = names => names.filter(k => state.results[k]?.detail?.kind === 'i')
/** One frame, or a list of frames in one report window. */
export async function showReport(frames, locale) {
  const names = reportable([frames].flat()); if (!names.length) return
  const e = await engines(); const [{ showAiscReport }, core] = await Promise.all([e.load('hi-aisc-report-view.mjs'), e.load('hi-section-properties-core.mjs')])
  const sheets = []
  for (const name of names) {
    const { packet: { input, source }, result } = state.results[name].detail; const geometry = await core.calculateHISectionProperties(input.section, {})
    sheets.push({ label: `${source.frame} · ${source.section} · D/C ${state.results[name].governing.ratio.toFixed(3)}`, input: { ...structuredClone(input), method: state.method }, result, section: geometry.canonical, changes: [], source: { frame: source.frame, section: source.section, case: source.case, station_m: source.station_m, edited: false } })
  }
  await showAiscReport(sheets.length > 1 ? sheets : sheets[0], locale)
}

/** Everything the report of a stored read prints (item-report.js). */
export async function reportSource() {
  const core = await (await engines()).load('hi-section-properties-core.mjs'); const geometry = new Map()
  const members = Object.values(state.results).map(result => { const i = data.items.get(result.frame); return { frame: i.frame, role: i.role, section: i.section, length_m: i.length_m, result } })
  for (const k of workedMembers(members)) geometry.set(k.frame, (await core.calculateHISectionProperties(k.result.detail.packet.input.section, {})).canonical)
  const used = new Set(pickedCombos())
  return { model: state.model.filename ?? 'SAP2000', readAt: state.readAt, method: state.method, code: state.code, wind: state.combos.data.some(c => used.has(c.name) && hasWind(c)) ? state.wind : '', combos: state.combos.data.filter(c => used.has(c.name)), members, links: Object.values(state.links), geometry }
}

// ---- working file ----
const FORMAT = 'geekcalculus-sap2000-workspace'
const KEPT = ['prefixes', 'manual', 'chosen', 'method', 'code', 'picked', 'positions', 'lengths', 'own', 'settings', 'wind', 'confirmed']
export const workingFile = () => JSON.stringify(working())
/** The same file as an object. Large parts are shared with the page: do not change them. */
export function working() {
  return { format: FORMAT, version: 1, model: state.model, inventory: state.inventory, combinations: state.combos, snapshot: data.snapshot, dataset: data.dataset, combos: data.combos ?? [], settings: Object.fromEntries(KEPT.map(k => [k, state[k]])), links: Object.values(state.links).map(({ id, frame, end, form }) => ({ id, frame, end, form })) }
}
const isFile = f => f?.format === FORMAT && f.version === 1 && f.inventory?.frames && f.combinations?.data
export const openFile = content => openWorking(() => JSON.parse(content))
/** Opens a working file, given as an object by `read`. */
export const openWorking = read => task('file', async () => {
  let f; try { f = read() } catch { f = null }
  if (!isFile(f)) throw Error('Không phải file làm việc SAP2000 · Not a SAP2000 working file')
  reset(); useModel(f.model, f.inventory, f.combinations); for (const k of KEPT) if (f.settings?.[k] !== undefined) state[k] = f.settings[k]
  state.settings = { ...defaultModuleSettings(), ...state.settings }
  classify(); Object.assign(data, { snapshot: f.snapshot, dataset: f.dataset, combos: f.combos, savedLinks: f.links ?? [] }); state.offline = true
}).then(() => (state.error || !data.dataset ? null : run()))
/** Connections of an opened file, set again once its members are calculated. */
function restoreLinks() {
  for (const l of data.savedLinks ?? []) {
    // The file can be edited by hand: only known fields of a known calculator are taken over.
    const clean = l.id === EXTENDED ? endPlate.openProject(endPlate.makeProject({ name: 'x', form: l.form, savedAt: '' })) : CALCULATORS[l.id] && openProject(CALCULATORS[l.id], makeProject({ calculator: CALCULATORS[l.id], name: 'x', form: l.form, savedAt: '' })); if (!clean) continue
    const fit = judgeEnd(l.id, l.frame, l.end); if (fit.ok) state.links[`${l.frame}:${l.end}`] = record(l.id, l.frame, l.end, fit, refreshForm(clean.form, fillForm(l.id, fit.own, fit, state.method)), true)
  }
  data.savedLinks = null
}
/** True when the results on the page belong to the present choices. */
export const upToDate = () => Boolean(state.model && state.runKey && inputKey() === state.runKey)
