// Explicit section-local interaction; never combine nonconcurrent envelope peaks.
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function aisiConstructionInteraction({envelope,momentPlusAvailable,momentMinusAvailable,shearAvailable,globalFlexureVerified=false,localFlexureVerified=false,distortionalVerified=false,shearVerified=false,unreinforcedWeb=true}={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!=='construction')return {status:'NOT_AVAILABLE'};
 if(![momentPlusAvailable,momentMinusAvailable,shearAvailable].every(pos)||![globalFlexureVerified,localFlexureVerified,distortionalVerified,shearVerified].every(Boolean))
  return {status:'REVIEW_REQUIRED',reason:'AISI F2/F3/F4 global, local and distortional flexure plus G2 shear must be qualified before H2 interaction.'};
 if(!unreinforcedWeb)return {status:'REVIEW_REQUIRED',reason:'Stiffened webs require AISI H2-2 conditional branch and G4 qualification.'};
 let governing=null;
 for(const c of envelope.cases)for(const s of c.solution.spans){
  const L=s.lengthM,w=s.uniformLoadKnM,V0=s.VstartKn,M0=s.MstartKnM;
  const M=x=>M0+V0*x-w*x*x/2,V=x=>V0-w*x;
  // H2 interaction can peak between stations; dense adaptive station search plus bisection.
  // On any sign-defined interval, stationary point of M²/Ma²+V²/Va²
  // solves M*V/Ma² - w*V/Va² = 0 -> V*(M/Ma²-w/Va²) = 0.
  const xs=[0,L];
  if(w>0){
   const vroot=V0/w;if(vroot>0&&vroot<L)xs.push(vroot);
   for(const Ma of [momentPlusAvailable,momentMinusAvailable]){
    const target=w*Ma*Ma/(shearAvailable*shearAvailable);
    // M(x)=target quadratic
    const disc=V0*V0-2*w*(target-M0);
    if(disc>=0)for(const x of [(V0-Math.sqrt(disc))/w,(V0+Math.sqrt(disc))/w])
      if(x>0&&x<L)xs.push(x);
   }
   const root=V0/w;
   if(root>0&&root<L)xs.push(root);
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
export function aisiMomentWebCripplingInteraction({reactionEnvelope,sectionMomentAtSupports,webCripplingAvailable,flexureAvailable,connectionExceptionVerified=false}={}){
 if(!reactionEnvelope?.supports)return {status:'REVIEW_REQUIRED',reason:'Support reaction envelope and same-combination support moments are required.'};
 if(connectionExceptionVerified)return {status:'REVIEW_REQUIRED',reason:'AISI H3 interior-support exception requires engineering verification of compression-edge restraint and web spacing; not automatically waived.'};
 if(!pos(webCripplingAvailable)||!pos(flexureAvailable)||!sectionMomentAtSupports)
  return {status:'REVIEW_REQUIRED',reason:'Provide verified G5 web crippling, F3 locally braced flexure and concurrent P/M at each support.'};
 return {status:'REVIEW_REQUIRED',reason:'AISI H3 multiweb deck-specific applicability/exception cannot be inferred from generic G5 multiweb coefficients. Check contact and bracing details; individual P and M checks remain mandatory.'};
}
