/**
 * ASC Steel Deck published K factors for EXACT embossed floor deck models.
 * Historical reference dataset (IAPMO ER-329 revised 2024-12-23,
 * valid-through date 2026-02-28): a historical benchmark, not proof of
 * present certification/approval for a different profile.
 * No geometries are auto-imported from these rows: manufacturer CAD must
 * establish top/bottom flat widths, bends and embossments separately.
 */
export const K_REFERENCE_SOURCE = 'https://forms.iapmo.org/ues_reports/reports/ER_0329.pdf'
export const K_REFERENCE_VALID_THROUGH = '2026-02-28'
export const ASC_K_REFERENCE_PROFILES=Object.freeze([
 Object.freeze({id:'ASC-2WH-36',name:'2WH-36',manufacturer:'ASC Steel Deck',
  coverageMm:914.4,pitchMm:304.8,depthMm:53.975,embossmentType:'Type 1',
  K:1,sourceSection:'ER-329 General Notes §7(a), Figure 7 / Table 8',
  reference6in20ga:{slabDepthMm:152.4,gauge:20,baseSteelThicknessMm:.0359*25.4,
   FyMPa:50*6.894757293,crackedInertiaIn4PerFt:78.6,phiMnKipInPerFt:82.7,
   sourceTable:'ER-329 Table 11e, page 50'} }),
 Object.freeze({id:'ASC-3WXH-36',name:'3WxH-36',manufacturer:'ASC Steel Deck',
  coverageMm:914.4,pitchMm:304.8,depthMm:76.2,embossmentType:'Type 2',
  K:1,sourceSection:'ER-329 General Notes §7(b), Figure 5 / Table 4'}),
 Object.freeze({id:'ASC-BH-36',name:'BH-36',manufacturer:'ASC Steel Deck',
  coverageMm:914.4,pitchMm:152.4,depthMm:38.1,embossmentType:'Type 1',
  K:1,sourceSection:'ER-329 General Notes §7(c), Figure 9 / Table 12',
  reference6in20ga:{slabDepthMm:152.4,gauge:20,baseSteelThicknessMm:.0359*25.4,
   FyMPa:50*6.894757293,crackedInertiaIn4PerFt:74.9,phiMnKipInPerFt:78.1,
   sourceTable:'ER-329 Table 15e, page 73'} }),
 Object.freeze({id:'ASC-NH-32',name:'NH-32',manufacturer:'ASC Steel Deck',
  coverageMm:812.8,pitchMm:203.2,depthMm:76.2,embossmentType:'Type 2',
  K:1,sourceSection:'ER-329 General Notes §7(d), Figure 11 / Table 16'})
])
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
export const kipInPerFtToKnMPerM=x=>x*0.1129848290276167/0.3048
/**
 * Runs EXACT 150mm slab-thickness geometrical qualification/precheck,
 * plus a strictly separately labelled 152.4mm (6in) catalog benchmark.
 * Never substitutes 6-inch manufacturer phiMn for an exact 150mm design.
 */
export function trial150mmKReference(record,{slabDepthMm=150}={}){
 if(!record||!positive(slabDepthMm)||!positive(record.depthMm)||!positive(record.K))
  return {status:'INVALID_INPUT'};
 const toppingMm=slabDepthMm-record.depthMm;
 const benchmark=record.reference6in20ga||null;
 return {status:toppingMm>=50?'REFERENCE_GEOMETRY_ONLY':'TOPPING_NOT_APPLICABLE',
  profileId:record.id,slabDepthMm,toppingMm,minToppingMm:50,
  referenceK:record.K,embossmentType:record.embossmentType,
  manufacturer:record.manufacturer,
  reference6in:benchmark?{
   slabDepthMm:benchmark.slabDepthMm,
   gauge:benchmark.gauge,baseSteelThicknessMm:benchmark.baseSteelThicknessMm,
   FyMPa:benchmark.FyMPa,
   publishedIcrIn4PerFt:benchmark.crackedInertiaIn4PerFt,
   publishedPhiMnKnMPerM:kipInPerFtToKnMPerM(benchmark.phiMnKipInPerFt),
   publishedPhiMnKipInPerFt:benchmark.phiMnKipInPerFt,
   sourceTable:benchmark.sourceTable
  }:null,
  reason:'K is reported for the exact ASC embossment. Nominal depth/pitch are reference only; lacking CAD-derived flange/web geometry. Published 6in strength is a DIFFERENT slab depth (152.4mm), not approved 150mm capacity.',
  canPopulateCapacity:false,canVerifyCurrentProfile:false};
}
export function matchesPublishedReferenceName(profile,record){
 return String(profile?.name||'').trim().toUpperCase()===record?.name.toUpperCase()
}
