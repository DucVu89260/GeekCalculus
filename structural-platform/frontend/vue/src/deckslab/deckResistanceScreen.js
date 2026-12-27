/**
 * Source-gated demand/capacity screening. Never infer SDI/AISI strength
 * from gross sectional properties, and never mark project/code compliance PASS.
 *
 * Enter factored available resistances per one-metre strip, not nominal Mn
 * unless factored using the applicable phi of the adopted code.
 */
export function screenDeckResistance(envelope,capacity){
  if(envelope?.status!=='ENVELOPE_ANALYSIS')
    return {status:'NOT_AVAILABLE',reason:'Calculate the load-pattern envelope first.'}
  const required=['momentPositiveKnMPerM','momentNegativeKnMPerM','shearKnPerM']
  if(!capacity?.confirmed || !String(capacity.sourceReference||'').trim() ||
    required.some(k=>!Number.isFinite(capacity[k])||capacity[k]<=0))
    return {status:'REVIEW_REQUIRED',reason:'Enter independently verified LRFD available resistances φMn+, φMn− and φVn, with profile-specific source and confirmation. Gross S and Z cannot substitute.'}
  const ex=envelope.governing
  const demands={
    positiveMoment:Math.max(0,ex.Mmax.value),
    negativeMoment:Math.max(0,-ex.Mmin.value),
    shear:Math.abs(ex.Vabs.value),
  }
  const checks=[
    {key:'M_PLUS',label:'Positive flexure',demand:demands.positiveMoment,available:capacity.momentPositiveKnMPerM,governing:ex.Mmax},
    {key:'M_MINUS',label:'Negative flexure',demand:demands.negativeMoment,available:capacity.momentNegativeKnMPerM,governing:ex.Mmin},
    {key:'V',label:'One-way shear',demand:demands.shear,available:capacity.shearKnPerM,governing:ex.Vabs},
  ].map(x=>({...x,ratio:x.demand/x.available}))
  const governing=checks.reduce((a,b)=>a.ratio>=b.ratio?a:b)
  return {status:'SCREENING_ONLY',checks,governing,sourceReference:capacity.sourceReference,
    passesNumericalScreen:governing.ratio<=1,
    warning:'Only a numeric screening of user-verified available resistances. Not a complete SDI/AISI design approval: other limit states, bond, web crippling, concentrated loading, long-term serviceability and negative-moment reinforcement remain unverified.'}
}
