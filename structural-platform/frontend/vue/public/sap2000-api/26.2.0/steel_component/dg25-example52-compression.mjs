/**
 * AISC DG25 first edition (2010), Example 5.2 restricted benchmark for
 * tapered column with simple flange bracing at 90 in.
 *
 * This includes published first-edition Section 5.3 compression equations
 * on a FIXED worked-example geometry. It is NOT a generic AISC tapered column
 * design or evidence that arbitrary SAP2000 nonprismatic members PASS.
 *
 * Underlying elastic Pe from a separately validated Hermite eigenproblem.
 */
import {solveNonprismaticElasticBuckling} from './nonprismatic-eigenbuckling.mjs';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const ksiToMPa=6.894757293168361,inch=25.4,kipToKN=4.4482216152605;
const assert=(test,message)=>{if(!test)throw Error(message)};
const E=29000,Fy=55,Fu=70,bf=6,tf=.25,tw=.125,web0=12,webGirt=19.5,webTop=24;
const section=(xIn,webIn)=>({x_mm:xIn*inch,h_mm:(webIn+2*tf)*inch,bf_mm:bf*inch,tf_mm:tf*inch,tw_mm:tw*inch});
const A=h=>2*bf*tf+h*tw;
const strengthForPlane=(peKip,webStart,webEnd)=>{
 const agRef=A(webStart),feRef=peKip/agRef;
 const fn1=(Fy/feRef<=2.25?Math.pow(.658,Fy/feRef)*Fy:.877*feRef);
 // The critical location must be searched, rather than assumed at the small end.
 const candidates=[webStart,webEnd,131*tw].filter(h=>h>=webStart-1e-9&&h<=webEnd+1e-9);
 const evaluated=candidates.map(h=>{
  const Ag=A(h),ratio=h/tw,kc=clamp(4/Math.sqrt(ratio),.35,.76);
  const lambdaF=bf/(2*tf),lambdaR=.64*Math.sqrt(kc*E/Fy),lambdaHigh=1.17*Math.sqrt(kc*E/Fy);
  let qs;
  if(lambdaF<=lambdaR)qs=1;
  else if(lambdaF<=lambdaHigh)qs=1.415-.65*lambdaF*Math.sqrt(Fy/(E*kc));
  else qs=.69*E*kc/(Fy*lambdaF**2);
  const f=fn1*agRef/Ag;
  const be=clamp(1.92*tw*Math.sqrt(E/f)*(1-.34/ratio*Math.sqrt(E/f)),0,h);
  const qa=(2*bf*tf+be*tw)/Ag;
  const Q=qs*qa,Fe=peKip/Ag,alpha=Q*Fy/Fe;
  const Fcr=alpha<=2.25?Math.pow(.658,alpha)*Q*Fy:.877*Fe;
  return {h_in:h,Ag_in2:Ag,kc,Qs:qs,Qa:qa,Q,be_in:be,Fn1_ksi:fn1,
   Fe_ksi:Fe,alpha,Fcr_ksi:Fcr,Pn_kip:Fcr*Ag,
   critical_score:1/(Ag*Q*Fy)};
 });
 const critical=[...evaluated].sort((a,b)=>b.critical_score-a.critical_score)[0];
 return {elastic_pe_kip:peKip,critical,evaluated};
};
export async function calculateDG25Example52Compression({elements=96}={}){
 assert(Number.isInteger(elements)&&elements>=16&&elements<=200,'Mesh elements must be 16–200');
 const solver=(a,b,L,axis,n)=>solveNonprismaticElasticBuckling({
  stations:[section(0,a),section(L,b)],e_mpa:E*ksiToMPa,axis,
  end_i:'PINNED',end_j:'PINNED',elements:n
 });
 const major=solver(web0,webTop,144,'major',elements);
 const minorLower=solver(web0,webGirt,90,'minor',Math.max(24,Math.round(elements*90/144)));
 const minorUpper=solver(webGirt,webTop,54,'minor',Math.max(24,Math.round(elements*54/144)));
 const planes={
  in_plane:strengthForPlane(major.pcr_kN/kipToKN,web0,webTop),
  out_of_plane_lower:strengthForPlane(minorLower.pcr_kN/kipToKN,web0,webGirt),
  out_of_plane_upper:strengthForPlane(minorUpper.pcr_kN/kipToKN,webGirt,webTop)
 };
 const governing=Object.entries(planes).sort((a,b)=>a[1].critical.Pn_kip-b[1].critical.Pn_kip)[0][0];
 const Pn=planes[governing].critical.Pn_kip;
 return {
  schema:'gc-dg25-2010-example52-compression-1',
  source:{document:'AISC Design Guide 25 first edition',example:'5.2 Tapered Column with Simple Bracing',pages:'38–57'},
  scope:'PUBLISHED_WORKED_EXAMPLE_ONLY',status:'REVIEW_REQUIRED',
  input:{Fy_ksi:Fy,Fu_ksi:Fu,E_ksi:E,web_h_in:[web0,webGirt,webTop],
   flanges_in:[bf,tf],web_tw_in:tw,member_length_in:144,brace_x_in:90,
   end_conditions:'isolated PIN-PIN segments for out-of-plane'},
  planes,governing,
  nominal_strength_kip:Pn,
  available_strength:{LRFD_kip:.9*Pn,ASD_kip:Pn/1.67},
  demand_kip:{LRFD:11.3,ASD:7.50},
  design_utilization:{LRFD:11.3/(.9*Pn),ASD:7.5*1.67/Pn},
  blockers:['This benchmark matches a fixed worked example; user member geometry, material, restraint and torsion are not verified.',
   'No general DG25 elastic in-plane/out-of-plane frame stability, flexural-torsional modes, moment/axial interaction, or bracing design.',
   'The first-edition Q and slender-plate expressions cannot be blindly applied to the 2022 DG25 second edition.']
 };
}
