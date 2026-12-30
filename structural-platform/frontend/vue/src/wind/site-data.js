/** Data kept while the page stays open: site data shared by the wind calculators, and the last input of each calculator per user. */
const SITE = ['V', 'exposure', 'topography', 'Kzt', 'hillH', 'hillL', 'hillX', 'hillSide']
const site = new Map(); const drafts = new Map()
const owner = user => String(user?.id ?? 'local')
const siteOf = user => site.get(owner(user)) ?? {}
export const shareSpeed = (user, v) => site.set(owner(user), { ...siteOf(user), V: Number(v.toFixed(3)) })
export const initialForm = (user, id, defaults) => ({ ...defaults, ...drafts.get(`${owner(user)}/${id}`), ...Object.fromEntries(Object.entries(siteOf(user)).filter(([k]) => k in defaults)) })
export function keepForm(user, id, form) {
  drafts.set(`${owner(user)}/${id}`, { ...form })
  site.set(owner(user), { ...siteOf(user), ...Object.fromEntries(SITE.filter(k => k in form).map(k => [k, form[k]])) })
}
