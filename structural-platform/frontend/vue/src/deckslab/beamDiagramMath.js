import {spanSegments,segmentMoment,segmentShear,spanMoment,spanShear} from './beamSpanSegments.js'
/**
 * Exact section force evaluation for the currently supported uniformly loaded
 * (plus one point load) continuous Euler–Bernoulli beam. M: kN·m per 1m strip; V: kN per 1m strip.
 * At internal supports, bending is continuous but transverse shear jumps.
 */
export function sectionAtGlobalX(analysis, xM, side='left') {
  if (!analysis?.spans?.length) throw Error('Solver result required.')
  const total=analysis.spans.reduce((sum,s)=>sum+s.lengthM,0)
  if(!Number.isFinite(xM)||xM<0||xM>total)throw Error('Station outside beam.')
  let start=0, chosen=analysis.spans.length-1
  for (let i=0;i<analysis.spans.length;i++){
    const end=start+analysis.spans[i].lengthM;
    const onBoundary=Math.abs(xM-end) <= 1e-10 * Math.max(1,total)
    if(xM<end || (onBoundary && side!=='right') || i===analysis.spans.length-1){
      chosen=i;break;
    }
    start=end;
  }
  const s=analysis.spans[chosen],x=Math.max(0,Math.min(s.lengthM,xM-start));
  // At the right end the side beyond a point load applies, at any other point the side before it.
  const moment=spanMoment(s,x),shear=spanShear(s,x,x>=s.lengthM?'right':'left');
  const leftBoundary=chosen>0 && x<=1e-10*Math.max(1,total)
  const rightBoundary=chosen<analysis.spans.length-1 && Math.abs(x-s.lengthM)<=1e-10*Math.max(1,total);
  let shearOther=null,otherSide=null;
  if(leftBoundary){shearOther=analysis.spans[chosen-1].VendKn;otherSide='left'}
  if(rightBoundary){shearOther=analysis.spans[chosen+1].VstartKn;otherSide='right'}
  return {globalXM:xM,localXM:x,spanIndex:chosen,spanNumber:chosen+1,
    MKnM:moment,VKn:shear,NKn:0,
    shearOther,otherSide,
    supportSide:side};
}
export function sampleBeamDiagrams(analysis, samplesPerSpan=64) {
  if(!analysis?.spans?.length || !Number.isInteger(samplesPerSpan) || samplesPerSpan<2)
    throw Error('Invalid diagram input')
  let start=0;
  const spans=analysis.spans.map((span,i)=>{
    const parts=spanSegments(span);
    const at=(part,localXM)=>({xM:start+localXM,localXM,MKnM:segmentMoment(part,localXM),VKn:segmentShear(part,localXM),NKn:0});
    const stations=Array.from({length:samplesPerSpan+1},(_,j)=>span.lengthM*j/samplesPerSpan);
    // Both sides of a point load are drawn, so the shear jump is vertical.
    const points=parts.length===1?stations.map(x=>at(parts[0],x))
      :parts.flatMap(part=>[part.from,...stations.filter(x=>x>part.from&&x<part.to),part.to].map(x=>at(part,x)));
    start+=span.lengthM;
    return {index:i+1,points};
  });
  return {totalLengthM:start,spans,
    maxMomentAbs:Math.max(1e-9,...spans.flatMap(s=>s.points.map(p=>Math.abs(p.MKnM)))),
    maxShearAbs:Math.max(1e-9,...spans.flatMap(s=>s.points.map(p=>Math.abs(p.VKn))))};
}
