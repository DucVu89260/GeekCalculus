/**
 * Temporary shoring during construction. The deck is a continuous beam over the
 * permanent supports (S1, S2, ...) and equally spaced shore lines (T1, T2, ...),
 * all rigid. Shores stay until the concrete reaches 75% of f'c (SDI C-2017 §3.1.A).
 * Removing them transfers the slab weight to the composite slab on the permanent
 * spans. With constant EI this equals the slab weight as a uniform load there:
 * the beam does not deflect at the shores under w plus the shore reactions.
 */
export const SHORE_COUNTS=Object.freeze([1,2])
export const SHORING_DEFAULTS=Object.freeze({count:1,shoreWidthMm:100})
export const SHORE_REMOVAL_STRENGTH_RATIO=.75
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
export function shoringModel({spansM,count=SHORING_DEFAULTS.count,shoreWidthMm=SHORING_DEFAULTS.shoreWidthMm,supportWidthMm}={}){
 if(!Array.isArray(spansM)||!spansM.length||!spansM.every(pos)||!SHORE_COUNTS.includes(count)||!pos(shoreWidthMm))
  throw Error('Check the shore count and the shore bearing width.')
 const segmentsM=[],spanNames=[],supports=[{name:'S1',shore:false,widthMm:supportWidthMm,xM:0}]
 let x=0,shore=0
 spansM.forEach((L,i)=>{
  for(let k=0;k<=count;k++){
   segmentsM.push(L/(count+1));spanNames.push(`${i+1}.${k+1}`)
   supports.push(k<count?{name:'T'+(++shore),shore:true,widthMm:shoreWidthMm,xM:x+L*(k+1)/(count+1)}
    :{name:'S'+(i+2),shore:false,widthMm:supportWidthMm,xM:x+L})
  }
  x+=L
 })
 return {count,shoreWidthMm,spansM:[...spansM],segmentsM,spanNames,supports,supportNames:supports.map(s=>s.name)}
}
