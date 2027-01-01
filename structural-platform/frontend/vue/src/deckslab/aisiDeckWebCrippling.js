/**
 * AISI S100-16 (2020) Eq G5-1 / Table G5-5, multi-web deck per web.
 * Source: official AISI S100-16 (2020) with S3-22 table G5-5.
 * Pn computed per solid web, then by web count in 1 m strip.
 *
 * One-flange and two-flange, end and interior, fastened/unfastened.
 * The bearing surface/roll-form geometry and true restraint must be verified.
 */
const coefficients=Object.freeze({
 fastened:{
  EOF:{C:4,CR:.04,CN:.25,Ch:.025,phi:.90,maxR:20},
  IOF:{C:8,CR:.10,CN:.17,Ch:.004,phi:.85,maxR:20},
  ETF:{C:9,CR:.12,CN:.14,Ch:.040,phi:.85,maxR:10},
  ITF:{C:10,CR:.11,CN:.21,Ch:.020,phi:.85,maxR:10},
 },
 unfastened:{
  EOF:{C:3,CR:.04,CN:.29,Ch:.028,phi:.60,maxR:20},
  IOF:{C:8,CR:.10,CN:.17,Ch:.004,phi:.85,maxR:20},
  ETF:{C:6,CR:.16,CN:.15,Ch:.050,phi:.90,maxR:5},
  ITF:{C:17,CR:.10,CN:.10,Ch:.046,phi:.90,maxR:5},
 }
});
/** Eq. G5-1 evaluated outside the table limits: only an upper bound for other models, never a strength by itself. */
export function webCripplingUpperBoundN({tMm:t,FyMPa,webFlatMm,bearingMm,insideRadiusMm,webAngleDeg,loadCase,fastened}){
 const c=coefficients[fastened?'fastened':'unfastened'][loadCase]
 const value=c.C*t*t*FyMPa*Math.sin(webAngleDeg*Math.PI/180)*(1-c.CR*Math.sqrt(insideRadiusMm/t))*(1+c.CN*Math.sqrt(bearingMm/t))*(1-c.Ch*Math.sqrt(webFlatMm/t))
 return value>0?value:null
}
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function aisiDeckWebCrippling({
 tMm,FyMPa,webFlatMm,bearingMm,insideRadiusMm,webAngleDeg,
 pitchMm,loadCase,fastened,fastenerSpacingMm,webCountPerPitch=2,
 connectionVerified=false
}){
 const vals=[tMm,FyMPa,webFlatMm,bearingMm,pitchMm,webAngleDeg];
 if(!vals.every(positive)||!Number.isFinite(insideRadiusMm)||insideRadiusMm<0 ||
  !['EOF','IOF','ETF','ITF'].includes(loadCase)||
  typeof fastened!=='boolean'||!positive(webCountPerPitch))
  return {status:'INVALID_INPUT',reason:'Geometry, one/two-flange case and support fastening required.'};
 if(fastened&&(!connectionVerified||!Number.isFinite(fastenerSpacingMm)||fastenerSpacingMm>460))
  return {status:'REVIEW_REQUIRED',reason:'Support-fastening qualification / fastener spacing ≤460 mm required.'};
 const c=coefficients[fastened?'fastened':'unfastened'][loadCase];
 const rt=insideRadiusMm/tMm,ht=webFlatMm/tMm,nt=bearingMm/tMm,nh=bearingMm/webFlatMm;
 if(bearingMm<19||ht>200||nt>210||nh>3||
   rt>c.maxR||webAngleDeg<45||webAngleDeg>90)
  return {status:'NOT_APPLICABLE',reason:'Outside AISI S100-16 Table G5-5: h/t ≤200, N/t ≤210, N/h ≤3, 45°–90°, N≥19 mm, R/t case limit.'};
 const fR=1-c.CR*Math.sqrt(rt),fN=1+c.CN*Math.sqrt(nt),fh=1-c.Ch*Math.sqrt(ht);
 if(fR<=0||fh<=0)return {status:'NOT_APPLICABLE',reason:'G5-1 coefficient factor nonpositive.'};
 const PnPerWebN=c.C*tMm*tMm*FyMPa*Math.sin(webAngleDeg*Math.PI/180)*fR*fN*fh;
 const websPerM=webCountPerPitch*1000/pitchMm;
 const nominalKnPerM=PnPerWebN*websPerM/1000;
 return {status:'GEOMETRIC_G5_SCREEN',loadCase,fastened,coefficientSet:{...c},
  PnPerWebN,websPerM,nominalKnPerM,availableKnPerM:nominalKnPerM*c.phi,
  limitation:'AISI G5-1 per-web web crippling, check actual support type, contact width, fastening and interaction with bending. Not full deck approval.',
  clauses:['AISI S100-16 §G5 Eq. G5-1','Table G5-5']};
}
/** Support reaction demand from ALL factored stage-combo patterns, per 1 m strip.
 * Web crippling compares support reaction, not simply Vmax in a span.
 */
export function deckSupportReactionEnvelope(comboEnvelope){
 if(comboEnvelope?.status!=='ENVELOPE_ANALYSIS'||!comboEnvelope.cases?.length)
  return {status:'NOT_AVAILABLE'};
 return {status:'COMPUTED',supports:comboEnvelope.spansM.reduce((a,_,i)=>{if(i===0)a.push(null);a.push(null);return a},[]).map((_,i)=>{
  const candidates=comboEnvelope.cases.map(c=>({reactionKn:c.solution.reactionsKn[i],
    comboId:c.comboId,caseId:c.caseId,patternName:c.patternName}));
  const max=candidates.reduce((a,b)=>b.reactionKn>a.reactionKn?b:a);
  return {support:i+1,type:(i===0||i===comboEnvelope.spansM.length)?'END':'INTERIOR',...max};
 })};
}
