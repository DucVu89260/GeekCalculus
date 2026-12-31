import {spanSegments,segmentMoment,segmentZeroShear,spanMoment,spanShear} from './beamSpanSegments.js'
/**
 * One-dimensional Euler–Bernoulli continuous beam, v=0 at each vertical support,
 * freely rotating joints, uniform vertical load on each active span and at most
 * one vertical point load (kN per 1 m strip) at distance aM from the left end of its span.
 * One-metre strip: input q (kN/m²) is numerically w (kN/m).
 * Positive M = sagging, positive reactions = upward.
 * All results are elastic demand only, not SDI capacity/design compliance.
 */
/** Six permanent spans, each divided by up to two shore lines. */
export const MAX_BEAM_SPANS=18
function checkLengths(lengths, loads) {
  if (!Array.isArray(lengths) || lengths.length < 1 || lengths.length > MAX_BEAM_SPANS ||
    !lengths.every(L=>Number.isFinite(L) && L>0))
    throw Error('Expected 1–18 positive span lengths (m).')
  if (!Array.isArray(loads) || loads.length !== lengths.length ||
    !loads.every(w=>Number.isFinite(w) && w>=0))
    throw Error('Expected one nonnegative uniform load for each span (kN/m).')
}
function checkPoint(p,lengths){
  if(p&&(!Number.isInteger(p.span)||!(p.span>=1&&p.span<=lengths.length)||
    !Number.isFinite(p.PKn)||p.PKn<0||!Number.isFinite(p.aM)||p.aM<0||p.aM>lengths[p.span-1]))
    throw Error('Invalid point load: span, nonnegative P (kN) and position inside the span required.')
}
function gaussian(A,b) {
  const n=b.length, a=A.map((row,i)=>[...row,b[i]]);
  for(let j=0;j<n;j++) {
    let pivot=j;
    for(let i=j+1;i<n;i++) if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;
    if(Math.abs(a[pivot][j])<1e-14)throw Error('Beam stiffness matrix singular')
    ;[a[j],a[pivot]]=[a[pivot],a[j]];
    const div=a[j][j];
    for(let k=j;k<=n;k++)a[j][k]/=div;
    for(let i=0;i<n;i++)if(i!==j){
      const c=a[i][j];
      for(let k=j;k<=n;k++)a[i][k]-=c*a[j][k];
    }
  }
  return a.map(row=>row[n]);
}
export function solveDeckBeam({spansM, loadsKnM, pointLoad=null, relativeEI=1}) {
  checkLengths(spansM,loadsKnM);
  checkPoint(pointLoad,spansM);
  // Fixed-end moments and left shear of the point load in span i.
  const point=i=>{
    if(!pointLoad||pointLoad.span!==i+1)return {left:0,right:0,shear:0,P:0};
    const P=pointLoad.PKn,a=pointLoad.aM,L=spansM[i],b=L-a;
    return {left:P*a*b*b/(L*L),right:P*a*a*b/(L*L),shear:P*b*b*(3*a+b)/(L**3),P};
  };
  if(!Number.isFinite(relativeEI)||relativeEI<=0)throw Error('EI must be positive.')
  const n=spansM.length, K=Array.from({length:n+1},()=>Array(n+1).fill(0));
  const F=Array(n+1).fill(0);
  for(let i=0;i<n;i++){
    const L=spansM[i],w=loadsKnM[i],k=2*relativeEI/L;
    K[i][i]+=2*k;K[i][i+1]+=k;
    K[i+1][i]+=k;K[i+1][i+1]+=2*k;
    const p=point(i);
    F[i]-=w*L*L/12+p.left;F[i+1]+=w*L*L/12+p.right;
  }
  const rotations=gaussian(K,F);
  const reactions=Array(n+1).fill(0);
  const spans=spansM.map((L,i)=>{
    const w=loadsKnM[i],E=relativeEI,p=point(i);
    const momentLeft=4*E/L*rotations[i]+2*E/L*rotations[i+1]+w*L*L/12+p.left;
    const leftShear=6*E/(L*L)*(rotations[i]+rotations[i+1])+w*L/2+p.shear;
    const rightShear=w*L+p.P-leftShear;
    reactions[i]+=leftShear;reactions[i+1]+=rightShear;
    const M0=-momentLeft;
    const span={index:i+1,lengthM:L,uniformLoadKnM:w,MstartKnM:M0,VstartKn:leftShear,
      get samples(){return Array.from({length:25},(_,j)=>({xM:L*j/24,MKnM:spanMoment(this,L*j/24),VKn:spanShear(this,L*j/24),NKn:0}))}};
    if(p.P>0)span.pointLoad={PKn:p.P,aM:pointLoad.aM};
    const candidates=spanSegments(span).flatMap(s=>[s.from,s.to,segmentZeroShear(s)]
      .filter(x=>x!==null).map(x=>({x,M:segmentMoment(s,x)})));
    const top=candidates.reduce((a,b)=>b.M>a.M?b:a);
    return Object.assign(span,{
      MendKnM:spanMoment(span,L),
      VendKn:-rightShear,
      MmaxKnM:top.M,MminKnM:Math.min(...candidates.map(c=>c.M)),
      // Shear only falls along the span, so its extremes are at the ends.
      VmaxAbsKn:Math.max(Math.abs(leftShear),Math.abs(rightShear)),
      xPositiveExtremeM:p.P>0?top.x:w>0?Math.max(0,Math.min(L,leftShear/w)):0,
    });
  });
  const applied=loadsKnM.reduce((sum,w,i)=>sum+w*spansM[i],0)+(pointLoad?.PKn??0), reacted=reactions.reduce((a,b)=>a+b,0);
  const forceResidual=reacted-applied;
  const moments=spans.flatMap(x=>[x.MmaxKnM,x.MminKnM]);
  return {mode:'solver',method:'Euler-Bernoulli stiffness (uniform loads and one point load, v=0 supports, free rotations)',
    spans,reactionsKn:reactions,NKn:0,
    MmaxKnM:Math.max(...moments),MminKnM:Math.min(...moments),
    VmaxAbsKn:Math.max(...spans.map(x=>x.VmaxAbsKn)),
    equilibrium:{appliedKn:applied,reactionKn:reacted,residualKn:forceResidual},
    status:'PRELIMINARY_ANALYSIS',
    warnings:['N=0 applies only to vertical loads in this 1D model; no axial restraints or horizontal actions.',
      'Shoring removal, partial live-load patterns and support flexibility are outside the model.',
      'Support width is not included; beam nodes are ideal zero-width supports.']};
}
/**
 * Quick-reference coefficients of ANSI/SDI C-2017 Appendix 1, Figures 1 and 2
 * (construction loading diagrams, uniform load part).
 * Applies only to equal spans, uniform loading on all spans, no point/line load.
 * C2, C3 positive moments are envelope coefficients; may exceed full-load stiffness result.
 */
