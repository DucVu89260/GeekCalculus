/**
 * DeckSlab Module Specification v1 — thin-wall gross profile geometry.
 * Idealized sharp-corner trapezoid, one pitch; no embossments, corner radii,
 * coatings, stiffeners or effective-width reductions. Not a resistance solver.
 * Geometry axis: x horizontal (mm) and y from bottom flute (mm).
 */
export const deckProfileDefaults = Object.freeze({
  name:'H50W1000', pitchMm:1000/3, topFlatMm:135, bottomFlatMm:135,
  deckDepthMm:50, nominalThicknessMm:1.15, coatingDeductionMm:0.04,
  designThicknessMm:1.11, slabTotalDepthMm:160,
  steelDensityKgM3:7850, concreteUnitWeightKnM3:24,
  meshMiscPercent:2, steelModulusMpa:203000,
  steelFyMPa:350, steelPoissonRatio:0.3,
  insideRadiusMm:2, fastenerSpacingMm:500,
  deckFastenedToSupport:false, fasteningConnectionVerified:false,
  shearStudDiameterMm:19, shearStudHeightMm:120, shearStudSpacingMm:500,
  shearStudMaterialCode:'AWS_TYPE_B',
});
const finite = v => typeof v === 'number' && Number.isFinite(v);
export function designBaseThicknessMm(profile) {
 const nominal=Number(profile.nominalThicknessMm),deduction=Number(profile.coatingDeductionMm)
 if(!Number.isFinite(nominal)||!Number.isFinite(deduction)||nominal<=0||deduction<0||nominal<=deduction) throw Error('Nominal thickness must exceed nonnegative coating deduction.')
 return nominal-deduction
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
  const points=[[0,h],[wt/2,h],[wt/2+offset,0],[wt/2+offset+wb,0],[p-wt/2,h],[p,h]];
  const segments=points.slice(1).map(([x2,y2],i)=>{
    const [x1,y1]=points[i],dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
    return {x1,y1,x2,y2,dx,dy,length,midY:(y1+y2)/2, area:t*length};
  });
  const developedLengthMm=segments.reduce((a,s)=>a+s.length,0);
  const areaPitch=segments.reduce((a,s)=>a+s.area,0);
  const centroidY=segments.reduce((a,s)=>a+s.area*s.midY,0)/areaPitch;
  const inertiaPitch=segments.reduce((a,s)=>a+
    s.area*Math.pow(s.midY-centroidY,2)
    +s.area*(s.dy*s.dy+t*t*(s.dx/s.length)**2)/12,0);
  const widthFactor=1000/p;
  const steelAreaMm2M=areaPitch*widthFactor;
  const steelInertiaMm4M=inertiaPitch*widthFactor;
  const concreteBelowInterfaceMm2Pitch=segments.reduce((a,s)=>a+
    (s.y1+s.y2)/2*s.dx,0);
  const concreteAreaMm2Pitch=H*p-concreteBelowInterfaceMm2Pitch;
  const concreteVolumeM3M2=concreteAreaMm2Pitch/(p*1000);
  const concreteVolumeFactor=concreteVolumeM3M2/(H/1000);
  const deckMassKgM2=steelAreaMm2M/1000* rho/1000;
  const deckWeightKnM2=deckMassKgM2*9.80665/1000;
  return {
    points,segments,webOffsetMm:offset,developedLengthMm,designThicknessMm:t,
    gross:{areaMm2M:steelAreaMm2M,centroidYmm:centroidY,inertiaMm4M:steelInertiaMm4M,
      inertiaCm4M:steelInertiaMm4M/1e4,
      sectionModulusTopMm3M:steelInertiaMm4M/(h-centroidY),
      sectionModulusBottomMm3M:steelInertiaMm4M/centroidY},
    concrete:{volumeM3M2:concreteVolumeM3M2,volumeFactor:concreteVolumeFactor,
      wetWeightKnM2:concreteVolumeM3M2*gamma},
    steel:{massKgM2:deckMassKgM2,weightKnM2:deckWeightKnM2},
    notes:[
      'H50W1000 name / 50mm height / 1000mm coverage are grounded; the 135mm flat widths are provisional approximations, not verified from the supplied DWG.',
      'Coated nominal minus coating deduction yields uncoated base steel thickness; do not confuse with AISI 95% minimum delivered-thickness tolerance.',
      'Gross thin-walled centerline only: effective section and buckling resistance NOT calculated.',
      'Steel density mass per m² includes developed flute length; no extra coating/rib stiffener.',
      'Concrete volume uses idealized sharp-corner interface; subtract neither actual steel displacement nor profiled embossment.',
      'Composite strength, shear bond and ductility cannot be inferred from this gross geometry.',
    ],
  };
}
