/**
 * AISI S100-16 (2020) Appendix 1, 1.1/1.1.2: effective width (EWM).
 * Sharp-corner, unperforated, no-intermediate-stiffener trapezoid ONLY.
 * Cross-sectional integration is exact for each retained straight strip.
 * AISI F2 global and F4 distortional buckling are NOT solved here.
 */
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
function integrateStrips(strips,t,pitch,h){
 const factor=1000/pitch;
 const pieces=strips.map(([x1,y1,x2,y2])=>{
  const length=Math.hypot(x2-x1,y2-y1),dy=y2-y1,dx=x2-x1;
  return {length,area:length*t,midY:(y1+y2)/2,
   inherentI:length*t*(dy*dy+t*t*(dx/length)**2)/12};
 }).filter(p=>p.length>1e-12);
 const Ap=pieces.reduce((v,p)=>v+p.area,0);
 const y=pieces.reduce((v,p)=>v+p.area*p.midY,0)/Ap;
 const I=pieces.reduce((v,p)=>v+p.inherentI+p.area*(p.midY-y)**2,0)*factor;
 return {areaMm2M:Ap*factor,centroidYmm:y,inertiaMm4M:I,
   ScompressionMm3M:I/(h-y),StensionMm3M:I/y};
}
const trimSegment=(s,from,to)=>{
 const x=k=>s.x1+(s.x2-s.x1)*k,y=k=>s.y1+(s.y2-s.y1)*k;
 return [x(from),y(from),x(to),y(to)];
}
export function aisiDeckEffectiveSection(geometry,profile,options={}){
 if(!geometry?.segments||geometry.segments.length!==5)return {status:'NOT_APPLICABLE',reason:'Require ideal 5-segment trapezoid.'};
 const t=geometry.designThicknessMm,h=Number(profile.deckDepthMm),pitch=Number(profile.pitchMm);
 const Fy=options.FyMPa,E=options.EMPa??profile.steelModulusMpa??203000,nu=options.nu??.3;
 if(![t,h,pitch,Fy,E].every(positive)||t>=h||!['positive','negative'].includes(options.bending))
  return {status:'INVALID_INPUT'};
 if(options.hasHoles||options.hasIntermediateStiffeners||options.hasLips)
  return {status:'NOT_APPLICABLE',reason:'Holes, lips or intermediate stiffeners require different AISI clauses.'};
 const pos=options.bending==='positive';let axis=geometry.gross.centroidYmm,final;
 for(let iter=0;iter<80;iter++){
  const segs=geometry.segments;
  const topFull=Number(profile.topFlatMm),botFull=Number(profile.bottomFlatMm);
  // 1.1, top and bottom are periodic two-edge-stiffened flats.
  const top=pos?aisiEffectiveWidth({widthMm:topFull,tMm:t,fMPa:Fy,EMPa:E,nu}):{effectiveWidthMm:topFull,rho:1};
  const bot=!pos?aisiEffectiveWidth({widthMm:botFull,tMm:t,fMPa:Fy,EMPa:E,nu}):{effectiveWidthMm:botFull,rho:1};
  if(!positive(top.effectiveWidthMm)||!positive(bot.effectiveWidthMm))
   return {status:'INVALID_INPUT'};
  const strips=[];
  // two boundary top half-flats, retained only adjacent to supported web.
  const topKeep=top.effectiveWidthMm/2;
  strips.push(trimSegment(segs[0],1-topKeep/segs[0].length,1));
  strips.push(trimSegment(segs[4],0,topKeep/segs[4].length));
  // bottom flat retains both supported edges; central ineffective zone removed.
  const b=bot.effectiveWidthMm/2;
  strips.push(trimSegment(segs[2],0,b/segs[2].length));
  strips.push(trimSegment(segs[2],1-b/segs[2].length,1));
  const webs=[];
  for(const idx of [1,3]){
    const s=segs[idx],wl=s.length;
    const cFraction=pos?(h-axis)/h:axis/h;
    const cLength=wl*clip(cFraction,0,1);
    const psi=pos?axis/(h-axis):(h-axis)/axis;
    const k=4+2*(1+psi)**3+2*(1+psi);
    const eff=aisiEffectiveWidth({widthMm:wl,tMm:t,fMPa:Fy,EMPa:E,nu,k});
    let b1=Math.min(eff.effectiveWidthMm/(3+psi),cLength);
    // 1.1.2(a)(1): b2 depends on web depth / compression-flange width (4.0 limit).
    const deepWeb=h/(pos?topFull:botFull)>4;
    let b2=deepWeb?eff.effectiveWidthMm/(1+psi)-b1:
      psi>.236?eff.effectiveWidthMm/2:eff.effectiveWidthMm-b1;
    b2=clip(b2,0,cLength-b1);
    const nearTop=s.y1>s.y2;
    // 1.1.2: compression web strips at high-stress edge and at zero stress,
    // complete tensile portion is retained.
    const atCompressionStart=pos?nearTop:!nearTop;
    const fraction=cLength/wl;
    if(atCompressionStart){
      if(b1>0)strips.push(trimSegment(s,0,b1/wl));
      if(b2>0)strips.push(trimSegment(s,fraction-b2/wl,fraction));
      if(fraction<1)strips.push(trimSegment(s,fraction,1));
    }else{
      if(fraction<1)strips.push(trimSegment(s,0,1-fraction));
      if(b2>0)strips.push(trimSegment(s,1-fraction,1-fraction+b2/wl));
      if(b1>0)strips.push(trimSegment(s,1-b1/wl,1));
    }
    webs.push({segment:idx,psi,k,lambda:eff.lambda,rho:eff.rho,compressedLengthMm:cLength,b1Mm:b1,b2Mm:b2});
  }
  final=integrateStrips(strips,t,pitch,h);
  final.topFlatEffectiveWidthMm=top.effectiveWidthMm;
  final.bottomFlatEffectiveWidthMm=bot.effectiveWidthMm;
  final.webs=webs;
  const delta=Math.abs(final.centroidYmm-axis);
  axis=(axis+final.centroidYmm)/2;
  if(delta<1e-8){final.iterations=iter+1;break}
  if(iter===79)return {status:'NONCONVERGED',reason:'AISI effective neutral axis did not converge.'};
 }
 const Scomp=pos?final.inertiaMm4M/(h-final.centroidYmm):final.inertiaMm4M/final.centroidYmm;
 const Stens=pos?final.inertiaMm4M/final.centroidYmm:final.inertiaMm4M/(h-final.centroidYmm);
 return {status:'PRELIMINARY_EWM',bending:options.bending,...final,
  effectiveSectionModulusMm3M:Math.min(Scomp,Stens),
  ScompressionMm3M:Scomp,StensionMm3M:Stens,
  phiMlocalKnMPerM:(options.phiB??.9)*Fy*Math.min(Scomp,Stens)/1e6,
  scope:'AISI Appendix 1 local effective-width ONLY. Global/lateral-torsional, distortional, corner radii, embossment and qualification not verified.',
  clauses:['AISI S100-16 Appendix 1 §1.1(a)','§1.1.2(a)','F3.1 (local component only)']};
}
export function aisiDeckEffectivePair(geometry,profile,options){
 const positive=aisiDeckEffectiveSection(geometry,profile,{...options,bending:'positive'});
 const negative=aisiDeckEffectiveSection(geometry,profile,{...options,bending:'negative'});
 return {status:positive.status==='PRELIMINARY_EWM'&&negative.status==='PRELIMINARY_EWM'?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
  positive,negative,
  warning:'Results are automatic geometric EWM local estimates, not qualified full AISI member design strengths.'};
}
