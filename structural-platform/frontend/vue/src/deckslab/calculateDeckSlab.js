/**
 * GeekCalculus DeckSlab Phase A — 1 m design strip, simply-supported, uniform/center point actions.
 * Capacities/stiffness must be supplied by the responsible designer from verified SDI/manufacturer data.
 * Unprovided capacities are NOT assumed safe. Units are kN, m, mm, MPa and cm^4/m.
 */
const positive = (x) => Number.isFinite(Number(x)) && Number(x) > 0;
const number = (x) => Number(x);
function check(demand, capacity) {
  if (!positive(capacity)) return { demand, capacity: null, ratio: null, status: 'REVIEW_REQUIRED' };
  const ratio = demand / number(capacity);
  return { demand, capacity: number(capacity), ratio, status: ratio <= 1 ? 'PASS' : 'FAIL' };
}
export function calculateDeckSlab(p) {
  const required = ['spanM','totalDepthMm','deckDepthMm','concreteUnitWeight','concreteVolumeFactor','deckWeight','constructionLive','pointConstruction','superimposedDead','serviceLive'];
  for (const key of required) if (!Number.isFinite(Number(p[key]))) throw new Error('Invalid input: '+key);
  const L = number(p.spanM), H = number(p.totalDepthMm), hd = number(p.deckDepthMm);
  if (!(L>0 && H>hd && hd>0 && number(p.concreteVolumeFactor)>0 && number(p.concreteVolumeFactor)<=1
    && number(p.concreteUnitWeight)>0)) throw new Error('Invalid geometry or density');
  for (const key of ['deckWeight','constructionLive','pointConstruction','superimposedDead','serviceLive']) {
    if (number(p[key])<0) throw new Error('Negative load: '+key);
  }
  const unitWidth = 1;
  const deckD = number(p.deckWeight);
  const miscD = Number(p.additionalDead ?? 0);
  if (!Number.isFinite(miscD) || miscD < 0) throw new Error('Invalid additional dead load');
  const concreteD = number(p.concreteUnitWeight) * H/1000 * number(p.concreteVolumeFactor);
  const constructionLive = number(p.constructionLive);
  const point = number(p.pointConstruction);
  const loadFactor = p.method === 'LRFD';
  // SDI construction combinations: uniform and concentrated construction loads are separate alternatives.
  const deadConstruction = (loadFactor ? 1.6*concreteD+1.2*(deckD+miscD) : concreteD+deckD+miscD);
  const uniformConstruction = deadConstruction + (loadFactor ? 1.4 : 1)*constructionLive;
  const pointConstruction = (loadFactor ? 1.4 : 1)*point;
  const construction = {
    concreteWeight: concreteD,
    deadLoad: concreteD+deckD+miscD,
    uniform: { q: uniformConstruction, M: uniformConstruction*L*L/8, V: uniformConstruction*L/2 },
    concentrated: { q: deadConstruction, P: pointConstruction,
      M: deadConstruction*L*L/8+pointConstruction*L/4,
      V: deadConstruction*L/2+pointConstruction/2 },
  };
  // Form deck deflection: fresh concrete + steel dead weight, without transient construction load.
  const mm = L*1000, E = number(p.deckModulusMpa), I = number(p.deckInertiaCm4);
  construction.deflectionLimitMm = Math.min(mm/180,19);
  construction.deflectionMm = positive(E) && positive(I)
    ? 5*(concreteD+deckD+miscD)*Math.pow(mm,4)/(384*E*I*1e4) : null;
  construction.deflection = construction.deflectionMm === null
    ? {status:'REVIEW_REQUIRED',ratio:null}
    : check(construction.deflectionMm,construction.deflectionLimitMm);
  const Mconstruction = Math.max(construction.uniform.M,construction.concentrated.M);
  const Vconstruction = Math.max(construction.uniform.V,construction.concentrated.V);
  construction.bending = check(Mconstruction,p.deckMomentCapacity);
  construction.shear = check(Vconstruction,p.deckShearCapacity);
  construction.requiredMoment = Mconstruction;
  construction.requiredShear = Vconstruction;
  const serviceDead = concreteD + deckD + miscD + number(p.superimposedDead);
  const serviceLive = number(p.serviceLive);
  const serviceQ = loadFactor ? 1.2*serviceDead+1.6*serviceLive : serviceDead+serviceLive;
  const service = {
    dead: serviceDead, live: serviceLive, q: serviceQ,
    M:serviceQ*L*L/8, V:serviceQ*L/2,
  };
  service.bending=check(service.M,p.slabMomentCapacity);
  service.shear=check(service.V,p.slabShearCapacity);
  const Ec=number(p.slabEffectiveModulusMpa), Ie=number(p.slabEffectiveInertiaCm4);
  service.liveDeflectionMm=positive(Ec)&&positive(Ie)
    ? 5*serviceLive*Math.pow(mm,4)/(384*Ec*Ie*1e4) : null;
  service.shortTermDeflectionMm=positive(Ec)&&positive(Ie)
    ? 5*(serviceDead+serviceLive)*Math.pow(mm,4)/(384*Ec*Ie*1e4) : null;
  const limitRatio = positive(p.serviceLiveDeflectionRatio) ? number(p.serviceLiveDeflectionRatio) : 360;
  service.liveDeflectionLimitMm=mm/limitRatio;
  service.liveDeflection=service.liveDeflectionMm===null
    ? {status:'REVIEW_REQUIRED',ratio:null}
    :check(service.liveDeflectionMm,service.liveDeflectionLimitMm);
  // Even if all provided values pass, other design checks are still required.
  const states = [construction.bending,construction.shear,construction.deflection,service.bending,service.shear,service.liveDeflection];
  const overall = states.some(x=>x.status==='FAIL') ? 'FAIL'
    : states.some(x=>x.status==='REVIEW_REQUIRED') ? 'REVIEW_REQUIRED' : 'PRELIMINARY_PASS';
  return { construction, service, overall, assumptions:[
    'One-metre design strip, single simple span; no continuity/cantilever.',
    'LRFD or ASD demand calculated; capacity inputs must match selected method.',
    'Construction uniform and concentrated load cases checked separately.',
    'Concrete volume factor must come from actual deck profile/placement geometry.',
    'Shoring, ponding, local bearing/web crippling, anchorage, fire, diaphragm and long-term effects require separate verification.',
    'Composite slab capacity requires approved SDI method/manufacturer test data; deck sheet is not automatically effective reinforcement.',
  ] };
}
