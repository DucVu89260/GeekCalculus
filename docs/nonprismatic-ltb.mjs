/**
 * Elastic LTB of straight, doubly symmetric, thin-walled I beams with
 * continuous piecewise-linear web-depth taper and constant flange/web plates.
 * Reference: LTBWTB, Applied Sciences 2025, doi:10.3390/app15137572,
 * Eqs. (4)-(6),(11),(12),(16); symmetric specialization (beta_x=0).
 * Hermite FE energy with taper warping terms, eccentric dead transverse loads.
 * Not code nominal/design strength; no axial force, local distortion or imperfections.
 * Units: mm, MPa, kN, kN*m. Height positive below shear centre.
 */
const finite=(v,k)=>{if(typeof v!=='number'||!Number.isFinite(v))throw Error(k+' must be finite');return v};
const pos=(v,k)=>{if(finite(v,k)<=0)throw Error(k+' must be positive');return v};
const gauss=[[.06943184420297371,.1739274225687269],[.33000947820757187,.3260725774312731],[.6699905217924281,.3260725774312731],[.9305681557970262,.1739274225687269]];
// Each node has [u, u', theta, theta']; reduced matrices have half-bandwidth <= 7.
const BW=7;
const mat=n=>Array.from({length:n},()=>new Float64Array(2*BW+1));
const get=(A,i,j)=>Math.abs(i-j)<=BW?A[i][j-i+BW]:0;
const put=(A,i,j,v)=>{if(Math.abs(i-j)>BW)throw Error("Matrix bandwidth exceeded");A[i][j-i+BW]=v;};
const add=(A,i,j,v)=>put(A,i,j,get(A,i,j)+v);
const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
function bandChol(A,n){
 const L=mat(n);
 for(let i=0;i<n;i++)for(let j=Math.max(0,i-BW);j<=i;j++){
  let v=get(A,i,j);for(let k=Math.max(0,i-BW,j-BW);k<j;k++)v-=get(L,i,k)*get(L,j,k);
  if(i===j){if(!(v>1e-13))return null;put(L,i,j,Math.sqrt(v));}else put(L,i,j,v/get(L,j,j));
 }
 return L;
}
function solveBand(L,b){
 const n=b.length,y=new Float64Array(n),x=new Float64Array(n);
 for(let i=0;i<n;i++){let s=b[i];for(let j=Math.max(0,i-BW);j<i;j++)s-=get(L,i,j)*y[j];y[i]=s/get(L,i,i);}
 for(let i=n-1;i>=0;i--){let s=y[i];for(let j=i+1;j<=Math.min(n-1,i+BW);j++)s-=get(L,j,i)*x[j];x[i]=s/get(L,i,i);}return x;
}
function product(A,v){return Float64Array.from(v,(_,i)=>{let z=0;for(let j=Math.max(i-BW,0);j<=Math.min(i+BW,v.length-1);j++)z+=get(A,i,j)*v[j];return z;});}
function matrixAt(K,G,gamma){const n=K.length,A=mat(n);for(let i=0;i<n;i++)for(let j=Math.max(0,i-BW);j<=Math.min(n-1,i+BW);j++)put(A,i,j,get(K,i,j)-gamma*get(G,i,j));return A;}
function validateProfile(rows,L,name,keys){
 if(!Array.isArray(rows)||rows.length<2||rows[0]?.x_mm!==0||rows.at(-1)?.x_mm!==L)throw Error(name+' must span exactly 0 to L');
 rows.forEach((r,i)=>{finite(r.x_mm,name+' x');if(i&&r.x_mm<=rows[i-1].x_mm)throw Error(name+' stations must increase');for(const k of keys)finite(r[k],name+' '+k);});
}
const interval=(rows,x)=>{for(let i=1;i<rows.length;i++)if(x<=rows[i].x_mm)return [rows[i-1],rows[i]];return rows.slice(-2);};
function interp(rows,x,key){const [a,b]=interval(rows,x);return a[key]+(b[key]-a[key])*(x-a.x_mm)/(b.x_mm-a.x_mm);}
function hermite(t,l){
 return {N:[1-3*t*t+2*t**3,l*(t-2*t*t+t**3),3*t*t-2*t**3,l*(-t*t+t**3)],
 B:[(-6*t+6*t*t)/l,1-4*t+3*t*t,(6*t-6*t*t)/l,-2*t+3*t*t],
 D:[(-6+12*t)/l**2,(-4+6*t)/l,(6-12*t)/l**2,(-2+6*t)/l]};
}
export function solveNonprismaticLTB(input={}){
 const {stations,moment_stations,e_mpa:E,g_mpa:G,element_count=64,end_i='FORK',end_j='FORK',braces=[],
 point_loads=[],distributed_load_stations=[],reference_confirmed=false}=input;
 pos(E,'E');pos(G,'G');
 if(reference_confirmed!==true)throw Error('Confirm one simultaneous pure-major-bending reference case, with all eccentric load terms declared');
 if(input.reference_axial_stations!==undefined||input.axial_kN!==undefined)throw Error('Axial compression/tension interaction is not supported in this LTB solver');
 if(!Array.isArray(stations)||stations.length<2)throw Error('At least two geometry stations required');
 const L=pos(stations.at(-1).x_mm,'length');
 validateProfile(stations,L,'Geometry',['h_mm','bf_mm','tf_mm','tw_mm']);
 const {bf_mm:bf,tf_mm:tf,tw_mm:tw}=stations[0];
 pos(bf,'bf');pos(tf,'tf');pos(tw,'tw');if(tw>=bf)throw Error('Web thickness must be less than flange width');
 for(const r of stations){if(r.h_mm<=2*tf)throw Error('Depth must exceed two flange thicknesses');if(r.bf_mm!==bf||r.tf_mm!==tf||r.tw_mm!==tw)throw Error('Only depth taper with constant plate dimensions is supported');}
 validateProfile(moment_stations,L,'Moment',['moment_kNm']);
 const maxM=Math.max(...moment_stations.map(r=>Math.abs(r.moment_kNm)));
 pos(maxM,'Peak reference moment');
 if(!['FORK','FIXED','FREE'].includes(end_i)||!['FORK','FIXED','FREE'].includes(end_j))throw Error('End restraint must be FORK, FIXED or FREE');
 if(end_i==='FREE'&&end_j!=='FIXED'||end_j==='FREE'&&end_i!=='FIXED')throw Error('Free end requires the other end to be FIXED');
 if(!Array.isArray(braces)||!Array.isArray(point_loads)||!Array.isArray(distributed_load_stations))throw Error('Brace and load arrays required');
 for(const b of braces){if(!(finite(b.x_mm,'brace location')>0&&b.x_mm<L)||!['LATERAL','TWIST','FORK'].includes(b.type))throw Error('Internal brace must be LATERAL, TWIST or FORK');}
 for(const p of point_loads){if(!(finite(p.x_mm,'point load location')>=0&&p.x_mm<=L))throw Error('Point load outside span');finite(p.force_kN,'point force');finite(p.height_mm,'load height');}
 if(distributed_load_stations.length)validateProfile(distributed_load_stations,L,'Distributed load',['q_kNm','height_mm']);
 if(!Number.isInteger(element_count)||element_count<8||element_count>320)throw Error('Choose 8–320 elements');
 const knots=[...new Set([0,L,...stations.map(r=>r.x_mm),...moment_stations.map(r=>r.x_mm),...braces.map(r=>r.x_mm),...point_loads.map(r=>r.x_mm),...distributed_load_stations.map(r=>r.x_mm)])].sort((a,b)=>a-b);
 const x=[0];for(let i=1;i<knots.length;i++){const a=knots[i-1],b=knots[i],n=Math.max(1,Math.ceil((b-a)/L*element_count));if(b-a<L*1e-8)throw Error('Numerically coincident stations');for(let j=1;j<=n;j++)x.push(j===n?b:a+(b-a)*j/n);}
 if(x.length-1>400)throw Error('Mesh exceeds 400 elements; reduce stations or element count');
 const nd=4*x.length,K=mat(nd),Kg=mat(nd);
 // Cw = D*h0² with D=tf*bf³/24. For linear h0, Eq.11 reduces
 // to E D (h0 theta'' + 2 h0' theta')² on each taper interval.
 // J uses flange-centreline web length per published thin-wall model.
 const D=tf*bf**3/24;
 const section=(p)=>{const [a,b]=interval(stations,p),h=interp(stations,p,'h_mm'),h0=h-tf,dh=(b.h_mm-a.h_mm)/(b.x_mm-a.x_mm);
  return {h,h0,dh,Iy:tf*bf**3/6+(h-2*tf)*tw**3/12,J:(2*bf*tf**3+h0*tw**3)/3,Cw:D*h0*h0};};
 for(let e=0;e<x.length-1;e++){
  const l=x[e+1]-x[e],iu=[4*e,4*e+1,4*e+4,4*e+5],it=[4*e+2,4*e+3,4*e+6,4*e+7];
  for(const [t,w] of gauss){
   const p=x[e]+t*l,s=section(p), H=hermite(t,l),M=interp(moment_stations,p,'moment_kNm')*1e6;
   const qH=distributed_load_stations.length?interp(distributed_load_stations,p,'q_kNm')*interp(distributed_load_stations,p,'height_mm'):0;
   for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const weight=w*l, wi=s.h0*H.D[i]+2*s.dh*H.B[i],wj=s.h0*H.D[j]+2*s.dh*H.B[j];
    add(K,iu[i],iu[j],weight*E*s.Iy*H.D[i]*H.D[j]);
    add(K,it[i],it[j],weight*(G*s.J*H.B[i]*H.B[j]+E*D*wi*wj));
    // K - gamma Kg: external-work coupling and signed stabilizing height
    const coupling=-weight*M*H.D[i]*H.N[j];
    add(Kg,iu[i],it[j],coupling);add(Kg,it[j],iu[i],coupling);
    add(Kg,it[i],it[j],-weight*qH*H.N[i]*H.N[j]);
   }
  }
 }
 for(const p of point_loads){const i=x.indexOf(p.x_mm);add(Kg,4*i+2,4*i+2,-1000*p.force_kN*p.height_mm);}
 const fixed=new Set();
 const fix=(i,type)=>{if(type==='FORK'||type==='FIXED'||type==='LATERAL')fixed.add(4*i);if(type==='FORK'||type==='FIXED'||type==='TWIST')fixed.add(4*i+2);
  if(type==='FIXED'){fixed.add(4*i+1);fixed.add(4*i+3);}};
 fix(0,end_i);fix(x.length-1,end_j);for(const b of braces)fix(x.indexOf(b.x_mm),b.type);
 const free=Array.from({length:nd},(_,i)=>i).filter(i=>!fixed.has(i)),n=free.length;
 const scale=free.map(i=>1/Math.sqrt(get(K,i,i)));
 if(scale.some(s=>!Number.isFinite(s)))throw Error('Singular elastic stiffness');
 const A=mat(n),B=mat(n);let maxB=0;
 for(let i=0;i<n;i++)for(let j=Math.max(0,i-BW);j<=Math.min(n-1,i+BW);j++){put(A,i,j,scale[i]*get(K,free[i],free[j])*scale[j]);put(B,i,j,scale[i]*get(Kg,free[i],free[j])*scale[j]);maxB=Math.max(maxB,Math.abs(get(B,i,j)));}
 if(!bandChol(A,n))throw Error('Elastic stiffness is not positive definite; inspect restraints/mesh');
 pos(maxB,'Geometric stiffness');
 // SPD interval: first positive loss of definiteness, valid also for indefinite
 // geometric matrix (reverse curvature and stabilizing load below shear centre).
 let lo=0,hi=1/maxB;
 for(let k=0;k<80&&bandChol(matrixAt(A,B,hi),n);k++){lo=hi;hi*=2;if(!Number.isFinite(hi))throw Error('No finite positive critical multiplier');}
 if(bandChol(matrixAt(A,B,hi),n))throw Error('Could not bracket positive eigenvalue');
 let iterations=0;
 for(;iterations<65&&(hi-lo)/hi>1e-8;iterations++){const mid=(lo+hi)/2;if(bandChol(matrixAt(A,B,mid),n))lo=mid;else hi=mid;}
 if(!(lo>0&&(hi-lo)/hi<=1e-8))throw Error('Critical multiplier not resolved');
 const gamma=(lo+hi)/2;
 // Recover eigenvector slightly inside stable interval; report residual.
 const fac=bandChol(matrixAt(A,B,lo*(1-1e-5)),n);
 if(!fac)throw Error('Unable to recover critical mode');
 let mode=Float64Array.from(free,(_,i)=>Math.sin((i+1)*1.618)+.1*Math.cos(i*.75));
 for(let k=0;k<12;k++){mode=solveBand(fac,mode);const norm=Math.sqrt(dot(mode,mode));if(!(norm>0&&Number.isFinite(norm)))throw Error('Invalid critical mode');mode=Float64Array.from(mode,z=>z/norm);}
 const av=product(A,mode),bv=product(B,mode),res=Float64Array.from(av,(v,i)=>v-gamma*bv[i]);
 const residual=Math.sqrt(dot(res,res))/Math.max(Math.sqrt(dot(av,av)),Math.abs(gamma)*Math.sqrt(dot(bv,bv)),1e-30);
 if(!(residual<1e-3))throw Error('Critical mode residual too high; refine or inspect restraints');
 const full=new Float64Array(nd);free.forEach((d,i)=>full[d]=scale[i]*mode[i]);
 const maxU=Math.max(...x.map((_,i)=>Math.abs(full[4*i]))),maxT=Math.max(...x.map((_,i)=>Math.abs(full[4*i+2])));
 const stationResults=knots.map(x_mm=>{const s=section(x_mm),M=interp(moment_stations,x_mm,'moment_kNm'),area=2*bf*tf+tw*(s.h-2*tf),
  Ix=bf*tf**3/6+bf*tf*(s.h-tf)**2/2+tw*(s.h-2*tf)**3/12,Sx=Ix/(s.h/2);
  return {x_mm,h_mm:s.h,area_mm2:area,Iy_mm4:s.Iy,J_mm4:s.J,Cw_mm6:s.Cw,Sx_mm3:Sx,reference_moment_kNm:M,critical_moment_kNm:gamma*M,elastic_bending_stress_MPa:M===0?null:gamma*Math.abs(M)*1e6/Sx};});
 return {status:'ELASTIC_LTB_ONLY',member_design_status:'REVIEW_REQUIRED',solver:'HERMITE_TAPER_WARPING_LTB',gamma_e:gamma,critical_moment_max_kNm:gamma*maxM,
  bracket:[lo,hi],iterations,mode_residual:residual,elements:x.length-1,station_results:stationResults,
  mode_shape:x.map((x_mm,i)=>({x_mm,lateral_relative:maxU?full[4*i]/maxU:0,twist_relative:maxT?full[4*i+2]/maxT:0})),
  limitations:['Elastic LTB only; no AISC nominal moment or ASD/LRFD ratio.','Constant flange/web plates and straight centreline, continuous piecewise-linear depth; no plate steps, local buckling, residual stresses or initial imperfections.','Ideal lateral/twist constraints, no individual flange spring or coupled flange restraint.','No axial force, biaxial bending, follower loads or SAP2000 load-case conversion.','One-dimensional model; use verified shell/warping beam analysis when taper/local distortion or load path invalidates assumptions.']};
}
