/**
 * Data behind the confirmations of Section 06.2. A tick stays when this data changes;
 * the page and the report only say that the document has to be checked again.
 */
const PROFILE=['name','pitchMm','topFlatMm','bottomFlatMm','deckDepthMm','nominalThicknessMm','coatingDeductionMm',
 'topStiffenerWidthMm','topStiffenerFaceMm','topStiffenerDepthMm','bottomStiffenerWidthMm','bottomStiffenerFaceMm','bottomStiffenerDepthMm','ribsPerSheet','lapFlatMm','steelFyMPa']
const EMBOSSMENT=['embossmentType','embossmentHeightMm','embossmentL1Mm','embossmentL2Mm','embossmentS1Mm','embossmentS2Mm']
export const CONFIRMATION_GROUPS=Object.freeze(['K','VT','EMBOSSMENT'])
export const isConfirmed=(group,form)=>group==='K'?form.kMethod==='entered'&&form.compositeMethod==='prequalified'&&(form.qualifiedK===true||form.qualifiedProfile===true)
 :group==='VT'?form.compositeMethod==='testedShearBond'&&['testedQualified','testedGeometryMatch','testedMaterialMatch','testedSpanMatch','testedAnchorageMatch'].some(k=>form[k]===true)
 :form.kMethod==='embossment'&&form.compositeMethod==='prequalified'&&form.embossmentAssumed===false
/** One comparable text of the data that the documents of a group cover. */
export function confirmationData(group,{form,profile,spansM}){
 const pick=(o,keys)=>keys.map(k=>o?.[k]??null)
 return JSON.stringify(group==='K'?[pick(profile,PROFILE),form.K]
  :group==='VT'?[pick(profile,[...PROFILE,'slabTotalDepthMm','shearStudDiameterMm','shearStudSpacingMm']),form.testedVtKnPerM,form.fcMPa,spansM??null]
  :[pick(profile,PROFILE),pick(form,EMBOSSMENT)])
}
