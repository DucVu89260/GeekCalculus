import {DECK_PHI} from './lrfdResistanceFactors.js'
import {spanSegments} from './beamSpanSegments.js'
// Explicit section-local interaction; never combine nonconcurrent envelope peaks.
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function aisiConstructionInteraction({envelope,momentPlusAvailable,momentMinusAvailable,shearAvailable,globalFlexureVerified=false,localFlexureVerified=false,distortionalVerified=false,shearVerified=false,unreinforcedWeb=true}={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!=='construction')return {status:'NOT_AVAILABLE'};
 if(![momentPlusAvailable,momentMinusAvailable,shearAvailable].every(pos)||![globalFlexureVerified,localFlexureVerified,distortionalVerified,shearVerified].every(Boolean))
  return {status:'REVIEW_REQUIRED',reason:'AISI F2/F3/F4 global, local and distortional flexure plus G2 shear must be qualified before H2 interaction.'};
 if(!unreinforcedWeb)return {status:'REVIEW_REQUIRED',reason:'Stiffened webs require AISI H2-2 conditional branch and G4 qualification.'};
 let governing=null;
 for(const c of envelope.cases)for(const s of c.solution.spans)for(const part of spanSegments(s)){
  const {from,to,w,V0,M0}=part;
  const M=x=>M0+V0*x-w*x*x/2,V=x=>V0-w*x;
  // H2 interaction can peak between stations; dense adaptive station search plus bisection.
  // On any sign-defined interval, stationary point of M²/Ma²+V²/Va²
  // solves M*V/Ma² - w*V/Va² = 0 -> V*(M/Ma²-w/Va²) = 0.
  const xs=[from,to];
  if(w>0){
   const vroot=V0/w;if(vroot>from&&vroot<to)xs.push(vroot);
   for(const Ma of [momentPlusAvailable,momentMinusAvailable]){
    const target=w*Ma*Ma/(shearAvailable*shearAvailable);
    // M(x)=target quadratic
    const disc=V0*V0-2*w*(target-M0);
    if(disc>=0)for(const x of [(V0-Math.sqrt(disc))/w,(V0+Math.sqrt(disc))/w])
      if(x>from&&x<to)xs.push(x);
   }
  }
  for(const x of xs){
   const m=M(x),v=V(x),ma=m>=0?momentPlusAvailable:momentMinusAvailable;
   const ratio=Math.hypot(m/ma,v/shearAvailable);
   if(!governing||ratio>governing.ratio)governing={ratio,MKnM:m,VKn:v,xM:x,span:s.index,comboId:c.comboId,caseId:c.caseId};
  }
 }
 return {status:'SCREENING_ONLY',equation:'AISI S100-16 H2-1, no shear stiffeners',governing,passesNumericalScreen:governing.ratio<=1,finalApproval:false,
 warning:'Verified component strengths required; interaction is concurrent at each section, not envelope Mmax and Vmax combined.'};
}
/**
 * AISI S100-16 H3-1(b) checked per unreinforced independent web.
 * AISI exception for interior deck supports is applied ONLY when explicitly
 * confirmed compression-flange restraint and adjacent web spacing <=254mm.
 * Requires nominal (not factored) strengths per web from verified AISI F3/G5.
 */
export function aisiMomentWebCripplingInteraction({
 envelope,webResistanceBySupport,nominalLocalMomentKnMPerM,
 websPerM,independentUnreinforcedWebsVerified=false,
 interiorCompressionFlangeBraced=false,adjacentWebSpacingMm
}={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!=='construction')
  return {status:'NOT_AVAILABLE'};
 if(!independentUnreinforcedWebsVerified||!pos(nominalLocalMomentKnMPerM)||
  !pos(websPerM)||!Array.isArray(webResistanceBySupport)||
  webResistanceBySupport.length!==envelope.spansM.length+1)
  return {status:'REVIEW_REQUIRED',reason:'AISI H3 requires verified independent unreinforced single webs, nominal F3 local moment, nominal G5 resistance at each support and web count.'};
 const exemptInterior=interiorCompressionFlangeBraced&&pos(adjacentWebSpacingMm)&&adjacentWebSpacingMm<=254;
 const results=[];
 for(let i=0;i<=envelope.spansM.length;i++){
  const web=webResistanceBySupport[i];
  if(!pos(web?.PnPerWebN)||!pos(web?.phi))return {status:'REVIEW_REQUIRED',reason:'Missing qualified nominal G5 support capacity/phi at support '+(i+1)};
  const interior=i>0&&i<envelope.spansM.length;
  let worst=null;
  for(const c of envelope.cases){
   const Pu=Math.max(0,c.solution.reactionsKn[i])/websPerM;
   const Mglobal=i===0?c.solution.spans[0].MstartKnM:
     c.solution.spans[i-1].MendKnM;
   const Mu=Math.abs(Mglobal)/websPerM;
   const Pn=web.PnPerWebN/1000;
   const Mnlo=nominalLocalMomentKnMPerM/websPerM;
   const individualP=Pu/(web.phi*Pn),individualM=Mu/(DECK_PHI.aisiNonBoxFlexure*Mnlo);
   const interaction=(.91*Pu/Pn+Mu/Mnlo)/(1.33*DECK_PHI.aisiNonBoxFlexure);
   const ratio=interior&&exemptInterior?Math.max(individualP,individualM):
     Math.max(individualP,individualM,interaction);
   if(!worst||ratio>worst.ratio)worst={support:i+1,caseId:c.caseId,
     comboId:c.comboId,PuPerWebKn:Pu,MuPerWebKnM:Mu,
     individualP,individualM,interaction,ratio,
     exemptFromH3:interior&&exemptInterior};
  }
  results.push(worst);
 }
 return {status:'SCREENING_ONLY',results,
  governing:results.reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null),
  finalApproval:false,
  warning:'Per-web H3-1 screening applies only after verification of web restraint, connections, actual contact and all component strengths. Interior exception requires explicit flange restraint and web spacing <=254 mm.'};
}
