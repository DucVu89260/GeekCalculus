import { defaults, forEdition, switchEdition } from '../../../../standards/wind/core.mjs'
import { sapForm } from '../../../../standards/wind/sap-loads.mjs'
import { vietnamDefaults } from '../../../../standards/wind/vietnam-basis.mjs'

/** Data kept while the page stays open: site data shared by the wind calculators, and the last input of each calculator per user. */
const SITE = ['edition', 'ground', 'V', 'exposure', 'topography', 'Kzt', 'hillH', 'hillL', 'hillX', 'hillSide']
const site = new Map(); const drafts = new Map(); const vietnam = new Map()
const owner = user => String(user?.id ?? 'local')
const siteOf = user => site.get(owner(user)) ?? {}
/** Edition chosen on the page that lists the calculators. */
export const shareEdition = (user, edition) => site.set(owner(user), { ...siteOf(user), edition })
export const sharedEdition = user => siteOf(user).edition ?? '7-10'
/** A speed sent from the conversion page, with its edition, replaces one taken from a place in Vietnam. */
export const shareSpeed = (user, v, edition = sharedEdition(user)) => { site.set(owner(user), { ...siteOf(user), edition, V: Number(v.toFixed(3)) }); keepVietnam(user, { ...initialVietnam(user), on: false }) }
export const initialVietnam = user => ({ ...(vietnam.get(owner(user)) ?? vietnamDefaults()) })
export const keepVietnam = (user, form) => vietnam.set(owner(user), { ...form })
const sap = new Map()
export const initialSap = (user, id) => sapForm(id, sap.get(`${owner(user)}/${id}`))
export const keepSap = (user, id, form) => sap.set(`${owner(user)}/${id}`, { ...form, tops: [...form.tops] })
/** Last input of a calculator in the edition shared by all, or ASCE 7-10 where the calculator has no other. */
export function initialForm(user, calculator) {
  const shared = siteOf(user); const draft = drafts.get(`${owner(user)}/${calculator.id}`) ?? defaults(calculator); const edition = calculator.editions.includes(shared.edition) ? shared.edition : draft.edition
  const form = switchEdition(calculator, { ...defaults(forEdition(calculator, draft.edition)), ...draft }, edition)
  return { ...form, ...Object.fromEntries(Object.entries(shared).filter(([k]) => k !== 'edition' && k in form)) }
}
export function keepForm(user, calculator, form) {
  drafts.set(`${owner(user)}/${calculator.id}`, { ...form })
  site.set(owner(user), { ...siteOf(user), ...Object.fromEntries(SITE.filter(k => k in form && (k !== 'edition' || calculator.editions.length > 1)).map(k => [k, form[k]])) })
}
