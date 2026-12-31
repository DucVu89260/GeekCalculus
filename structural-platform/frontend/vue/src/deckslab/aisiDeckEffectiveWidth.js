/**
 * AISI S100-16 (2020) Appendix 1, 1.1/1.1.2: effective width (EWM).
 * Sharp-corner, unperforated trapezoid. A flange with a longitudinal stiffener
 * follows §1.4.1 (aisiIntermediateStiffener.js).
 * Cross-sectional integration is exact for each retained straight strip.
 * AISI F2 global and F4 distortional buckling are NOT solved here.
 */
import {stiffenedFlangeWidth} from './aisiIntermediateStiffener.js'
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
export function aisiEffectiveWidth({widthMm,tMm,fMPa,EMPa=203000,nu=.3,k=4}){
 if(![widthMm,tMm,fMPa,EMPa,k].every(positive)||!Number.isFinite(nu)||nu<0||nu>=.5)
  return {status:'INVALID_INPUT'};
 const Fcr=k*Math.PI**2*EMPa/(12*(1-nu*nu))*(tMm/widthMm)**2;
 const lambda=Math.sqrt(fMPa/Fcr);
 const rho=lambda<=.673?1:clip((1-.22/lambda)/lambda,0,1);
 return {status:'COMPUTED',FcrMPa:Fcr,lambda,rho,effectiveWidthMm:rho*widthMm,
   clause:'AISI S100-16 Appendix 1 Eq. 1.1-1 to 1.1-4'};
}
/** Each strip is straight: length, rise, mid-height and the share of ribs that have it. */
function integrateStrips(strips,t,pitch,h){
 const factor=1000/pitch;
 const pieces=strips.filter(s=>s.length>1e-12).map(({length,dy=0,y,weight=1})=>({
  area:length*t*weight,midY:y,inherentI:length*t*weight*(dy*dy+t*t*(1-(dy/length)**2))/12}));
 const Ap=pieces.reduce((v,p)=>v+p.area,0);
 const y=pieces.reduce((v,p)=>v+p.area*p.midY,0)/Ap;
 const I=pieces.reduce((v,p)=>v+p.inherentI+p.area*(p.midY-y)**2,0)*factor;
 return {areaMm2M:Ap*factor,centroidYmm:y,inertiaMm4M:I,
   ScompressionMm3M:I/(h-y),StensionMm3M:I/y};
}
/** Effective width of each compression flange: §1.1 for a plain flat, §1.4.1.1 with a stiffener. */
export function deckFlangeWidths(geometry,side,{FyMPa,EMPa,nu=.3}){
 return geometry.flanges[side].map(f=>({...f,...(f.stiffener
  ?stiffenedFlangeWidth({widthMm:f.widthMm,stiffener:f.stiffener,tMm:geometry.designThicknessMm,webMm:geometry.webLengthMm,fMPa:FyMPa,EMPa,nu})
  :{...aisiEffectiveWidth({widthMm:f.widthMm,tMm:geometry.designThicknessMm,fMPa:FyMPa,EMPa,nu}),k:4,centroidOffsetMm:0})}));
}
export function aisiDeckEffectiveSection(geometry,profile,options={}){
 if(!geometry?.segments||!geometry.flanges)return {status:'NOT_APPLICABLE',reason:'Require deckProfileGeometry output.'};
 const t=geometry.designThicknessMm,h=Number(profile.deckDepthMm),pitch=Number(profile.pitchMm);
 const Fy=options.FyMPa,E=options.EMPa??profile.steelModulusMpa??203000,nu=options.nu??.3;
 if(![t,h,pitch,Fy,E].every(positive)||t>=h||!['positive','negative'].includes(options.bending))
  return {status:'INVALID_INPUT'};
 if(options.hasHoles||options.hasLips)
  return {status:'NOT_APPLICABLE',reason:'Holes or lips require different AISI clauses.'};
 const pos=options.bending==='positive',side=pos?'top':'bottom',yt=geometry.webTopMm,yb=geometry.webBottomMm,depth=yt-yb,wl=geometry.webLengthMm;
 const flanges=deckFlangeWidths(geometry,side,{FyMPa:Fy,EMPa:E,nu});
 if(!flanges.every(f=>positive(f.effectiveWidthMm)))return {status:'INVALID_INPUT'};
 const tension=geometry.segments.filter(s=>s.kind===(pos?'bottom':'top')).map(s=>({length:s.length,dy:s.dy,y:s.midY,weight:s.weight}));
 const compression=flanges.map(f=>({length:f.effectiveWidthMm,y:f.yMm+f.inward*f.centroidOffsetMm,weight:f.weight}));
 const widest=Math.max(...flanges.map(f=>f.widthMm));
 let axis=geometry.gross.centroidYmm,final;
 for(let iter=0;iter<80;iter++){
  const strips=[...compression,...tension];
  // Distances from the axis to the compression and the tension end of the web.
  const dc=pos?yt-axis:axis-yb,cLength=wl*clip(dc/depth,0,1),psi=(depth-dc)/dc;
  const k=4+2*(1+psi)**3+2*(1+psi);
  const eff=aisiEffectiveWidth({widthMm:wl,tMm:t,fMPa:Fy,EMPa:E,nu,k});
  const b1=Math.min(eff.effectiveWidthMm/(3+psi),cLength);
  // 1.1.2(a)(1): b2 depends on web depth / compression-flange width (4.0 limit).
  const deepWeb=h/widest>4;
  const b2=clip(deepWeb?eff.effectiveWidthMm/(1+psi)-b1:
    psi>.236?eff.effectiveWidthMm/2:eff.effectiveWidthMm-b1,0,cLength-b1);
  // 1.1.2: strips at the compressed end and at zero stress; the tensile part is kept.
  // Positions are measured along the web from its compressed end.
  for(const [from,to] of [[0,b1],[cLength-b2,cLength],[cLength,wl]]){
   const length=to-from,rise=depth/wl,middle=(from+to)/2*rise;
   strips.push({length,dy:length*rise,y:pos?yt-middle:yb+middle,weight:2});
  }
  final=integrateStrips(strips,t,pitch,h);
  final.topFlatEffectiveWidthMm=pos?flanges[0].effectiveWidthMm:geometry.flanges.top[0].widthMm;
  final.bottomFlatEffectiveWidthMm=pos?geometry.flanges.bottom[0].widthMm:flanges[0].effectiveWidthMm;
  const web={psi,k,lambda:eff.lambda,rho:eff.rho,compressedLengthMm:cLength,b1Mm:b1,b2Mm:b2};
  final.webs=[web,web];
  const delta=Math.abs(final.centroidYmm-axis);
  axis=(axis+final.centroidYmm)/2;
  if(delta<1e-8){final.iterations=iter+1;break}
  if(iter===79)return {status:'NONCONVERGED',reason:'AISI effective neutral axis did not converge.'};
 }
 const Scomp=pos?final.inertiaMm4M/(h-final.centroidYmm):final.inertiaMm4M/final.centroidYmm;
 const Stens=pos?final.inertiaMm4M/final.centroidYmm:final.inertiaMm4M/(h-final.centroidYmm);
 return {status:'PRELIMINARY_EWM',bending:options.bending,...final,flanges,
  effectiveSectionModulusMm3M:Math.min(Scomp,Stens),
  ScompressionMm3M:Scomp,StensionMm3M:Stens,
  phiMlocalKnMPerM:(options.phiB??.9)*Fy*Math.min(Scomp,Stens)/1e6,
  scope:'AISI Appendix 1 local effective-width ONLY. Global/lateral-torsional, distortional, corner radii, embossment and qualification not verified.',
  clauses:['AISI S100-16 Appendix 1 §1.1(a)','§1.1.2(a)',...(flanges.some(f=>f.stiffened)?['§1.4.1.1']:[]),'F3.1 (local component only)']};
}
export function aisiDeckEffectivePair(geometry,profile,options){
 const positive=aisiDeckEffectiveSection(geometry,profile,{...options,bending:'positive'});
 const negative=aisiDeckEffectiveSection(geometry,profile,{...options,bending:'negative'});
 return {status:positive.status==='PRELIMINARY_EWM'&&negative.status==='PRELIMINARY_EWM'?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
  positive,negative,
  warning:'Results are automatic geometric EWM local estimates, not qualified full AISI member design strengths.'};
}
