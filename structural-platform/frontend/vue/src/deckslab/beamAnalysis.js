/**
 * One-dimensional Euler–Bernoulli continuous beam, v=0 at each vertical support,
 * freely rotating joints, uniform vertical load on each active span.
 * One-metre strip: input q (kN/m²) is numerically w (kN/m).
 * Positive M = sagging, positive reactions = upward.
 * All results are elastic demand only, not SDI capacity/design compliance.
 */
function checkLengths(lengths, loads) {
  if (!Array.isArray(lengths) || lengths.length < 1 || lengths.length > 6 ||
    !lengths.every(L=>Number.isFinite(L) && L>0))
    throw Error('Expected 1–6 positive span lengths (m).')
  if (!Array.isArray(loads) || loads.length !== lengths.length ||
    !loads.every(w=>Number.isFinite(w) && w>=0))
    throw Error('Expected one nonnegative uniform load for each span (kN/m).')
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
export function solveDeckBeam({spansM, loadsKnM, relativeEI=1}) {
  checkLengths(spansM,loadsKnM);
  if(!Number.isFinite(relativeEI)||relativeEI<=0)throw Error('EI must be positive.')
  const n=spansM.length, K=Array.from({length:n+1},()=>Array(n+1).fill(0));
  const F=Array(n+1).fill(0);
  for(let i=0;i<n;i++){
    const L=spansM[i],w=loadsKnM[i],k=2*relativeEI/L;
    K[i][i]+=2*k;K[i][i+1]+=k;
    K[i+1][i]+=k;K[i+1][i+1]+=2*k;
    F[i]-=w*L*L/12;F[i+1]+=w*L*L/12;
  }
  const rotations=gaussian(K,F);
  const reactions=Array(n+1).fill(0);
  const spans=spansM.map((L,i)=>{
    const w=loadsKnM[i],E=relativeEI;
    const momentLeft=4*E/L*rotations[i]+2*E/L*rotations[i+1]+w*L*L/12;
    const momentRight=2*E/L*rotations[i]+4*E/L*rotations[i+1]-w*L*L/12;
    const leftShear=6*E/(L*L)*(rotations[i]+rotations[i+1])+w*L/2;
    const rightShear=w*L-leftShear;
    reactions[i]+=leftShear;reactions[i+1]+=rightShear;
    const M0=-momentLeft;
    const moment=x=>M0+leftShear*x-w*x*x/2;
    const shear=x=>leftShear-w*x;
    const stationary=w>0?Math.max(0,Math.min(L,leftShear/w)):0;
    const ms=[moment(0),moment(L),moment(stationary)];
    const vmax=Math.max(...ms),vmin=Math.min(...ms);
    return {index:i+1,lengthM:L,uniformLoadKnM:w,
      MstartKnM:M0,MendKnM:moment(L),
      VstartKn:leftShear,VendKn:leftShear-w*L,
      MmaxKnM:vmax,MminKnM:vmin,
      VmaxAbsKn:Math.max(Math.abs(leftShear),Math.abs(leftShear-w*L)),
      xPositiveExtremeM:stationary,
      samples:Array.from({length:25},(_,j)=>({xM:L*j/24,MKnM:moment(L*j/24),VKn:shear(L*j/24),NKn:0}))};
  });
  const applied=loadsKnM.reduce((sum,w,i)=>sum+w*spansM[i],0), reacted=reactions.reduce((a,b)=>a+b,0);
  const forceResidual=reacted-applied;
  const moments=spans.flatMap(x=>[x.MmaxKnM,x.MminKnM]);
  return {mode:'solver',method:'Euler-Bernoulli stiffness (uniform loads, v=0 supports, free rotations)',
    spans,reactionsKn:reactions,NKn:0,
    MmaxKnM:Math.max(...moments),MminKnM:Math.min(...moments),
    VmaxAbsKn:Math.max(...spans.map(x=>x.VmaxAbsKn)),
    equilibrium:{appliedKn:applied,reactionKn:reacted,residualKn:forceResidual},
    status:'PRELIMINARY_ANALYSIS',
    warnings:['N=0 applies only to vertical loads in this 1D model; no axial restraints or horizontal actions.',
      'Shoring removal, partial live-load patterns, point/line loads and support flexibility are outside the model.',
      'Support width is not included; beam nodes are ideal zero-width supports.']};
}
/**
 * Quick-reference coefficients based on published SDI/ANSI NC-2010 Appendix 1
 * construction loading diagrams (not certified as FDDM2 or C-2017 coefficients).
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
    source:'ANSI/SDI NC-2010 Appendix 1, Figure 1/2 — construction load envelopes; FDDM2/C-2017 verification pending.',
    warnings:['Reference envelope coefficients may reflect patterned construction loading; do not expect equality to a solver with uniform full loading.',
      'No complete shear envelope/diagram is provided by this quick mode.',
      'Do not use coefficients for 4–6 spans, unequal lengths, distinct per-span loading or service composite slab design.']};
}
