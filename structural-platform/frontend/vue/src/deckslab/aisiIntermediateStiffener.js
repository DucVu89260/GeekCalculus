/**
 * AISI S100-16 Appendix 1 §1.4.1 and §1.4.1.1: uniformly compressed stiffened
 * element with one intermediate stiffener at mid-width. The effective width
 * be = rho Ag/t replaces the whole element and acts at its centroid, so it may
 * exceed the flat width. `webMm` is the width of the adjoining web.
 */
export function stiffenerProperties({widthMm:w,faceMm:a,depthMm:d},t){
 const leg=Math.hypot((w-a)/2,d)
 return {lengthMm:a+2*leg,legMm:leg,AsMm2:t*(a+2*leg),IspMm4:t*(a*d*d+2*leg*d*d/3),firstMoment:t*(a*d+leg*d)}
}
export function stiffenedFlangeWidth({widthMm:bo,stiffener,tMm:t,webMm:h,fMPa,EMPa,nu=.3}){
 const s=stiffenerProperties(stiffener,t),bp=(bo-stiffener.widthMm)/2,n=1
 const Ag=t*2*bp+s.AsMm2,gamma=10.92*s.IspMm4/(bo*t**3),delta=s.AsMm2/(bo*t)
 const beta=(1+gamma*(n+1))**.25
 const kloc=4*(bo/bp)**2,kd=((1+beta**2)**2+gamma*(1+n))/(beta**2*(1+delta*(n+1)))
 const R=bo/h<1?2:Math.max(.5,(11-bo/h)/5),k=Math.min(R*kd,kloc)
 const FcrMPa=k*Math.PI**2*EMPa/(12*(1-nu*nu))*(t/bo)**2,lambda=Math.sqrt(fMPa/FcrMPa)
 const rho=lambda<=.673?1:(1-.22/lambda)/lambda
 return {status:'COMPUTED',stiffened:true,bo,bp,h,AsMm2:s.AsMm2,IspMm4:s.IspMm4,AgMm2:Ag,gamma,delta,beta,kloc,kd,R,k,
  mode:R*kd<=kloc?'DISTORTIONAL':'LOCAL',FcrMPa,lambda,rho,effectiveWidthMm:rho*Ag/t,centroidOffsetMm:s.firstMoment/Ag,
  clause:'AISI S100-16 Appendix 1 §1.4.1, §1.4.1.1'}
}
