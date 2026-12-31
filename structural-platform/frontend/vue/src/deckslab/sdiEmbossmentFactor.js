/**
 * Embossment factor K of ANSI/SDI C-2017 Appendix 2, Eqs. A2-1 to A2-4 and
 * A2-10 to A2-14, from the embossment dimensions of the deck drawing.
 * Lengths are entered in mm; Eqs. A2-12 and A2-13 are inch equations.
 *
 * Type 1: inclined, chevron or curved embossments (length le, spacing S).
 * Type 2: two rows of longitudinal embossments (lengths l1 and l2, spacing S).
 * Type 3: transverse and longitudinal embossments; l1Sum and l2Sum are the
 *         total lengths found within the repeats S1 and S2.
 */
const IN=25.4,pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
export const EMBOSSMENT_HEIGHT_MM=Object.freeze({min:.89,max:2.67})
/**
 * Embossment preset. Vietnamese suppliers publish the profile and show separate
 * inclined embossments on the webs, but no embossment dimensions. These are
 * assumed values: type 1 at the Table A2-1 minimum for the deck depth (ps 12 up
 * to 51 mm, 18 up to 77 mm), with a height at which K1 is at its 1.55 cap (smallest K of type 1). They stay
 * marked as assumed until the engineer confirms the supplier drawing.
 */
export const embossmentPreset=deckDepthMm=>({embossmentType:1,embossmentHeightMm:1.5,embossmentL1Mm:35*(minimumEmbossmentFactor(1,deckDepthMm)??18)/12,embossmentL2Mm:20,
 embossmentS1Mm:35,embossmentS2Mm:40,embossmentAssumed:true})
/** Table A2-1 at nominal deck depths of 1.5, 2 and 3 in. */
const MIN_PS={1:[5.5,12,18],2:[5.5,8.5,8.5],3:[5.5,10,12]}
/** Depths between two table lines take the deeper line; 1 mm covers metric nominal depths. */
export const minimumEmbossmentFactor=(type,deckDepthMm)=>{
 const i=[1.5,2,3].findIndex(d=>deckDepthMm<=d*IN+1)
 return i<0?null:MIN_PS[type]?.[i]??null
}
/** Flat width of the web between the bend tangent points. */
export function webFlatWidthMm(profile,geometry){
 const slant=geometry.webLengthMm,angle=geometry.webAngleDeg*Math.PI/180
 const R=Number(profile.insideRadiusMm)
 return slant-2*((Number.isFinite(R)?R:0)+geometry.designThicknessMm/2)*Math.tan(angle/2)
}
/**
 * Smallest K that Eqs. A2-10 to A2-14 give for this deck with any permitted
 * embossment. K1 is largest at the least height, and K1 of type 3 lies between
 * those of types 1 and 2. Used while the embossment data is missing.
 */
export function minimumEmbossmentK(profile,geometry){
 const Dw=webFlatWidthMm(profile,geometry),t=geometry.designThicknessMm,ph=EMBOSSMENT_HEIGHT_MM.min
 if(!pos(Dw)||!pos(t))return null
 const K11=1.55,K12=15*(t/IN)/((Dw/IN)*Math.sqrt(ph/IN)),K1=Math.max(K11,K12),K3=1.4
 return {status:'MINIMUM',ph,Dw,t,K11,K12,K1,K3,K:Math.min(1,K3/K1)}
}
export function sdiEmbossmentFactor(profile,geometry,input={}){
 const type=Number(input.embossmentType),ph=input.embossmentHeightMm
 const {embossmentL1Mm:l1,embossmentL2Mm:l2,embossmentS1Mm:s1,embossmentS2Mm:s2}=input
 const needed=type===1?[l1,s1]:type===2?[l1,l2,s1]:type===3?[l1,l2,s1,s2]:[NaN]
 if(!geometry||![ph,...needed].every(pos))return {status:'INPUT_REQUIRED',reasonCode:'EMBOSSMENT_INPUT'}
 const Dw=webFlatWidthMm(profile,geometry),t=geometry.designThicknessMm
 if(!pos(Dw))return {status:'INPUT_REQUIRED',reasonCode:'EMBOSSMENT_INPUT'}
 const ps1=type===2?null:12*l1/s1,ps2=type===1?null:type===2?12*(l1+l2)/s1:12*l2/s2
 const ps=(ps1??0)+(ps2??0),psMin=minimumEmbossmentFactor(type,Number(profile.deckDepthMm))
 const K11=Math.min(1.55,.07*Math.sqrt(Dw/IN)/(ph/IN)),K12=15*(t/IN)/((Dw/IN)*Math.sqrt(ph/IN))
 const K1=type===1?K11:type===2?K12:(K11*ps1+K12*ps2)/ps,K3=1.4
 const data={type,ph,Dw,t,l1,l2,s1,s2,ps1,ps2,ps,psMin,K11,K12,K1,K3,K:Math.min(1,K3/K1)}
 if(ph<EMBOSSMENT_HEIGHT_MM.min||ph>EMBOSSMENT_HEIGHT_MM.max)return {status:'OUTSIDE_LIMITS',reasonCode:'EMBOSSMENT_HEIGHT',...data}
 if(psMin===null||ps<psMin)return {status:'OUTSIDE_LIMITS',reasonCode:'EMBOSSMENT_FACTOR',...data}
 return {status:'COMPUTED',...data}
}
export const H50W1000_EMBOSSMENT=Object.freeze(embossmentPreset(50))
