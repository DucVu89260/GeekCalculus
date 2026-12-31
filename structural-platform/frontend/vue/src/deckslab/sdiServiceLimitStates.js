import {DECK_PHI} from './lrfdResistanceFactors.js'
const p=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function parseRebarDesignation(value){
 const s=String(value??'').trim().toUpperCase().replace(/\s+/g,'');
 const m=/^(?:D|Ø|Φ)(\d+(?:\.\d+)?)(?:A|@)(\d+(?:\.\d+)?)$/.exec(s);
 if(!m)return {status:'INVALID_INPUT',reason:'Use D10A200, D12@150 or Ø10a200.'};
 const diameterMm=Number(m[1]),spacingMm=Number(m[2]);
 if(!p(diameterMm)||!p(spacingMm)||diameterMm<4||diameterMm>40||spacingMm<50||spacingMm>600)
  return {status:'INVALID_INPUT',reason:'Rebar size or spacing outside supported range.'};
 return {status:'PARSED',diameterMm,spacingMm,AsMm2M:Math.PI*diameterMm**2/4*1000/spacingMm,
   normalized:`D${diameterMm}A${spacingMm}`};
}
/** SDI C-2017 §2.4.B.15.a.1: 0.00075 x concrete area above the deck, but not
 * less than 6x6-W1.4xW1.4 mesh (0.028 in2/ft = 59.3 mm2/m). */
export const sdiTemperatureSteelMm2M=toppingMm=>p(toppingMm)?Math.max(.00075*1000*toppingMm,.028*645.16/.3048):null;
export function aciSlabReinforcement({designation,slabDepthMm,deckDepthMm,coverMm,barFyMPa=420,mainDirection=true}){
 const bar=parseRebarDesignation(designation);
 if(bar.status!=='PARSED'||![slabDepthMm,coverMm,barFyMPa].every(p))
  return {status:'INVALID_INPUT',reason:bar.reason||'Invalid slab dimensions or bar Fy.'};
 const minAs=.0018*1000*slabDepthMm;
 const spacingLimit=Math.min(5*slabDepthMm,450);
 const sdiMinAs=p(deckDepthMm)&&deckDepthMm<slabDepthMm?sdiTemperatureSteelMm2M(slabDepthMm-deckDepthMm):null;
 return {...bar,status:'SECTION_REVIEW',requiredShrinkageMm2M:minAs,providedAtLeastShrinkageMinimum:bar.AsMm2M>=minAs,
   requiredSdiTemperatureMm2M:sdiMinAs,providedAtLeastSdiMinimum:sdiMinAs===null?null:bar.AsMm2M>=sdiMinAs,
   spacingLimitMm:spacingLimit,spacingWithinShrinkageLimit:bar.spacingMm<=spacingLimit,
   mainDirection,warning:'ACI 318-19 §24.4.3 shrinkage and temperature preliminary check only; flexural minimum, bar arrangement, anchorage and cover must be verified separately.'};
}
/** Service shear bond requires experimentally qualified m,k or tested resistance;
 * no capacity is created from embossment drawing or gross section.
 */
export function sdiServiceShearBond({source,qualifiedCapacityKnPerM,qualified=false,VuKnPerM}={}){
 if(!qualified||!p(qualifiedCapacityKnPerM)||!String(source||'').trim()||!Number.isFinite(VuKnPerM)||VuKnPerM<0)
  return {status:'REVIEW_REQUIRED',reason:'Qualified profile-specific longitudinal shear bond resistance and associated applied shear are required (SDI C-2017 Appendix 3 / T-CD).'};
 return {status:'SCREENING_ONLY',availableKnPerM:qualifiedCapacityKnPerM,demandKnPerM:VuKnPerM,
  ratio:VuKnPerM/qualifiedCapacityKnPerM,source,finalApproval:false};
}
/** ACI 318-19 22.5.3.1 / 22.6.3.1: sqrt(fc) used in Vc is limited to 8.3 MPa. */
const shearRootFc=fcMPa=>Math.min(8.3,Math.sqrt(fcMPa));
/** ACI 318-19 22.5.5.1(c) one-way concrete shear, only for confirmed
 * solid effective concrete width; steel deck alone is not transverse reinforcing.
 */
