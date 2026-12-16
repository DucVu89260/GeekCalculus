/**
 * ANSI/AISC 360-10 J10.2 and J10.3 — single concentric compressive wheel force.
 * Source: user's AISC-360-10(4).pdf, physical 190–191/609, printed 16.1-134/135.
 * Units: mm, MPa, kN. Strength-only, excludes rail distribution design, adjacent wheels,
 * eccentric loading, stiffener resistance, J10.4/J10.5, fatigue and global strength.
 * User must supply the design wheel force already combined for the selected method.
 */
const positive=(v,name)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<=0)throw Error(name+' must be positive and finite');return v};
export function checkCraneWheelWeb(input={}){
 const {method,d_mm,tw_mm,tf_mm,k_mm,bearing_mm,end_distance_mm,fyw_mpa,e_mpa,demand_kN,concentric_single_wheel}=input;
 if(!['ASD','LRFD'].includes(method))throw Error('Select ASD or LRFD');
 if(concentric_single_wheel!==true)throw Error('Confirm isolated concentric single wheel load normal to the top flange; other load paths are not verified');
 for(const [key,value] of Object.entries({d_mm,tw_mm,tf_mm,k_mm,bearing_mm,fyw_mpa,e_mpa,demand_kN}))positive(value,key);
 if(typeof end_distance_mm!=='number'||!Number.isFinite(end_distance_mm)||end_distance_mm<0)throw Error('Enter nonnegative distance to nearest physical member end (mm)');
 if(k_mm<tf_mm||k_mm>=d_mm||tf_mm>=d_mm)throw Error('Check loaded flange thickness and k detail');
 const lbOverD=bearing_mm/d_mm,r=(tw_mm/tf_mm)**1.5;
 const yInterior=end_distance_mm>d_mm;
 const yieldN=fyw_mpa*tw_mm*((yInterior?5:2.5)*k_mm+bearing_mm);
 const cInterior=end_distance_mm>=d_mm/2;
 const cShort=lbOverD<=.2;
 const cFactor=cInterior?.8:.4;
 const cTerm=cInterior||cShort?3*lbOverD:4*lbOverD-.2;
 const cripN=cFactor*tw_mm**2*(1+cTerm*r)*Math.sqrt(e_mpa*fyw_mpa*tf_mm/tw_mm);
 function check(eq,n,phi,omega){
  const nominal_kN=n/1000,available_kN=method==='LRFD'?phi*nominal_kN:nominal_kN/omega;
  const ratio=demand_kN/available_kN;
  if(!Number.isFinite(ratio)||!Number.isFinite(available_kN)||available_kN<=0)throw Error('Invalid numerical capacity');
  return {equation:eq,nominal_kN,available_kN,phi,omega,ratio,status:ratio<=1?'WITHIN_SCOPED_RESISTANCE':'EXCEEDS_SCOPED_RESISTANCE'};
 }
 const local_yielding=check(yInterior?'J10-2':'J10-3',yieldN,1,1.5);
 const local_crippling=check(cInterior?'J10-4':cShort?'J10-5a':'J10-5b',cripN,.75,2);
 return {edition:'AISC 360-10',method,status:'REVIEW_REQUIRED',demand_kN,lb_over_d:lbOverD,
  end_distance_mm,local_yielding,local_crippling,
  governing:local_yielding.ratio>=local_crippling.ratio?'J10.2':'J10.3',
  limitations:['Only isolated concentric compressive wheel force, no support-reaction design or overlapping bearing zones.',
   'No verification of rail dispersion, effective bearing length, k detail or stiffener resistance.',
   'J10.4, J10.5, support/stiffeners, global strength, serviceability and fatigue remain unverified.']};
}
