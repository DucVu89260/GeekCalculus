/** Every wind calculator, in menu order. `editions` of a calculator lists the editions of ASCE 7 it covers. */
import { claddingHigh, claddingLow, claddingLowSimplified, claddingOpen, claddingTable } from './cladding.mjs'
import { directional } from './directional.mjs'
import { directionalSimplified } from './directional-simplified.mjs'
import { envelopeFull, envelopeSimplified } from './low-rise.mjs'
import { attachedSign, chimney, openSign, rooftop, solidSign, tower } from './other-structures.mjs'
import { arched, dome, freeRoof } from './roofs.mjs'
import { siteParameters } from './site.mjs'
export const GROUPS = [
  ['envelope', 'Nhà thấp tầng, phương pháp đường bao (Chương 28)', 'Low-rise buildings, envelope procedure (Chapter 28)'],
  ['directional', 'Nhà mọi chiều cao, phương pháp theo hướng gió (Chương 27)', 'Buildings of all heights, directional procedure (Chapter 27)'],
  ['other', 'Kết cấu khác và thiết bị trên mái (Chương 29)', 'Other structures and rooftop equipment (Chapter 29)'],
  ['cladding', 'Cấu kiện và bao che (Chương 30)', 'Components and cladding (Chapter 30)'],
  ['site', 'Thông số gió chung (Chương 26)', 'General wind parameters (Chapter 26)'],
]
export const CALCULATORS = Object.fromEntries([envelopeFull, envelopeSimplified, directional, directionalSimplified, dome, arched, freeRoof, solidSign, attachedSign, chimney, openSign, tower, rooftop, claddingLow, claddingLowSimplified, claddingHigh, claddingTable, claddingOpen, siteParameters].map(c => [c.id, c]))
export { EDITIONS, EXPOSED, compute, defaults, fieldsOf, forEdition, missingFields, switchEdition, toInput, visible } from './core.mjs'
export { SAP_NONE, SAP_TABLE, hasSapLoads, sapDefaults, sapForm, sapLoads, sapRows, sapText, sapZones } from './sap-loads.mjs'
export { sapModels, sapTotals } from './sap-models.mjs'
export { translate } from './editions.mjs'
export { MODELS } from './models.mjs'
export { VIEW, render } from './scene.mjs'