export function aciOneWayShear({fcMPa,sectionWidthMm=1000,depthMm,AsMm2M,
 lightweightLambda=1,solidConcreteWidthVerified=false,VuKnPerM}={}){
 if(![fcMPa,sectionWidthMm,depthMm,AsMm2M,lightweightLambda].every(p)||!Number.isFinite(VuKnPerM)||VuKnPerM<0)
  return {status:'INVALID_INPUT'};
 if(!solidConcreteWidthVerified)return {status:'REVIEW_REQUIRED',reason:'Confirm the rib-equivalent concrete shear width and effective depth before using ACI 318-19 one-way shear.'};
 const rho=AsMm2M/(sectionWidthMm*depthMm);
 const lambdaS=Math.min(1,Math.sqrt(2/(1+.004*depthMm)));
 const phi=DECK_PHI.aciConcreteShear;
 // 22.5.5.1.1: Vc shall not exceed 0.42 lambda sqrt(fc) bw d.
 const nominalN=Math.min(.66*lambdaS*Math.cbrt(rho),.42)*lightweightLambda*shearRootFc(fcMPa)*sectionWidthMm*depthMm;
 const availableKnPerM=phi*nominalN/1000;
 return {status:'GEOMETRY_VERIFIED_SCREEN',phi,lambdaS,rho,availableKnPerM,demandKnPerM:VuKnPerM,
  ratio:VuKnPerM/availableKnPerM,
  clauses:['ACI 318-19 Table 22.5.5.1(c)','22.5.5.1.1','22.5.3.1'],
  finalApproval:false};
}
/** Punching must be checked at d/2 from an actual localized support/load
 * and with the ribbed slab effective perimeter. Does NOT invent a point load.
 */
export function aciPunchingShear({fcMPa,depthMm,perimeterMm,vuKn,beta=1,alphaS=40,
 lightweightLambda=1,criticalPerimeterVerified=false,loadLocationVerified=false}={}){
 if(![fcMPa,depthMm,perimeterMm,beta,alphaS,lightweightLambda].every(p)||!Number.isFinite(vuKn)||vuKn<0)
  return {status:'REVIEW_REQUIRED',reason:'Require concentrated service reaction, actual footprint, d/2 perimeter, slab effective depth and concrete strength.'};
 if(!criticalPerimeterVerified||!loadLocationVerified)return {status:'REVIEW_REQUIRED',reason:'ACI 318-19 §22.6 punching requires verified d/2 critical perimeter and load position/rib effects.'};
 const lambdaS=Math.min(1,Math.sqrt(2/(1+.004*depthMm)));
 const vc=Math.min(.33,.17*(1+2/beta),.083*(2+alphaS*depthMm/perimeterMm))*
   lambdaS*lightweightLambda*shearRootFc(fcMPa);
 const availableKn=DECK_PHI.aciConcreteShear*vc*perimeterMm*depthMm/1000;
 return {status:'GEOMETRY_VERIFIED_SCREEN',phi:DECK_PHI.aciConcreteShear,nominalStressMPa:vc,
  availableKn,demandKn:vuKn,ratio:vuKn/availableKn,finalApproval:false,
  clauses:['ACI 318-19 Table 22.6.5.2','22.6.3.1']};
}
/** Uniform load elastic deflection for each continuous span with moment
 * boundary values from stiffness method. No creep, shrinkage or cracked-stage
 * redistribution. EI input is separately verified effective EI (kN·m²).
 */
export function deckElasticDeflection({analysis,EIknM2,allowableRatio=360}={}){
 if(analysis?.status!=='PRELIMINARY_ANALYSIS'||!p(EIknM2)||!p(allowableRatio))
  return {status:'REVIEW_REQUIRED',reason:'Require unfactored load-pattern solution, verified effective EI and service deflection limit.'};
 const spans=analysis.spans.map(s=>{
  const L=s.lengthM,w=s.uniformLoadKnM,M0=s.MstartKnM,V0=s.VstartKn,P=s.pointLoad?.PKn??0,a=s.pointLoad?.aM??0;
  // Deflection signed downward (v''=-M/EI), zero at both supports.
  const F=x=>-(M0*x*x/2+V0*x**3/6-w*x**4/24-P*Math.max(0,x-a)**3/6)/EIknM2;
  const c=-F(L)/L;
  const v=x=>F(x)+c*x;
  let min=0,max=0,xmax=0,xmin=0;
  for(let i=0;i<=1000;i++){const x=L*i/1000,y=v(x);
    if(y<min){min=y;xmin=x}if(y>max){max=y;xmax=x}}
  const peak=Math.max(Math.abs(min),Math.abs(max));
  return {span:s.index,L,peakM:peak,peakMm:peak*1000,
    allowableMm:L*1000/allowableRatio,ratio:peak*allowableRatio/L,
    xM:Math.abs(min)>Math.abs(max)?xmin:xmax};
 });
 return {status:'ELASTIC_ONLY',spans,governing:spans.reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null),
  warning:'Elastic constant EI, no creep/long-term deflection or full SDI stage load combinations.'};
}
