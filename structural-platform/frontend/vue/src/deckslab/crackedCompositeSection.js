/**
 * SDI C-2017 Appendix 5 steel-transformed cracked section, only if the
 * neutral axis lies entirely within solid topping above the deck crest.
 * Reference benchmark: Seattle Municipal Tower structural calculation
 * (W2-36 FormLok) reports ycc=1.16 in, Icr=3.03 in^4/ft.
 * Units must be self-consistent: inch, inch²/ft, inch⁴/ft or SI equivalents.
 *
 * This is a SECTION PROPERTY, not a qualification of steel-concrete shear bond
 * or a verified floor-deck strength. No resistance approval is inferred.
 */
export function crackedSteelTransformedSlabSection({
  steelAreaPerWidth, fullSteelInertiaPerWidth, stripWidth,
  deckCentroidDepth, concreteCover, steelModulus, concreteModulus,
}) {
  const vals=[steelAreaPerWidth,fullSteelInertiaPerWidth,stripWidth,
    deckCentroidDepth,concreteCover,steelModulus,concreteModulus];
  if(vals.some(v=>!Number.isFinite(v)||v<=0))
    throw Error('All transformed-section inputs must be finite positive numbers.');
  const n=steelModulus/concreteModulus;
  const As=steelAreaPerWidth,b=stripWidth,d=deckCentroidDepth;
  // b*y²/(2n) = As*(d-y). Stable positive solution.
  const A=b/(2*n),B=As,C=-As*d;
  const discriminant=B*B-4*A*C;
  const ycc=(2*As*d)/(B+Math.sqrt(discriminant));
  if(ycc>concreteCover+1e-9)
    return {status:'OUTSIDE_TOPPING',reason:'NA is below concrete topping; use full rib-concrete compression geometry.'};
  const ycs=d-ycc;
  const Icr=(b*ycc**3)/(3*n)+fullSteelInertiaPerWidth+As*ycs*ycs;
  return {status:'COMPUTED',modularRatio:n,neutralAxisFromTop:ycc,
    steelCentroidToNA:ycs,crackedInertiaTransformedToSteel:Icr,
    qualifier:'Partial composite geometric properties only; concrete topping in compression, perfect bond assumed for stiffness. Strength requires separate SDI qualification.'};
}
