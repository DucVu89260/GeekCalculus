/**
 * Original ANSI/AISC 360-10 (2010), Chapter G: pure equation library.
 *
 * References: G2-1..G2-8; G3-1..G3-5; G7.
 * Physical PDF pages 123-128 (printed 16.1-67 through 16.1-72).
 * SI input: mm / MPa, SI resistance: kN. No design method or load combination
 * is assumed. The calling Member Design engine applies phi or Omega.
 *
 * IMPORTANT: This file intentionally does not model J10 bearing, web openings
 * (G8), weld design, true rolled fillets or SAP2000 analysis.
 */
const pos=(v,n)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<=0)throw new RangeError(n+' must be finite >0');return v;};
export const G2010_EQUATIONS=Object.freeze({
 'G2-1':'Vn=0.6 Fy (d tw) Cv',
 'G2-2':'Rolled I, h/tw <= 2.24 sqrt(E/Fy): Cv=1; phi=1, Omega=1.5',
 'G2-3':'Cv=1 for h/tw<=1.10 sqrt(kv E/Fy)',
 'G2-4':'Cv=1.10 sqrt(kv E/Fy)/(h/tw) for 1.10root < h/tw <= 1.37root',
 'G2-5':'Cv=1.51 kv E/(Fy(h/tw)^2) for h/tw>1.37root',
 'G2-6':'kv=5+5/(a/h)^2, or kv=5 for a/h>3 or a/h>(260/(h/tw))^2',
 'G2-7':'Ist_required = b tw^3 j, b=min(a,h)',
 'G2-8':'j = max(0.5,2.5/(a/h)^2 -2)',
 'G3-1':'Vn=0.6 Fy Aw when h/tw<=1.10 sqrt(kv E/Fy)',
 'G3-2':'Vn=0.6 Fy Aw (Cv+(1-Cv)/(1.15 sqrt(1+(a/h)^2)))',
 'G3-3':'(b/t)st <=0.56 sqrt(E/Fyst)',
 'G3-4':'Ist>=Ist1+(Ist2-Ist1)(Vr-Vc1)/(Vc2-Vc1)',
 'G3-5':'Ist2 = h^4 rho_st^1.3/40 (Fyw/E)^1.5',
 'G7':'Each flange: Aw=bf tf; b=bf/2 for b/tf; kv=1.2; total Aw=2bf tf.',
});
/** Original edition G2-6; geometry gate is strict h/tw<260 when unstiffened. */
export function g2Kv2010({h_mm,tw_mm,a_mm=null,stiffened=false}){
 const h=pos(h_mm,'h'),tw=pos(tw_mm,'tw'),lambda=h/tw;
 if(!stiffened){
  if(lambda>=260)throw new RangeError('AISC G2.1(b) unstiffened requires h/tw<260');
  return {kv:5,clause:'G2.1(b)(i)',a_over_h:null,aspect_limit:null};
 }
 const a=pos(a_mm,'a'),aspect=a/h,limit=(260/lambda)**2;
 return {kv:aspect>3||aspect>limit?5:5+5/aspect**2,
  clause:'G2-6',a_over_h:aspect,aspect_limit:limit};
}
/** 2010 G2.1(a)/(b), preserving exact 1.10 and 1.37 boundaries. */
export function g2Cv2010({h_mm,tw_mm,e_mpa,fy_mpa,kv=null,fabrication='BUILT_UP'}){
 const h=pos(h_mm,'h'),tw=pos(tw_mm,'tw'),e=pos(e_mpa,'E'),fy=pos(fy_mpa,'Fy');
 const lambda=h/tw,rolledLimit=2.24*Math.sqrt(e/fy);
 if(fabrication==='ROLLED'&&lambda<=rolledLimit)
  return {cv:1,clause:'G2-2',factor_key:'SHEAR_ROLLED_G21A',lambda,
    lower:null,upper:null};
 const k=pos(kv,'kv'),root=Math.sqrt(k*e/fy),lower=1.10*root,upper=1.37*root;
 const cv=lambda<=lower?1:lambda<=upper?lower/lambda:1.51*k*e/(fy*lambda**2);
 return {cv,clause:lambda<=lower?'G2-3':lambda<=upper?'G2-4':'G2-5',
  factor_key:'SHEAR_GENERAL',lambda,lower,upper};
}
export function g2Nominal2010({d_mm,tw_mm,fy_mpa,cv}){
 const d=pos(d_mm,'d'),tw=pos(tw_mm,'tw'),fy=pos(fy_mpa,'Fy'),c=pos(cv,'Cv');
 if(c>1+1e-9)throw new RangeError('Cv cannot exceed 1');
 return {aw_mm2:d*tw,vn_kN:0.6*fy*d*tw*c/1000,clause:'G2-1'};
}
/** G2-7/G2-8 about the specified web center / web contact face. */
export function g2StiffenerMinimum2010({a_mm,h_mm,tw_mm}){
 const a=pos(a_mm,'a'),h=pos(h_mm,'h'),tw=pos(tw_mm,'tw');
 const aspect=a/h,b=Math.min(a,h),j=Math.max(0.5,2.5/aspect**2-2);
 return {ist_required_mm4:b*tw**3*j,b_mm:b,j,a_over_h:aspect,clause:'G2-7/G2-8'};
}
/** G3-1/G3-2, only after G3.1 + stiffener eligibility passes. */
export function g3Nominal2010({fy_mpa,e_mpa,d_mm,tw_mm,h_mm,a_mm,kv,cv}){
 const fy=pos(fy_mpa,'Fy'),e=pos(e_mpa,'E'),d=pos(d_mm,'d'),tw=pos(tw_mm,'tw');
 const h=pos(h_mm,'h'),a=pos(a_mm,'a'),k=pos(kv,'kv'),c=pos(cv,'Cv');
 if(c>1+1e-9)throw new RangeError('Cv cannot exceed 1');
 const threshold=1.10*Math.sqrt(k*e/fy),lambda=h/tw;
 const factor=lambda<=threshold?1:c+(1-c)/(1.15*Math.sqrt(1+(a/h)**2));
 return {vn_kN:0.6*fy*d*tw*factor/1000,
   reduction_factor:factor,threshold,clause:lambda<=threshold?'G3-1':'G3-2'};
}
/** G3-5 separate strength on adjacent panels; no silent clamping of Vr or panel demand. */
export function g3Ist2_2010({h_mm,fyw_mpa,fyst_mpa,e_mpa}){
 const h=pos(h_mm,'h'),fy=pos(fyw_mpa,'Fyw'),fyst=pos(fyst_mpa,'Fyst'),e=pos(e_mpa,'E');
 const rho=Math.max(1,fy/fyst);
 return {ist2_mm4:h**4*rho**1.3/40*(fy/e)**1.5,rho_st:rho,clause:'G3-5'};
}
/** G3-3; flange stiffener width is the actual outstand, not full plate width. */
export function g3StiffenerSlenderness2010({b_mm,t_mm,verified_ratio=null,e_mpa,fyst_mpa}){
 const e=pos(e_mpa,'E'),fy=pos(fyst_mpa,'Fyst');
 const ratio=verified_ratio===null?pos(b_mm,'bst')/pos(t_mm,'tst'):pos(verified_ratio,'verified stiffener b/t');
 const limit=0.56*Math.sqrt(e/fy);
 return {ratio,limit,passes:ratio<=limit,clause:'G3-3'};
}
/** G3-4: Vr=max(adjacent demands), Vc1/Vc2=min(adjacent strengths).
 * Interpolation cannot be used outside the capacity range.
 */
