/**
 * Pieces of one solved span on which only the uniform load acts. A span with a
 * point load is split at the load, so M(x) = M0 + V0·x − w·x²/2 holds on each
 * piece (x measured from the left support) and V jumps by P between pieces.
 * A load at x = 0 or x = L is the limit of a load just inside the support: the
 * shear on the outer side of the load is kept as a zero-length piece.
 */
export function spanSegments(span){
 const {lengthM:L,MstartKnM:M0,VstartKn:V0,uniformLoadKnM:w,pointLoad:p}=span
 if(!p)return [{from:0,to:L,M0,V0,w}]
 return [{from:0,to:p.aM,M0,V0,w},{from:p.aM,to:L,M0:M0+p.PKn*p.aM,V0:V0-p.PKn,w}]
}
export const segmentMoment=(s,x)=>s.M0+s.V0*x-s.w*x*x/2
export const segmentShear=(s,x)=>s.V0-s.w*x
/** Interior point of zero shear in the segment, or null. */
export function segmentZeroShear(s){
 if(!(s.w>0))return null
 const x=s.V0/s.w
 return x>s.from&&x<s.to?x:null
}
/** M and V at x of a solved span. At the point load itself `side` picks the side of the load. */
export function spanMoment(s,x){
 const p=s.pointLoad
 return s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2-(p&&x>p.aM?p.PKn*(x-p.aM):0)
}
export function spanShear(s,x,side='left'){
 const p=s.pointLoad
 return s.VstartKn-s.uniformLoadKnM*x-(p&&(x>p.aM||(x===p.aM&&side==='right'))?p.PKn:0)
}
