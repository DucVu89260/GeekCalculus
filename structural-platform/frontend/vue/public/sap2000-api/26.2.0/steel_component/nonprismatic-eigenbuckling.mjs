/**
 * GeekCalculus: nonprismatic elastic flexural buckling eigenvalue solver.
 *
 * Euler-Bernoulli beam-column with cubic Hermite displacement interpolation:
 *   K = integral E I(x) B2.T B2 dx
 *   Kg = integral 1 . B1.T B1 dx
 *   [K - Pcr Kg] v = 0.
 *
 * SI input: mm, MPa (N/mm²), kN. Constant compression or explicit continuous
 * piecewise-linear nonnegative reference force Nref(x) (compression positive).
 * Separate major/minor planes; lateral translation restraints at nominated
 * brace points. No coupling, warping/torsion, shear deformation, sign-changing
 * axial force, frame sway or second-order analysis is implied.
 *
 * This solver determines only elastic FLEXURAL eigenvalues. AISC DG25 full
 * compression and beam design additionally require Q, inelastic corrections,
 * flexural-torsional / constrained torsional buckling, bracing and interactions.
 */
const requirePositive=(v,k)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<=0)throw Error(k+' must be a positive finite number');return v};
const requireFinite=(v,k)=>{if(typeof v!=='number'||!Number.isFinite(v))throw Error(k+' must be finite');return v};
const quadrature=[
 [.06943184420297371,.1739274225687269],
 [.33000947820757187,.3260725774312731],
 [.6699905217924281,.3260725774312731],
 [.9305681557970262,.1739274225687269]
];
const roundRange=(v,min,max)=>Math.max(min,Math.min(max,v));
export function symmetricISectionProperties({h_mm,bf_mm,tf_mm,tw_mm}){
 for(const [k,v] of Object.entries({h_mm,bf_mm,tf_mm,tw_mm}))requirePositive(v,k);
 if(h_mm<=2*tf_mm)throw Error('h must be greater than two flange thicknesses');
 const hw=h_mm-2*tf_mm;
 const A=2*bf_mm*tf_mm+tw_mm*hw;
 return {area_mm2:A,
  ix_mm4:bf_mm*tf_mm**3/6+bf_mm*tf_mm*(h_mm-tf_mm)**2/2+tw_mm*hw**3/12,
  iy_mm4:tf_mm*bf_mm**3/6+hw*tw_mm**3/12};
}
function cholesky(A){
 const n=A.length,L=Array.from({length:n},()=>new Float64Array(n));
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let sum=A[i][j];for(let k=0;k<j;k++)sum-=L[i][k]*L[j][k];
  if(i===j){if(!(sum>0)||!Number.isFinite(sum))throw Error('Elastic stiffness is not positive definite; inspect end constraints and geometry');L[i][j]=Math.sqrt(sum)}
  else L[i][j]=sum/L[j][j];
 }return L;
}
function solveCholesky(L,b){
 const n=L.length,y=new Float64Array(n),x=new Float64Array(n);
 for(let i=0;i<n;i++){let sum=b[i];for(let j=0;j<i;j++)sum-=L[i][j]*y[j];y[i]=sum/L[i][i]}
 for(let i=n-1;i>=0;i--){let sum=y[i];for(let j=i+1;j<n;j++)sum-=L[j][i]*x[j];x[i]=sum/L[i][i]}return x;
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const multiply=(M,v)=>M.map(row=>dot(row,v));
function makeMesh(length,brace,steps){
 const points=[...new Set([0,...brace,length])].sort((a,b)=>a-b),x=[0];
 // keep all restraints at exact element boundaries
 const perInterval=points.slice(1).map((end,i)=>Math.max(2,Math.round(steps*(end-points[i])/length)));
 if(perInterval.reduce((s,n)=>s+n,0)>320)throw Error('Mesh exceeds 320 beam elements');
 for(let s=0;s<perInterval.length;s++){const start=points[s],end=points[s+1],n=perInterval[s];for(let j=1;j<=n;j++)x.push(start+(end-start)*j/n);}
 return x;
}
function sectionAt(stations,x){
 if(x<=stations[0].x_mm)return stations[0];
 for(let i=1;i<stations.length;i++)if(x<=stations[i].x_mm+1e-8){
  const a=stations[i-1],b=stations[i],u=roundRange((x-a.x_mm)/(b.x_mm-a.x_mm),0,1);
  return {h_mm:a.h_mm+(b.h_mm-a.h_mm)*u,
   bf_mm:a.bf_mm+(b.bf_mm-a.bf_mm)*u,
   tf_mm:a.tf_mm+(b.tf_mm-a.tf_mm)*u,
   tw_mm:a.tw_mm+(b.tw_mm-a.tw_mm)*u};
 }return stations.at(-1);
}
export function solveNonprismaticElasticBuckling(input){
 if(input?.reference_axial_stations!==undefined)throw Error('Use solveNonprismaticVariableAxialBuckling for reference force profiles');
 return solveFlexural(input,null);
}
// Separate API: no ambiguous Pcr field for a varying load pattern.
export function solveNonprismaticVariableAxialBuckling(input){
 return solveFlexural(input,input?.reference_axial_stations ?? []);
}
function solveFlexural(input,reference){
 const {stations,e_mpa,axis='major',end_i='PINNED',end_j='PINNED',braces_mm=[],elements=48}=input||{};
 requirePositive(e_mpa,'E');
 if(!Array.isArray(stations)||stations.length<2)throw Error('At least two section stations are required');
 const length=stations.at(-1).x_mm;
 requirePositive(length,'L');
 if(stations[0].x_mm!==0)throw Error('First station must be at x=0');
 for(let i=0;i<stations.length;i++){
  const s=stations[i];requireFinite(s.x_mm,'station x');
  if(i&&s.x_mm<=stations[i-1].x_mm)throw Error('Station coordinates must be strictly increasing');
  symmetricISectionProperties(s);
 }
 if(!['major','minor'].includes(axis))throw Error('Axis must be major or minor');
 if(!['PINNED','FIXED','FREE'].includes(end_i)||!['PINNED','FIXED','FREE'].includes(end_j))throw Error('Invalid end restraint');
 if(end_i==='FREE'&&end_j==='FREE')throw Error('At least one end must have translational restraint');
 if(!Number.isInteger(elements)||elements<8||elements>320)throw Error('Elements must be an integer in [8,320]');
 if(!Array.isArray(braces_mm))throw Error('braces_mm must be an array of lateral displacement restraints');
 const braces=[...new Set(braces_mm.map(x=>requireFinite(x,'brace x')))].sort((a,b)=>a-b);
 if(braces.some(x=>x<=0||x>=length))throw Error('Braces must be strictly inside member length');
 let axialAt=()=>1;
 if(reference!==null){
  if(!Array.isArray(reference)||reference.length<2||reference[0].x_mm!==0||reference.at(-1).x_mm!==length)throw Error('Reference axial force stations must cover exactly 0 to L');
  for(let i=0;i<reference.length;i++){
   const row=reference[i];requireFinite(row.x_mm,'reference x');requireFinite(row.compression_kN,'reference compression');
   if(row.compression_kN<0)throw Error('Tension/sign-changing reference profiles are not supported');
   if(i&&row.x_mm<=reference[i-1].x_mm)throw Error('Reference station coordinates must be strictly increasing');
  }
  if(!reference.some(r=>r.compression_kN>0))throw Error('Reference profile must contain positive compression');
  axialAt=p=>{
   for(let i=1;i<reference.length;i++)if(p<=reference[i].x_mm){
    const a=reference[i-1],b=reference[i],u=(p-a.x_mm)/(b.x_mm-a.x_mm);
    return 1000*(a.compression_kN+(b.compression_kN-a.compression_kN)*u);
   }return 1000*reference.at(-1).compression_kN;
  };
 }
 // Geometry and load slope changes are exact element boundaries, not merely sampled.
 const knots=[...braces,...stations.slice(1,-1).map(s=>s.x_mm),...(reference??[]).slice(1,-1).map(s=>s.x_mm)];
 const x=makeMesh(length,knots,elements),nd=2*x.length,KG=Array.from({length:nd},()=>new Float64Array(nd)),K=Array.from({length:nd},()=>new Float64Array(nd));
 for(let i=0;i<x.length-1;i++){
  const start=x[i],L=x[i+1]-start,ind=[2*i,2*i+1,2*i+2,2*i+3];
  for(const [xi,w] of quadrature){
   const p=start+xi*L,shape=sectionAt(stations,p),section=symmetricISectionProperties(shape);
   const I=axis==='major'?section.ix_mm4:section.iy_mm4;
   const b1=[(-6*xi+6*xi*xi)/L,1-4*xi+3*xi*xi,(6*xi-6*xi*xi)/L,-2*xi+3*xi*xi];
   const b2=[(-6+12*xi)/L**2,(-4+6*xi)/L,(6-12*xi)/L**2,(-2+6*xi)/L];
   for(let a=0;a<4;a++)for(let b=0;b<4;b++){
    K[ind[a]][ind[b]]+=w*L*e_mpa*I*b2[a]*b2[b];
    KG[ind[a]][ind[b]]+=w*L*axialAt(p)*b1[a]*b1[b];
   }
  }
 }
 const fixed=new Set();
 if(end_i!=='FREE')fixed.add(0);
 if(end_i==='FIXED')fixed.add(1);
 if(end_j!=='FREE')fixed.add(nd-2);
 if(end_j==='FIXED')fixed.add(nd-1);
 for(const br of braces){let ni=x.findIndex(v=>Math.abs(v-br)<1e-7);if(ni<0)throw Error('Brace is not aligned with mesh');fixed.add(2*ni)}
 const free=Array.from({length:nd},(_,i)=>i).filter(i=>!fixed.has(i));
 if(!free.length)throw Error('No free degrees of freedom');
 const kr=free.map(i=>Float64Array.from(free.map(j=>K[i][j])));
 const gr=free.map(i=>Float64Array.from(free.map(j=>KG[i][j])));
 // Numerically scale the bending matrix, then perform positive-eigenvector
 // power iteration on (K^-1 Kg). The largest multiplier is 1/Pcr.
 const maxDiag=Math.max(...kr.map((row,i)=>row[i]));
 const kScaled=kr.map(row=>Float64Array.from(row,v=>v/maxDiag)),factor=cholesky(kScaled);
 const n=free.length;let v=Float64Array.from({length:n},(_,i)=>Math.sin((i+1)*1.415)*.4+1),lambda=NaN,iterations=0,converged=false;
 for(let k=0;k<1200;k++){
  const y=multiply(gr,v),z=solveCholesky(factor,y),mag=Math.hypot(...z);
  if(!(mag>0&&Number.isFinite(mag)))throw Error('No positive geometric eigenvalue found');
  const next=Float64Array.from(z,t=>t/mag);
  const kg=multiply(gr,next),ks=multiply(kr,next),den=dot(next,kg);
  if(!(den>0))throw Error('Invalid geometric stiffness quotient');
  const trial=dot(next,ks)/den;
  iterations=k+1;
  if(Number.isFinite(lambda)&&Math.abs(trial-lambda)/trial<1e-10){lambda=trial;v=next;converged=true;break}
  lambda=trial;v=next;
 }
 if(!converged)throw Error('Eigenvalue iteration did not converge; increase mesh resolution or inspect braces');
 const mode=new Float64Array(nd);for(let i=0;i<free.length;i++)mode[free[i]]=v[i];
 const maxDisplacement=Math.max(...x.map((_,i)=>Math.abs(mode[2*i])));
 return {
  solver:'Hermite_EulerBernoulli_generalized_eigen',
  status:'ELASTIC_EIGENVALUE_ONLY',
  units:'mm_MPa_kN',
  axis,end_i,end_j,braces_mm:braces,
  ...(reference===null?{pcr_kN:lambda/1000,pcr_N:lambda}:{
   gamma_e:lambda,
   reference_axial_stations:reference.map(r=>({...r})),
   station_elastic_stress:[...new Set([...stations.map(s=>s.x_mm),...reference.map(r=>r.x_mm)])].sort((a,b)=>a-b).map(x_mm=>{
    const area=symmetricISectionProperties(sectionAt(stations,x_mm)).area_mm2;
    const n=axialAt(x_mm);
    return {x_mm,reference_compression_kN:n/1000,area_mm2:area,
     elastic_buckling_stress_MPa:n>0?lambda*n/area:null,status:n>0?'ELASTIC_REFERENCE_ONLY':'ZERO_COMPRESSION_NO_STRESS_CHECK'};
   })
  }),
  length_mm:length,
  elements:x.length-1,iterations,converged,
  mode_shape:x.map((xi,i)=>({x_mm:xi,u_relative:maxDisplacement?mode[2*i]/maxDisplacement:0})),
  constraints:{fixedDofs:[...fixed].sort((a,b)=>a-b),dofs:nd},
  limitations:[reference===null?'Only uncoupled Euler-Bernoulli flexural eigenbuckling with uniform compressive axial force.':'Only uncoupled flexural eigenbuckling with an explicitly specified continuous piecewise-linear nonnegative reference compression. No axial force jumps, tension, follower force or geometric imperfections.',
   'No torsional, flexural-torsional, lateral-torsional buckling, warping or shear deformation.',
   'Restraints are idealized; no brace-stiffness or global frame stability verification.',
   'Not a nominal axial design strength: AISC DG25 Q, inelastic effects and all other limit states are not checked.']
 };
}
export const STEEL_MATERIAL_PRESETS=Object.freeze({
 FY345:Object.freeze({label:'Fy 345 MPa',fy_mpa:345,e_mpa:200000,g_mpa:77200,fu_mpa:null,source:'user-selected default strength; E and G AISC nominal defaults'}),
 FY450:Object.freeze({label:'Fy 450 MPa',fy_mpa:450,e_mpa:200000,g_mpa:77200,fu_mpa:null,source:'user-selected default strength; E and G AISC nominal defaults'})
});
