import {aisiDeckEffectiveSection} from './aisiDeckEffectiveWidth.js'
import {DECK_PHI} from './lrfdResistanceFactors.js'
import {crackedSteelTransformedSlabSection} from './crackedCompositeSection.js'
import {solveDeckBeam} from './beamAnalysis.js'
import {deckElasticDeflection} from './sdiServiceLimitStates.js'

const positive=x=>Number.isFinite(x)&&x>0
const review=reason=>({status:'REVIEW_REQUIRED',reason})
// S100-16 F2.1, F3.1 and F4.1, solid ideal trapezoid. Critical
// stresses/moments must come from the actual restraints and buckling modes.
export function memberBending(geometry,profile,bending,{braced,Fcre,Mcrd,f4Exempt}={}){
 const Fy=Number(profile.steelFyMPa),h=Number(profile.deckDepthMm)
 const {centroidYmm:y,inertiaMm4M:I}=geometry?.gross||{}
 if(![Fy,I,y,h-y].every(positive)||(!braced&&!positive(Fcre)))
  return review('Verify continuous restraint or supply Fcre.')
 const S=I/Math.max(y,h-y),My=Fy*S/1e6
 const Fn=braced||Fcre>=2.78*Fy?Fy:Fcre<=.56*Fy?Fcre:
  (10/9)*Fy*(1-10*Fy/(36*Fcre))
 const e=aisiDeckEffectiveSection(geometry,profile,{bending,FyMPa:Fn,
  EMPa:Number(profile.steelModulusMpa??203000),nu:Number(profile.steelPoissonRatio??.3)})
 if(e.status!=='PRELIMINARY_EWM')return review('EWM outside scope or did not converge.')
 const F2=Math.min(My,Fn*I/(bending==='positive'?h-y:y)/1e6),F3=Math.min(F2,Fn*e.effectiveSectionModulusMm3M/1e6)
 if(!f4Exempt&&!positive(Mcrd))return {...review('Supply Mcrd or document F4 exclusion.'),F2,F3,Fn}
 const lambda=f4Exempt?null:Math.sqrt(My/Mcrd)
 if(lambda>5)return review('Distortional slenderness exceeds 5.')
 const r=lambda>.673?1/lambda:null
 const F4=f4Exempt?null:r===null?My:(1-.22*r)*r*My
 const Mn=Math.min(F2,F3,F4??Infinity)
 return {status:'SCREENING_ONLY',Fn,F2,F3,F4,lambda,Mn,mode:Mn===F2?'F2':Mn===F3?'F3':'F4',
  available:DECK_PHI.aisiNonBoxFlexure*Mn}
}

export function slabStiffness(geometry,profile,fc,Ec=4700*Math.sqrt(fc)){
 const {areaMm2M:A,inertiaMm4M:I,centroidYmm:y}=geometry?.gross||{}
 const H=Number(profile.slabTotalDepthMm),t=H-Number(profile.deckDepthMm)
 const d=H-y,E=Number(profile.steelModulusMpa??203000)
 if(![A,I,t,d,E,fc,Ec].every(positive))return review('Check transformed section inputs.')
 const cr=crackedSteelTransformedSlabSection({steelAreaPerWidth:A,fullSteelInertiaPerWidth:I,
  stripWidth:1000,deckCentroidDepth:d,concreteCover:t,steelModulus:E,concreteModulus:Ec})
 if(cr.status!=='COMPUTED')return review(cr.reason)
 // Topping only. Ignore concrete in ribs in both estimates. Steel reference axis.
 const Ac=1000*t*Ec/E,z=(Ac*t/2+A*d)/(A+Ac)
 const Iu=I+A*(d-z)**2+Ac*(t*t/12+(z-t/2)**2)
 const Icr=cr.crackedInertiaTransformedToSteel
 return {Iu,Icr,crackedEI:E*Icr/1e9,meanEI:E*(Icr+Iu)/2e9}
}

// Enumerate all occupancy/placement masks. For constant EI, long-term total
// displacement follows from superposition of immediate and sustained loads.
export function stageSag({spans,EI,fixed,variable,limit,bearing=0,wet=false}){
 if(!Array.isArray(spans)||!spans.length||spans.length>6||!positive(EI)||!positive(limit)||
    ![fixed,variable,bearing].every(x=>Number.isFinite(x)&&x>=0)||
    spans.some(L=>!positive(L)||L*1000<=bearing))return review('Check EI, spans, bearing, load and limit.')
 let governing=null,peak=null
 for(let mask=0;mask<(variable?2**spans.length:1);mask++){
  const loadsKnM=spans.map((_,i)=>fixed+((mask>>i)&1)*variable)
  const analysis=solveDeckBeam({spansM:spans,loadsKnM})
  const result=deckElasticDeflection({analysis,EIknM2:EI,allowableRatio:limit})
  for(const s of result.spans){
   const allowableMm=Math.min(wet?19:Infinity,(s.L*1000-bearing)/limit)
   const item={...s,allowableMm,ratio:s.peakMm/allowableMm,caseId:wet?'ALL':'P'+mask.toString(2).padStart(spans.length,'0').split('').reverse().join('')}
   if(!governing||item.ratio>governing.ratio)governing=item
   if(!peak||item.peakMm>peak.peakMm)peak=item
  }
 }
 return {status:'ELASTIC_ONLY',EI,governing,peak}
}

export function serviceSag({spans,EI,dead,live,liveLimit=360,totalLimit=240,longLimit=240,sustained=0,xi=2}){
 const run=(fixed,variable,limit)=>stageSag({spans,EI,fixed,variable,limit})
 const result={S06:run(0,live,liveLimit),S07:run(dead,live,totalLimit)}
 // ACI 318 additional deflection approximation, rho' = 0 (no credit).
 if([dead,live,sustained,xi].every(x=>Number.isFinite(x)&&x>=0)&&sustained<=1&&xi<=2)
  result.S08=run(dead*(1+xi),live*(1+xi*sustained),longLimit)
 return result
}

// Level pour sensitivity screen. Apply peak extra depth uniformly over
// the loaded bays and repeat. Not a fluid-structure stability analysis.
export function wetSag({spans,EI,bearing,fixed,wetLoad,gamma}){
 const run=extra=>stageSag({spans,EI,bearing,fixed:fixed+wetLoad+extra,variable:0,limit:180,wet:true})
 if(!positive(fixed)||!positive(wetLoad)||!positive(gamma))return {}
 const C09=run(0)
 if(!C09.peak)return {C09}
 let extra=0
 for(let i=1;i<=30;i++){
  const C10=run(extra)
  const next=gamma*C10.peak.peakMm/1000
  if(!Number.isFinite(next))break
  if(Math.abs(next-extra)<1e-6)return {C09,C10:{...C10,extra,iterations:i}}
  extra=next
 }
 return {C09,C10:review('Ponding load did not converge. Check shoring and pour sequence.')}
}