export function g3RequiredBoundaryIst2010({ist1_mm4,ist2_mm4,vr_kN,vc1_kN,vc2_kN}){
 const ist1=pos(ist1_mm4,'Ist1'),ist2=pos(ist2_mm4,'Ist2');
 if(typeof vr_kN!=='number'||!Number.isFinite(vr_kN)||vr_kN<0)throw new RangeError('Vr must be nonnegative');
 const vr=vr_kN,v1=pos(vc1_kN,'Vc1'),v2=pos(vc2_kN,'Vc2');
 if(v2<=v1)throw new RangeError('G3-4 requires Vc2>Vc1 to credit tension-field action');
 if(vr>v2+1e-9)throw new RangeError('G3-4: Vr exceeds Vc2');
 const ratio=Math.max(0,(vr-v1)/(v2-v1));
 const interpolated=ist1+(ist2-ist1)*ratio;
 return {required_mm4:Math.max(ist1,interpolated),interpolated_mm4:interpolated,
  interpolation_ratio:ratio,clause:'G3-4'};
}
/** AISC 360-10 G7 and official Design Examples V14.0 G.6: each flange resisting
 * element has Aw=bf*tf; b=bf/2 is used ONLY in the slenderness b/tf.
 * Combined I-shaped weak-axis area is 2*bf*tf.
 */
export function g7IFlange2010({bf_mm,tf_mm,fy_mpa,e_mpa}){
 const bf=pos(bf_mm,'bf'),tf=pos(tf_mm,'tf'),fy=pos(fy_mpa,'Fy'),e=pos(e_mpa,'E');
 const b=bf/2,kv=1.2,cv=g2Cv2010({h_mm:b,tw_mm:tf,e_mpa:e,fy_mpa:fy,kv,fabrication:'BUILT_UP'});
 const per=0.6*fy*bf*tf*cv.cv/1000;
 return {b_mm:b,lambda:b/tf,kv,cv:cv.cv,cv_clause:cv.clause,
   aw_per_flange_mm2:bf*tf,vn_per_flange_kN:per,
   vn_total_kN:2*per,clause:'G7/G2-1'};
}
