/**
 * DeckSlab Module Specification v1 — thin-wall gross profile geometry.
 * Idealized sharp-corner trapezoid, one pitch, with optional longitudinal
 * stiffeners at the middle of the crest and the valley. No embossments, corner
 * radii, coatings or effective-width reductions. Not a resistance solver.
 * Geometry axis: x horizontal (mm) and y from bottom flute (mm).
 * depthReference 'outside': deckDepthMm is the overall depth, so the mid-line
 * runs from t/2 to deckDepthMm - t/2. Otherwise it is the mid-line depth.
 * lapFlatMm with ribsPerSheet: one valley in each sheet is the side lap, with
 * its own width and no stiffener; bottomFlatMm is then the average valley.
 */
export const deckProfileDefaults = Object.freeze({
  name:'H50W1000', pitchMm:1000/3, topFlatMm:135, bottomFlatMm:135,
  deckDepthMm:50, nominalThicknessMm:1.15, coatingDeductionMm:0.04,
  designThicknessMm:1.11, slabTotalDepthMm:160,
  steelDensityKgM3:7850, concreteUnitWeightKnM3:24,
  meshMiscPercent:2, steelModulusMpa:203000,
  steelFyMPa:350, steelPoissonRatio:0.3,
  insideRadiusMm:2, fastenerSpacingMm:500,
  deckFastenedToSupport:false,
  shearStudDiameterMm:19, shearStudHeightMm:120, shearStudSpacingMm:500,
  shearStudMaterialCode:'5.6',
});
const finite = v => typeof v === 'number' && Number.isFinite(v);
export function designBaseThicknessMm(profile) {
 const nominal=Number(profile.nominalThicknessMm),deduction=Number(profile.coatingDeductionMm)
 if(!Number.isFinite(nominal)||!Number.isFinite(deduction)||nominal<=0||deduction<0||nominal<=deduction) throw Error('Nominal thickness must exceed nonnegative coating deduction.')
 return nominal-deduction
}
const stiffenerOf=(profile,side,flat,h)=>{
 const [w,a,d]=['Width','Face','Depth'].map(x=>profile[side+'Stiffener'+x+'Mm'])
 if(!w&&!a&&!d)return null
 if(![w,a,d].every(finite)||a<=0||d<=0||w<a||w>=flat||d>=h/2)throw new Error('Check the longitudinal stiffener: face ≤ opening < flat width, height < half the deck depth.')
 return {widthMm:w,faceMm:a,depthMm:d}
}
export function deckProfileGeometry(profile) {
  const p=Number(profile.pitchMm), wt=Number(profile.topFlatMm),
    wb=Number(profile.bottomFlatMm), h=Number(profile.deckDepthMm),
    t=Number(profile.nominalThicknessMm)-Number(profile.coatingDeductionMm), H=Number(profile.slabTotalDepthMm),
    rho=Number(profile.steelDensityKgM3), gamma=Number(profile.concreteUnitWeightKnM3);
  designBaseThicknessMm(profile);
  if (![p,wt,wb,h,t,H,rho,gamma].every(finite) ||
    Math.min(p,wt,wb,h,t,rho,gamma)<=0 || H<=h ||
    wt+wb>=p || t>=h/3)
    throw new Error('Invalid deck geometry: check pitch, flat widths, depth and thickness.');
  const offset=(p-wt-wb)/2;
  if (offset <= t) throw new Error('Rib slope projection must exceed sheet thickness.');
  const outside=profile.depthReference==='outside',yb=outside?t/2:0,yt=outside?h-t/2:h;
  const top=stiffenerOf(profile,'top',wt,h),bottom=stiffenerOf(profile,'bottom',wb,h);
  const n=Number(profile.ribsPerSheet)||1,lap=n>1&&finite(profile.lapFlatMm)&&(bottom||Math.abs(profile.lapFlatMm-wb)>1e-9)?profile.lapFlatMm:null;
  const inner=lap===null?wb:(n*wb-lap)/(n-1);
  if(lap!==null&&(lap<=0||inner<=0||bottom&&bottom.widthMm>=inner))throw new Error('Check the side-lap valley width and the number of ribs per sheet.');
  // Four corners of a stiffener centred at c; dir -1 is a groove in the crest.
  const rib=(c,s,y,dir)=>s?[[c-s.widthMm/2,y],[c-s.faceMm/2,y+dir*s.depthMm],[c+s.faceMm/2,y+dir*s.depthMm],[c+s.widthMm/2,y]]:[];
  const crestIn=rib(0,top,yt,-1).slice(2),crestOut=rib(p,top,yt,-1).slice(0,2);
  const valley=(w,s)=>[[p/2-w/2,yb],...rib(p/2,s,yb,1),[p/2+w/2,yb]];
  const left=[...(top?[[0,yt-top.depthMm]]:[[0,yt]]),...crestIn,[wt/2,yt]],right=[[p-wt/2,yt],...crestOut,top?[p,yt-top.depthMm]:[p,yt]];
  const foot=[wt/2+offset,yb],foot2=[p-wt/2-offset,yb];
  const points=[...left,...valley(wb,bottom),...right];
  const chain=(list,kind,weight=1)=>list.slice(1).map(([x2,y2],i)=>{
    const [x1,y1]=list[i],dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
    return {kind,weight,x1,y1,x2,y2,dx,dy,length,midY:(y1+y2)/2, area:t*length*weight};
  });
  const segments=[...chain(left,'top'),...chain([[wt/2,yt],foot],'web'),
    ...chain(valley(inner,bottom),'bottom',lap===null?1:(n-1)/n),...(lap===null?[]:chain(valley(lap,null),'bottom',1/n)),
    ...chain([foot2,[p-wt/2,yt]],'web'),...chain(right,'top')];
  const flanges={top:[{widthMm:wt,stiffener:top,weight:1,yMm:yt,inward:-1}],
    bottom:[{widthMm:inner,stiffener:bottom,weight:lap===null?1:(n-1)/n,yMm:yb,inward:1},...(lap===null?[]:[{widthMm:lap,stiffener:null,weight:1/n,yMm:yb,inward:1,lap:true}])]};
  const webLengthMm=Math.hypot(offset,yt-yb),webAngleDeg=Math.atan2(yt-yb,offset)*180/Math.PI;
  const developedLengthMm=segments.reduce((a,s)=>a+s.length*s.weight,0);
  const areaPitch=segments.reduce((a,s)=>a+s.area,0);
  const centroidY=segments.reduce((a,s)=>a+s.area*s.midY,0)/areaPitch;
  const inertiaPitch=segments.reduce((a,s)=>a+
    s.area*Math.pow(s.midY-centroidY,2)
    +s.area*(s.dy*s.dy+t*t*(s.dx/s.length)**2)/12,0);
  const widthFactor=1000/p;
  const steelAreaMm2M=areaPitch*widthFactor;
  const steelInertiaMm4M=inertiaPitch*widthFactor;
  const concreteBelowInterfaceMm2Pitch=segments.reduce((a,s)=>a+
    (s.y1+s.y2)/2*s.dx*s.weight,0);
  const concreteAreaMm2Pitch=H*p-concreteBelowInterfaceMm2Pitch;
  const concreteVolumeM3M2=concreteAreaMm2Pitch/(p*1000);
  const concreteVolumeFactor=concreteVolumeM3M2/(H/1000);
  const deckMassKgM2=steelAreaMm2M/1000* rho/1000;
  const deckWeightKnM2=deckMassKgM2*9.80665/1000;
  return {
    points,segments,flanges,webLengthMm,webAngleDeg,webTopMm:yt,webBottomMm:yb,webOffsetMm:offset,developedLengthMm,designThicknessMm:t,
    gross:{areaMm2M:steelAreaMm2M,centroidYmm:centroidY,inertiaMm4M:steelInertiaMm4M,
      inertiaCm4M:steelInertiaMm4M/1e4,
      sectionModulusTopMm3M:steelInertiaMm4M/(h-centroidY),
      sectionModulusBottomMm3M:steelInertiaMm4M/centroidY},
    concrete:{volumeM3M2:concreteVolumeM3M2,volumeFactor:concreteVolumeFactor,
      wetWeightKnM2:concreteVolumeM3M2*gamma},
    steel:{massKgM2:deckMassKgM2,weightKnM2:deckWeightKnM2},
    notes:[
      'Check the flat widths, stiffeners and bend radius against the roll-formed sheet.',
      'Coated nominal minus coating deduction yields uncoated base steel thickness; do not confuse with AISI 95% minimum delivered-thickness tolerance.',
      'Gross thin-walled centerline only: effective section and buckling resistance NOT calculated.',
      'Steel density mass per m² includes developed flute length; including longitudinal stiffeners, without coating.',
      'Concrete volume uses idealized sharp-corner interface; subtract neither actual steel displacement nor profiled embossment.',
      'Composite strength, shear bond and ductility cannot be inferred from this gross geometry.',
    ],
  };
}
