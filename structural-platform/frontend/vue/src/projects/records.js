/** Results kept with a project item, and the item the calculators work for. The item stays chosen until the browser tab is closed. */
import { ref } from 'vue'
import { request } from '../api'
import { packPayload, unpackPayload } from './payload.js'

export { latest } from './item-basis.js'

const KEY = 'geekcalculus-active-item'
const read = () => { try { const v = JSON.parse(sessionStorage.getItem(KEY)); return v?.project && v?.item ? v : null } catch { return null } }
/** { project, item, slot }: ids of the chosen item, and the place its next result goes to. */
export const activeItem = ref(read())
export function setActiveItem(value) { activeItem.value = value; try { if (value) sessionStorage.setItem(KEY, JSON.stringify(value)); else sessionStorage.removeItem(KEY) } catch { /* kept for this page only */ } }

const base = (project, item) => `/api/v1/projects/${project}/items/${item}/records`
export const listRecords = async (project, item) => (await request(base(project, item))).data
export const readRecord = async (project, item, id) => { const record = (await request(`${base(project, item)}/${id}`)).data; return { ...record, payload: await unpackPayload(record.payload) } }
export const addRecord = async (project, item, record) => (await request(base(project, item), { method: 'POST', body: JSON.stringify({ ...record, payload: await packPayload(record.payload) }) })).data
export const removeRecord = async (project, item, id) => (await request(`${base(project, item)}/${id}`, { method: 'DELETE' })).data
export const readProject = async id => (await request(`/api/v1/projects/${id}`)).data
