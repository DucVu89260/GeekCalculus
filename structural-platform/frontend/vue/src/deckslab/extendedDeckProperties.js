/**
 * Design-oriented geometric properties of a steel floor-deck pitch.
 * Thin-wall midline model: sharp corners, longitudinal stiffeners, no embossments.
 * These are GROSS properties only; they are not AISI S100 effective strengths.
 */
export function extendedDeckProperties(geometry, profile) {
  const t=Number(geometry.designThicknessMm)
  const pitch=Number(profile.pitchMm)
  const h=Number(profile.deckDepthMm)
  const segments=geometry.segments
  const A=geometry.gross.areaMm2M, ybar=geometry.gross.centroidYmm
  const factor=1000/pitch
  const xbar=pitch/2
  // Thin rectangular strips about the midline. For Iy and Ixy, the axes
  // reference one pitch, and the results are multiplied to 1m of coverage.
  let Iyy=0,Ixy=0
  for(const s of segments){
    const xc=(s.x1+s.x2)/2-xbar, yc=(s.y1+s.y2)/2-ybar
    const intrinsicIyy=s.area*(s.dx*s.dx+t*t*(s.dy/s.length)**2)/12
    const intrinsicIxy=s.area*(s.dx*s.dy-(t*t*s.dx*s.dy)/(s.length*s.length))/12
    Iyy+=s.area*xc*xc+intrinsicIyy
    Ixy+=s.area*xc*yc+intrinsicIxy
  }
  Iyy*=factor
  Ixy*=factor
  const Ixx=geometry.gross.inertiaMm4M
  const areaAtY=(neutral)=>{
    let below=0
    for (const s of segments){
      const ya=s.y1,yb=s.y2
      if(ya===yb){if(ya<=neutral)below+=s.area;continue}
      const fraction=Math.max(0,Math.min(1,(neutral-ya)/(yb-ya)))
      if(ya<yb)below+=s.area*fraction
      else below+=s.area*(1-fraction)
    }
    return below*factor
  }
  let lo=0,hi=h
  for(let i=0;i<75;i++){
    const mid=(lo+hi)/2
    if(areaAtY(mid)<A/2)lo=mid
    else hi=mid
  }
  const plasticNeutralAxisMm=(lo+hi)/2
  // Two-point Gauss quadrature on each straight segment with explicit
  // subdivision at the plastic neutral axis, integrates |y-yPNA| exactly.
  let plasticModulus=0
  for(const s of segments){
    const ya=s.y1,yb=s.y2
    const splits=[0,1]
    if(ya!==yb){const cross=(plasticNeutralAxisMm-ya)/(yb-ya);if(cross>0&&cross<1)splits.splice(1,0,cross)}
    for(let i=1;i<splits.length;i++){
      const a=splits[i-1],b=splits[i],mid=(a+b)/2
      plasticModulus+=s.area*(b-a)*Math.abs(ya+(yb-ya)*mid-plasticNeutralAxisMm)
    }
  }
  plasticModulus*=factor
  const mean=0.5*(Ixx+Iyy)
  const rad=Math.hypot(0.5*(Ixx-Iyy),Ixy)
  const webSegments=segments.filter(s=>s.kind==='web')
  const webLengthMm=webSegments.reduce((sum,s)=>sum+s.length,0)
  const J=segments.reduce((sum,s)=>sum+s.area*t*t/3,0)*factor
  return {
    pitchLocal:{IyyMm4M:Iyy,IxyMm4M:Ixy,
      I1Mm4M:mean+rad,I2Mm4M:mean-rad,
      rxMm:Math.sqrt(Ixx/A),ryPitchMm:Math.sqrt(Iyy/A),
      principalAngleDeg:0.5*Math.atan2(-2*Ixy,Iyy-Ixx)*180/Math.PI},
    steelFlexure:{
      plasticNeutralAxisMm,
      plasticModulusGrossMm3M:plasticModulus,
      elasticSectionTopMm3M:geometry.gross.sectionModulusTopMm3M,
      elasticSectionBottomMm3M:geometry.gross.sectionModulusBottomMm3M,
      torsionJThinwallMm4M:J,
      webDevelopedLengthMmPerPitch:webLengthMm,
      webProjectedDepthMm:geometry.webTopMm-geometry.webBottomMm,
      webFlatSlendernessApprox:webSegments.length?webLengthMm/webSegments.length/t:null,
      grossTensileStrainAtYield:null,
    },
    status:{
      effectiveInertia:'REVIEW_REQUIRED',
      effectiveSectionModulusPositive:'REVIEW_REQUIRED',
      effectiveSectionModulusNegative:'REVIEW_REQUIRED',
      localBuckling:'REVIEW_REQUIRED',
      distortionalBuckling:'REVIEW_REQUIRED',
      webCrippling:'REVIEW_REQUIRED',
      shearResistance:'REVIEW_REQUIRED',
      compositeShearBond:'REVIEW_REQUIRED',
    },
    scope:'Gross strip geometry. Pitch-local Iy/Ixy, not full-panel transverse bending rigidity. No AISI effective-width/DSM or certified SDI composite performance.',
  }
}
