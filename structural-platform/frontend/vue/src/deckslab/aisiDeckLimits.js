import {webFlatWidthMm} from './sdiEmbossmentFactor.js'
/**
 * AISI S100-16 (2020) conditions that follow from the deck shape itself.
 * - Table B4.1-1, Effective Width Method: w/t <= 500 (stiffeners disregarded, at most 4),
 *   h/t < 200, R/t <= 10, Fy < 552 MPa.
 * - F2: a sheet with many webs, bent about its flat axis, does not buckle
 *   laterally, so Fn = Fy and Mne = My.
 * - F4: covers compression flanges with edge stiffeners. Every flange of the
 *   modelled deck is connected to a web on both sides, so F4 does not apply.
 */
export function aisiDeckLimits(profile,geometry){
 const t=geometry.designThicknessMm,R=Number(profile.insideRadiusMm)
 const wt=Math.max(...[...geometry.flanges.top,...geometry.flanges.bottom].map(f=>f.widthMm))/t,ht=webFlatWidthMm(profile,geometry)/t,rt=R/t,Fy=Number(profile.steelFyMPa)
 return {wt,ht,rt,Fy,hasRadius:Number.isFinite(R)&&profile.insideRadiusMm!==null,
  b4Ok:wt<=500&&ht<200&&!(rt>10)&&Fy<552}
}
