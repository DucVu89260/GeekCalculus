/**
 * One concentrated live load on the composite slab, ANSI/SDI C-2017 §2.4.B.10
 * and §2.4.B.11. P replaces the uniform live load (ASCE 7-16 §4.3, §4.4), the
 * dead load stays on all spans. kN, m, mm, MPa; actions per 1 m of slab width.
 */
import {solveDeckBeam} from './beamAnalysis.js'
import {spanSegments,segmentShear} from './beamSpanSegments.js'
import {deckElasticDeflection} from './sdiServiceLimitStates.js'
import {POINT_POSITIONS} from './loadPatternEnvelope.js'

const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/** The limit 106.8 tc/h of Eqs. 2.4.11 to 2.4.13 is in inches (8.9 ft). */
export const WIDTH_LIMIT_MM=106.8*25.4
/** Eqs. 2.4.10 to 2.4.13, x from the nearest support. */
export function concentratedWidth({b2Mm,toppingMm=0,hcMm,HMm,xMm,LMm,action,continuous}){
 const bm=b2Mm+2*hcMm+2*toppingMm,factor=action==='shear'?1:continuous?4/3:2
 const free=bm+factor*(1-xMm/LMm)*xMm,limit=WIDTH_LIMIT_MM*hcMm/HMm
 return {bm,factor,limit,beMm:Math.min(free,limit)}
}
/**
 * Governing actions of the factored load Pu moved along every span together with
 * the factored dead load, and the deflection from the unfactored load P alone.
 */
export function concentratedActions({spansM,qDeadKnM,PuKn,PKn,EIknM2,...shape}){
 const continuous=spansM.length>1,worst={Mplus:null,Mminus:null,V:null,deflection:null}
 const loads=spansM.map(()=>qDeadKnM),zero=spansM.map(()=>0)
 let offset=0
 spansM.forEach((L,i)=>{
  for(const fraction of POINT_POSITIONS){
   const aM=L*fraction,xMm=Math.min(aM,L-aM)*1000
   const width=action=>concentratedWidth({...shape,xMm,LMm:L*1000,action,continuous})
   const keep=(key,value,extra)=>{if(!worst[key]||value>worst[key].value)worst[key]={value,span:i+1,fraction,xM:offset+aM,xMm,LMm:L*1000,...extra}}
   const bending=width('bending'),shear=width('shear')
   const solve=(P,w)=>solveDeckBeam({spansM,loadsKnM:w,pointLoad:{span:i+1,PKn:P,aM}})
   const m=solve(PuKn*1000/bending.beMm,loads),v=solve(PuKn*1000/shear.beMm,loads)
   keep('Mplus',Math.max(0,m.MmaxKnM),bending)
   keep('Mminus',Math.max(0,-m.MminKnM),bending)
   // Both sides of the load, so a load just beside a support counts in full.
   keep('V',Math.max(...v.spans.flatMap(s=>spanSegments(s).flatMap(q=>[q.from,q.to].map(x=>Math.abs(segmentShear(q,x)))))),shear)
   if(pos(EIknM2)){
    const list=deckElasticDeflection({analysis:solve(PKn*1000/bending.beMm,zero),EIknM2}).spans
    for(const s of list){
     const share=s.peakMm/(s.L*1000)
     if(!worst.deflection||share>worst.deflection.share)worst.deflection={share,value:s.peakMm,deflectedSpan:s.span,deflectedLMm:s.L*1000,span:i+1,fraction,xM:offset+aM,xMm,LMm:L*1000,...bending}
    }
   }
  }
  offset+=L
 })
 return worst
}
/** Weak-axis moment of the concrete above the deck, Eqs. 2.4.14 and 2.4.15b, load at midspan (largest be). */
export function weakAxisMoment({spansM,PuKn,b3Mm,...shape}){
 return spansM.map((L,i)=>{
  const LMm=L*1000,width=concentratedWidth({...shape,xMm:LMm/2,LMm,action:'bending',continuous:spansM.length>1})
  const WMm=Math.min(LMm/2+b3Mm,LMm)
  return {span:i+1,LMm,...width,WMm,MwaKnM:PuKn*width.beMm/(15*WMm)}
 }).reduce((a,b)=>b.MwaKnM>a.MwaKnM?b:a)
}
/** ACI 318-19 flexure of a rectangular strip 1 m wide. */
export function toppingFlexure({AsMm2M,fyMPa,fcMPa,dMm,EsMPa=200000}){
 if(![AsMm2M,fyMPa,fcMPa,dMm].every(pos))return null
 const aMm=AsMm2M*fyMPa/(.85*fcMPa*1000),beta1=Math.max(.65,.85-.05*Math.max(0,fcMPa-28)/7),cMm=aMm/beta1
 const epsilonT=.003*(dMm-cMm)/cMm,limit=fyMPa/EsMPa+.003
 if(dMm<=aMm/2)return null
 const phi=Math.min(.9,.65+.25*Math.max(0,epsilonT-fyMPa/EsMPa)/.003) // ACI 318-19 Table 21.2.2
 return {aMm,beta1,cMm,epsilonT,limit,tensionControlled:epsilonT>=limit,phi,phiMnKnM:phi*AsMm2M*fyMPa*(dMm-aMm/2)/1e6}
}
/** Eq. 2.4.9b with the critical section hc/2 outside the loaded area. */
export function punchingStrength({b2Mm,b3Mm,hcMm,fcMPa,phi=.75}){
 const boMm=2*(b2Mm+hcMm)+2*(b3Mm+hcMm),betaC=Math.max(b2Mm,b3Mm)/Math.min(b2Mm,b3Mm)
 const factor=Math.min(.043*(2+4/betaC),.332)
 return {boMm,betaC,factor,phi,VprKn:phi*factor*Math.sqrt(fcMPa)*boMm*hcMm/1000}
}