const QUICK = Object.freeze({
  1:{positive:0.125,negative:0,reactionEnd:0.5,reactionInterior:0},
  2:{positive:0.096,negative:0.125,reactionEnd:0.375,reactionInterior:1.25},
  3:{positive:0.094,negative:0.117,reactionEnd:0.4,reactionInterior:1.1},
});
export function quickDeckMoments({spansM,loadsKnM}) {
  checkLengths(spansM,loadsKnM);
  const n=spansM.length;
  if(n>3) return {mode:'quick',status:'NOT_APPLICABLE',reason:'Published SDI appendix coefficient subset only supports 1–3 equal spans.'};
  const L=spansM[0], w=loadsKnM[0];
  if(spansM.some(x=>Math.abs(x-L)>1e-9*Math.max(1,L))||
      loadsKnM.some(x=>Math.abs(x-w)>1e-9*Math.max(1,w)))
    return {mode:'quick',status:'NOT_APPLICABLE',reason:'Quick-reference coefficients require equal spans and identical uniformly distributed loads.'};
  const c=QUICK[n];
  return {mode:'quick',status:'REFERENCE_ONLY',MpositiveKnM:c.positive*w*L*L,
    MnegativeKnM:-c.negative*w*L*L,
    NKn:0,
    approximateEndReactionKn:c.reactionEnd*w*L,
    approximateInteriorReactionKn:c.reactionInterior*w*L,
    VmaxAbsKn:null,
    coefficients:{...c},
    source:'ANSI/SDI C-2017 Appendix 1, Figures 1 and 2: construction load envelopes.',
    warnings:['Reference envelope coefficients may reflect patterned construction loading; do not expect equality to a solver with uniform full loading.',
      'No complete shear envelope/diagram is provided by this quick mode.',
      'Do not use coefficients for 4–6 spans, unequal lengths, distinct per-span loading or service composite slab design.']};
}
