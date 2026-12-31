/**
 * Strength-of-materials checks for decks and slabs outside the SDI or AISI
 * formula limits. Equilibrium, plane sections and linear elastic stresses only.
 */
import {sdiConcreteModulus} from './lrfdResistanceFactors.js'
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/** AISI S100-16 §B4.2 and §A1.2(c), rational engineering analysis of members. */
export const RATIONAL_PHI=.8
/**
 * Positive moment of the cracked section transformed to steel, per 1 m. Concrete
 * works in compression only and only above the deck crest. The moment is limited
 * by first yield at the deck soffit and by 0.85 f'c at the slab surface.
 */
export function elasticCompositeMoment(geometry,profile,{fcMPa,FyMPa,K=1,phiS=.85,phiC=.65}={}){
 const H=Number(profile?.slabTotalDepthMm),hc=H-Number(profile?.deckDepthMm),Es=Number(profile?.steelModulusMpa),b=1000
 const As=geometry?.gross?.areaMm2M,Is=geometry?.gross?.inertiaMm4M,d=H-geometry?.gross?.centroidYmm
 if(![H,hc,Es,As,Is,d,fcMPa,FyMPa,K].every(pos))return null
 const Ec=sdiConcreteModulus(fcMPa,Number(profile.concreteUnitWeightKnM3)),n=Es/Ec
 let y=n*As/b*(Math.sqrt(1+2*b*d/(n*As))-1),depth=y
 // Neutral axis below the crest: the whole topping is compressed.
 if(y>hc){depth=hc;y=(b*hc*hc/(2*n)+As*d)/(b*hc/n+As)}
 const Icr=b*depth**3/(12*n)+b*depth/n*(y-depth/2)**2+Is+As*(d-y)**2
 const steelKnM=FyMPa*Icr/(H-y)/1e6,concreteKnM=.85*fcMPa*n*Icr/y/1e6
 return {H,hc,Es,Ec,n,b,As,Is,d,y,depth,Icr,K,FyMPa,fcMPa,phiS,phiC,steelKnM,concreteKnM,
  availableKnM:Math.min(phiS*K*steelKnM,phiC*concreteKnM),
  governs:phiS*K*steelKnM<=phiC*concreteKnM?'STEEL':'CONCRETE'}
}
/** Longitudinal shear stress between deck and concrete, tau = V As (d - y) / (I u), V in kN/m. */
export function interfaceShearStress(section,VKnPerM,geometry,pitchMm){
 const u=1000*geometry.developedLengthMm/pitchMm
 return VKnPerM*1000*section.As*(section.d-section.y)/(section.Icr*u)
}
/**
 * One web over a bearing length N as a pin-ended strip of length h and width N,
 * no load spread. The load enters through the bend with eccentricity R + t/2.
 */
export function webStripStrength({tMm:t,FyMPa,EMPa,nu=.3,webMm:h,bearingMm:N,radiusMm:R,webAngleDeg}){
 if(![t,FyMPa,EMPa,h,N,webAngleDeg].every(pos)||!(R>=0)||webAngleDeg>90)return null
 const e=R+t/2,yieldN=FyMPa*t*N/(1+6*e/t),bucklingN=Math.PI**2*EMPa*t**3*N/(12*(1-nu*nu)*h*h)
 return {e,yieldN,bucklingN,PnPerWebN:Math.min(yieldN,bucklingN)*Math.sin(webAngleDeg*Math.PI/180)}
}
