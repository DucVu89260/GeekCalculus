/**
 * AISI S100-16 (2020) conditions that follow from the deck shape itself.
 * - Table B4.1-1, Effective Width Method: w/t <= 500, h/t < 200, R/t <= 10, Fy < 552 MPa.
 * - F2: a sheet with many webs, bent about its flat axis, does not buckle
 *   laterally, so Fn = Fy and Mne = My.
 * - F4: covers compression flanges with edge stiffeners. Every flange of the
 *   modelled deck is connected to a web on both sides, so F4 does not apply.
 * - H3 exception: interior supports of decks whose adjacent webs, not more
 *   than 254 mm apart, have their compression edges connected by a flange.
 */
export function aisiDeckLimits(profile,geometry){
 const t=geometry.designThicknessMm,R=Number(profile.insideRadiusMm),p=Number(profile.pitchMm)
 const top=Number(profile.topFlatMm),bottom=Number(profile.bottomFlatMm)
 const wt=Math.max(top,bottom)/t,ht=geometry.segments[1].length/t,rt=R/t,Fy=Number(profile.steelFyMPa)
 // The widest distance between adjacent webs, measured over the open side of the rib.
 const webSpacingMm=p-Math.min(top,bottom)
 return {wt,ht,rt,Fy,webSpacingMm,hasRadius:Number.isFinite(R)&&profile.insideRadiusMm!==null,
  b4Ok:wt<=500&&ht<200&&!(rt>10)&&Fy<552,h3Exempt:webSpacingMm<=254}
}
