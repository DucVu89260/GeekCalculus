const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/**
 * Straight development length of the top bars in tension, ACI 318-19 Table
 * 25.4.2.3, uncoated bars, and the Class B lap 1.3 ld of Table 25.5.2.1.
 * psi_t is 1.0 because less than 300 mm of concrete is cast below the bar.
 */
export function topBarDevelopment({diameterMm:db,spacingMm:s,coverMm:c,fyMPa:fy,fcMPa,lambda=1,depthMm=0}){
 if(![db,s,c,fy,fcMPa,lambda].every(pos))return null
 const psiG=fy<=420?1:fy<=550?1.15:1.3,psiT=depthMm>300?1.3:1
 const good=s-db>=2*db&&c>=db,small=db<=19
 const coefficient=good?(small?2.1:1.7):(small?1.4:1.1)
 const ld=Math.max(300,fy*psiT*psiG/(coefficient*lambda*Math.min(8.3,Math.sqrt(fcMPa)))*db)
 return {ldMm:ld,lapMm:Math.max(300,1.3*ld),psiG,psiT,coefficient}
}
