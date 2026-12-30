import {sdiConcreteModulus} from './lrfdResistanceFactors.js'
import {crackedSteelTransformedSlabSection} from './crackedCompositeSection.js'
import {solveDeckBeam} from './beamAnalysis.js'
import {deckElasticDeflection} from './sdiServiceLimitStates.js'

const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/**
 * Uncracked and cracked inertia of the composite deck-slab, transformed to
 * steel, per 1 m, ANSI/SDI C-2017 Appendix 5: Iu by Eqs. A5-3/A5-4 with the ribs as
 * rectangles of average width Wr, Icr by A5-1/A5-2, Id = (Iu + Icr)/2 by A5-5.
 */
export function compositeSlabStiffness(geometry,profile,{fcMPa}={}){
 const H=Number(profile?.slabTotalDepthMm),h=Number(profile?.deckDepthMm),p=Number(profile?.pitchMm)
 const wt=Number(profile?.topFlatMm),wb=Number(profile?.bottomFlatMm),Es=Number(profile?.steelModulusMpa)
 const As=geometry?.gross?.areaMm2M,Is=geometry?.gross?.inertiaMm4M,ys=geometry?.gross?.centroidYmm
 if(![H,h,p,wt,wb,Es,As,Is,ys,fcMPa].every(pos)||H<=h)return {status:'INVALID_INPUT'}
 const Ec=sdiConcreteModulus(fcMPa,Number(profile.concreteUnitWeightKnM3)),n=Es/Ec,hc=H-h
 // Per metre, y measured upward from the deck soffit.
 const Wr=(wb+p-wt)/2,ribs=1000*Wr/p
 const parts=[
  {A:1000*hc/n,y:h+hc/2,I:1000*hc**3/12/n},
  {A:h*ribs/n,y:h/2,I:ribs*h**3/12/n},
  {A:As,y:ys,I:Is},
 ]
 const area=parts.reduce((a,x)=>a+x.A,0),yBar=parts.reduce((a,x)=>a+x.A*x.y,0)/area
 const Iu=parts.reduce((a,x)=>a+x.I+x.A*(x.y-yBar)**2,0)
 const cr=crackedSteelTransformedSlabSection({steelAreaPerWidth:As,fullSteelInertiaPerWidth:Is,
  stripWidth:1000,deckCentroidDepth:H-ys,concreteCover:hc,steelModulus:Es,concreteModulus:Ec})
 if(cr.status!=='COMPUTED')return {status:'NOT_APPLICABLE',reason:cr.reason}
 const Icr=cr.crackedInertiaTransformedToSteel,Id=(Iu+Icr)/2
 return {status:'COMPUTED',Es,Ec,n,WrMm:Wr,yccMm:cr.neutralAxisFromTop,yuFromTopMm:H-yBar,
  IuMm4M:Iu,IcrMm4M:Icr,IdMm4M:Id,EIknM2:Es*Id*1e-9}
}
const peaks=(spansM,loadsKnM,EIknM2)=>deckElasticDeflection({
 analysis:solveDeckBeam({spansM,loadsKnM}),EIknM2}).spans.map(s=>s.peakMm)
/** Peak deflection of each span, same uniform load on all spans (mm). */
export const uniformDeflections=(spansM,qKnM,EIknM2)=>peaks(spansM,spansM.map(()=>qKnM),EIknM2)
/** Peak deflection of each span over every ON/OFF live-load pattern (mm). */
export function patternedDeflections(spansM,qKnM,EIknM2){
 const worst=spansM.map(()=>0)
 for(let mask=1;mask<1<<spansM.length;mask++)
  peaks(spansM,spansM.map((_,i)=>mask&(1<<i)?qKnM:0),EIknM2).forEach((v,i)=>{worst[i]=Math.max(worst[i],v)})
 return worst
}
