/**
 * Headed studs on the supporting beams, ANSI/SDI C-2017 Appendix 4: positive
 * moment of the slab with the deck ends anchored by studs. mm, MPa, per 1 m.
 *
 * Studs are welded in the valleys, so the spacing along the beam is a multiple
 * of the rib pitch: the entered spacing is rounded up to the next valley.
 */
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/** SDI C-2017 A4.1: 19 mm (3/4 in) or 22 mm (7/8 in) only. */
export const sdiStudDiameter=d=>Math.abs(d-19.05)<=.3||Math.abs(d-22.2)<=.3
export function studLayout(profile){
 const pitch=Number(profile?.pitchMm),d=profile?.shearStudDiameterMm,height=profile?.shearStudHeightMm,entered=profile?.shearStudSpacingMm
 const perRib=profile?.shearStudsPerRib??1
 if(![pitch,d,height,entered,perRib].every(pos))return null
 const ribs=Math.max(1,Math.ceil(entered/pitch-1e-6)),spacingMm=ribs*pitch
 return {d,height,entered,perRib,pitch,ribs,spacingMm,perM:perRib*1000/spacingMm}
}
/**
 * Eqs. A4-4 to A4-10. MnoKnM is the nominal moment without studs.
 * Qn follows Eq. A4-8; the tensile strength of the shank Asa Fu is an added upper bound.
 */
export function studMomentStrength({geometry,profile,layout,fcMPa,EcMPa,FyMPa,FuMPa,MnoKnM}={}){
 const H=Number(profile?.slabTotalDepthMm),As=geometry?.gross?.areaMm2M,dMm=H-geometry?.gross?.centroidYmm
 if(!layout||![As,dMm,fcMPa,EcMPa,FyMPa,FuMPa,MnoKnM].every(pos))return null
 const perM=1000/Number(profile.pitchMm),area=kind=>geometry.segments.filter(s=>s.kind===kind).reduce((a,s)=>a+s.area,0)*perM
 const Awebs=area('web'),Abf=area('bottom'),Asa=Math.PI*layout.d**2/4
 const aMm=As*FyMPa/(.85*fcMPa*1000),MnuKnM=As*FyMPa*(dMm-aMm/2)/1e6
 const FTkN=FyMPa*(As-Awebs/2-Abf)/1000,QconcreteKn=.5*Asa*Math.sqrt(fcMPa*EcMPa)/1000,QsteelKn=Asa*FuMPa/1000
 const QnKn=Math.min(QconcreteKn,QsteelKn),Nsu=Math.max(0,FTkN)/QnKn,share=Nsu>0?Math.min(1,layout.perM/Nsu):1
 return {As,Awebs,Abf,Asa,dMm,aMm,MnuKnM,MnoKnM,FTkN,QconcreteKn,QsteelKn,QnKn,Nsu,Ns:layout.perM,share,
  MnKnM:share>=1?MnuKnM:MnoKnM+(MnuKnM-MnoKnM)*share}
}
/** Ratios required/provided; the first five follow AISC 360 §I3.2c and §I8, the last one SDI A4.3. */
export function studDetailing(profile,layout){
 const H=Number(profile.slabTotalDepthMm),h=Number(profile.deckDepthMm),rib=(Number(profile.bottomFlatMm)+Number(profile.pitchMm)-Number(profile.topFlatMm))/2
 const item=(id,required,provided)=>({id,required,provided,ratio:provided>0?required/provided:99})
 return [item('PROJECTION',h+38,layout.height),item('COVER',13,H-layout.height),item('SLENDER',4*layout.d,layout.height),
  item('RIB',50,rib),item('MIN_SPACING',4*layout.d,layout.spacingMm),item('MAX_SPACING',layout.spacingMm,914)]
}
