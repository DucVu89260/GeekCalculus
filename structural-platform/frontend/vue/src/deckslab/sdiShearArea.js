/**
 * Concrete shear area Ac per 1 m, ANSI/SDI C-2017 Figure 2-1.
 * One pitch: the concrete inside the rib, plus the block above the crest whose
 * sides continue the deck web lines up to the slab surface. When neighbouring
 * blocks would overlap, the width at the slab surface is limited to the pitch.
 */
export function sdiShearArea(profile){
 const p=Number(profile?.pitchMm),wt=Number(profile?.topFlatMm),wb=Number(profile?.bottomFlatMm)
 const h=Number(profile?.deckDepthMm),H=Number(profile?.slabTotalDepthMm)
 if(![p,wt,wb,h,H].every(x=>Number.isFinite(x)&&x>0)||H<=h||wt+wb>p)return null
 const crestMm=p-wt,spread=(p-wt-wb)/2/h,freeTopMm=crestMm+2*spread*(H-h)
 const topMm=Math.min(p,freeTopMm)
 const ribMm2=(wb+crestMm)/2*h,upperMm2=(crestMm+topMm)/2*(H-h)
 return {crestMm,topMm,overlap:freeTopMm>p,ribMm2,upperMm2,AcMm2M:(ribMm2+upperMm2)*1000/p}
}
