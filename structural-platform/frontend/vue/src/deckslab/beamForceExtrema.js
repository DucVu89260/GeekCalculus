import {spanSegments,segmentMoment,segmentShear,segmentZeroShear} from './beamSpanSegments.js'
/**
 * Exact stationary points for uniform-load (and single point-load) Euler-Bernoulli beam results.
 * Span endpoints are checked on both sides of a support; V may jump there.
 * M is sagging-positive; the Vietnamese plotting convention is a VIEW transform only.
 */
export function beamForceExtrema(analysis) {
  if (!analysis?.spans?.length) throw new Error('Valid elastic beam result required')
  const moments=[], shears=[]
  let start=0
  for (let i=0;i<analysis.spans.length;i++){
    const s=analysis.spans[i]
    const L=s.lengthM, q=s.uniformLoadKnM
    if (![L,q,s.MstartKnM,s.VstartKn].every(Number.isFinite) || L<=0 || q<0) throw new Error('Invalid span data')
    const loc=x=>({span:i+1,localXM:x,globalXM:start+x})
    for (const part of spanSegments(s)){
      const zero=segmentZeroShear(part)
      for (const x of zero===null?[part.from,part.to]:[part.from,part.to,zero])
        moments.push({...loc(x),value:segmentMoment(part,x)})
      shears.push({...loc(part.from),side:'right',value:segmentShear(part,part.from)},
        {...loc(part.to),side:'left',value:segmentShear(part,part.to)})
    }
    start+=L
  }
  const max=(points)=>points.reduce((a,b)=>b.value>a.value?b:a)
  const min=(points)=>points.reduce((a,b)=>b.value<a.value?b:a)
  const Mmax=max(moments),Mmin=min(moments),Vmax=max(shears),Vmin=min(shears)
  return {Mmax,Mmin,Vmax,Vmin,Vabs: Math.abs(Vmax.value)>=Math.abs(Vmin.value)?Vmax:Vmin}
}
