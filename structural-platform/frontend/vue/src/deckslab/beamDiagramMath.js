/**
 * Exact section force evaluation for the currently supported uniformly loaded,
 * continuous Euler–Bernoulli beam. M: kN·m per 1m strip; V: kN per 1m strip.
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
  const moment=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2;
  const shear=s.VstartKn-s.uniformLoadKnM*x;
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
    const points=Array.from({length:samplesPerSpan+1},(_,j)=>{
      const localXM=span.lengthM*j/samplesPerSpan;
      const globalXM=start+localXM;
      return {xM:globalXM,localXM,
        MKnM:span.MstartKnM+span.VstartKn*localXM-span.uniformLoadKnM*localXM*localXM/2,
        VKn:span.VstartKn-span.uniformLoadKnM*localXM,NKn:0};
    });
    start+=span.lengthM;
    return {index:i+1,points};
  });
  return {totalLengthM:start,spans,
    maxMomentAbs:Math.max(1e-9,...spans.flatMap(s=>s.points.map(p=>Math.abs(p.MKnM)))),
    maxShearAbs:Math.max(1e-9,...spans.flatMap(s=>s.points.map(p=>Math.abs(p.VKn))))};
}
