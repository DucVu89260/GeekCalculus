/**
 * Steel deck profiles in common use in Vietnam. Dimensions are read from the
 * mid-line of the DXF model of each profile (theoretical corners, mm).
 * Suppliers publish the main dimensions; the entries in `assumed` were set by
 * the modeller and must be checked against the roll-formed sheet.
 * Per metre values use coverage / rib count as the pitch: the side-lap valley
 * (two sheet edges) is not as wide as the valleys inside the sheet, and it has
 * no stiffener in the model.
 */
const profile=(id,name,supplier,source,s,assumed)=>{
 const valley=((s.ribs-1)*s.valley+s.lap)/s.ribs,[tw,tf,td]=s.top??[null,null,null],[bw,bf,bd]=s.bottom??[null,null,null]
 return Object.freeze({id,supplier,source,coverageMm:s.coverage,assumed:Object.freeze(assumed),
  shape:Object.freeze({name,pitchMm:s.coverage/s.ribs,topFlatMm:s.crest,bottomFlatMm:valley,deckDepthMm:s.depth,depthReference:'outside',
   insideRadiusMm:2,ribsPerSheet:s.ribs,lapFlatMm:s.lap,
   topStiffenerWidthMm:tw,topStiffenerFaceMm:tf,topStiffenerDepthMm:td,
   bottomStiffenerWidthMm:bw,bottomStiffenerFaceMm:bf,bottomStiffenerDepthMm:bd})})
}
export const DECK_PROFILE_LIBRARY=Object.freeze([
 profile('TL_H50W1000','H50W1000','Trường Lộc','https://sandecktruongloc.vn/san-deck-h50w1000',
  {coverage:1000,ribs:3,crest:148,valley:135,lap:130,depth:50,top:[20,10,7],bottom:[20,10,7]},['WEB','STIFFENER','RADIUS']),
 profile('TL_H50W930','H50W930','Trường Lộc','https://sandecktruongloc.vn/san-deck-h50w930',
  {coverage:930,ribs:4,crest:94,valley:94,lap:104,depth:50,top:[20,8,4],bottom:[20,8,4]},['WEB','LAP','STIFFENER','RADIUS']),
 profile('TL_H75W900','H75W900','Trường Lộc','https://sandecktruongloc.vn/san-deck-h75w900',
  {coverage:900,ribs:3,crest:130,valley:110,lap:110,depth:75,top:[20,10,7],bottom:[20,10,7]},['WEB','STIFFENER','RADIUS']),
 profile('GB_H75W870','H75W870','Gia Bảo','https://giabaoco.com/ton-do-san-song-cao-75mm-kho-huu-dung-870mm/',
  {coverage:870,ribs:3,crest:130,valley:110,lap:110,depth:75,top:[24,10,5],bottom:null},['PITCH','FLATS','WEB','STIFFENER','RADIUS']),
 profile('PROSCO_H50W1000','H50W1000','Prosco','https://prosco.vn/san-deck-h50w1000/',
  {coverage:1000,ribs:3,crest:135,valley:136,lap:136,depth:50,top:null,bottom:null},['RADIUS']),
])
export const deckLibraryProfile=id=>DECK_PROFILE_LIBRARY.find(p=>p.id===id)??null
/** Replaces the shape only. Thickness, material, slab depth and fastening stay as entered. */
export const applyDeckProfile=(current,id)=>{
 const p=deckLibraryProfile(id)
 return p?{...current,...p.shape,libraryId:id}:{...current,libraryId:null}
}
/** True while every shape dimension still equals the library entry. */
export const isLibraryShape=profile=>{
 const p=deckLibraryProfile(profile?.libraryId)
 return Boolean(p)&&Object.entries(p.shape).every(([k,v])=>k==='name'||(typeof v==='number'?Math.abs(Number(profile[k])-v)<1e-6&&profile[k]!==null:profile[k]===v||v===null&&!profile[k]))
}
