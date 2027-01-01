import { sapForm } from '../../../../standards/wind/sap-loads.mjs'
import { vietnamDefaults } from '../../../../standards/wind/vietnam-basis.mjs'

/** Data kept while the page stays open: site data shared by the wind calculators, and the last input of each calculator per user. */
const SITE = ['V', 'exposure', 'topography', 'Kzt', 'hillH', 'hillL', 'hillX', 'hillSide']
const site = new Map(); const drafts = new Map(); const vietnam = new Map()
const owner = user => String(user?.id ?? 'local')
const siteOf = user => site.get(owner(user)) ?? {}
/** A speed sent from the conversion page replaces one taken from a place in Vietnam. */
export const shareSpeed = (user, v) => { site.set(owner(user), { ...siteOf(user), V: Number(v.toFixed(3)) }); keepVietnam(user, { ...initialVietnam(user), on: false }) }
export const initialVietnam = user => ({ ...(vietnam.get(owner(user)) ?? vietnamDefaults()) })
export const keepVietnam = (user, form) => vietnam.set(owner(user), { ...form })
const sap = new Map()
export const initialSap = (user, id) => sapForm(id, sap.get(`${owner(user)}/${id}`))
export const keepSap = (user, id, form) => sap.set(`${owner(user)}/${id}`, { ...form, tops: [...form.tops] })
export const initialForm = (user, id, defaults) => ({ ...defaults, ...drafts.get(`${owner(user)}/${id}`), ...Object.fromEntries(Object.entries(siteOf(user)).filter(([k]) => k in defaults)) })
export function keepForm(user, id, form) {
  drafts.set(`${owner(user)}/${id}`, { ...form })
  site.set(owner(user), { ...siteOf(user), ...Object.fromEntries(SITE.filter(k => k in form).map(k => [k, form[k]])) })
}
