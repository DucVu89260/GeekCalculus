import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {aisiEffectiveWidth,aisiDeckEffectivePair} from '../aisiDeckEffectiveWidth.js'
import {aisiDeckWebCrippling,deckSupportReactionEnvelope} from '../aisiDeckWebCrippling.js'
import {sdiPrequalifiedPositiveMoment,sdiNegativeMomentTopRebar} from '../sdiCompositeMoment.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors as F} from '../designStageActions.js'
import {constructionDefaultLoads as C} from '../stageLoadCases.js'
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`)
const profile={...deckProfileDefaults},geometry=deckProfileGeometry(profile)
test('AISI Appendix 1 1.1: stiffened plate ρ and b from source formula',()=>{
 const x=aisiEffectiveWidth({widthMm:100,tMm:1,fMPa:300,EMPa:200000,nu:.3,k:4})
 const Fcr=4*Math.PI**2*200000/(12*(1-.3**2))*(1/100)**2
 const lambda=Math.sqrt(300/Fcr),rho=lambda<=.673?1:(1-.22/lambda)/lambda
 close(x.FcrMPa,Fcr);close(x.effectiveWidthMm,100*rho)
 assert.ok(x.effectiveWidthMm<100)
 const stock=aisiEffectiveWidth({widthMm:20,tMm:1,fMPa:300,EMPa:200000,k:4})
 close(stock.rho,1)
})
test('Ideal sharp-corner trapezoid iterative AISI local S+ and S- are finite, reduced vs gross',()=>{
 const p=aisiDeckEffectivePair(geometry,profile,{FyMPa:275,EMPa:203000})
 assert.equal(p.status,'PRELIMINARY_EWM')
 assert.ok(p.positive.effectiveSectionModulusMm3M>0)
 assert.ok(p.negative.effectiveSectionModulusMm3M>0)
 assert.ok(p.positive.inertiaMm4M>0)
 assert.ok(p.positive.areaMm2M<=geometry.gross.areaMm2M+1e-6)
 assert.ok(p.negative.areaMm2M<=geometry.gross.areaMm2M+1e-6)
 assert.ok(p.positive.iterations<=80)
 assert.equal(p.positive.webs.length,2)
 assert.ok(p.positive.phiMlocalKnMPerM>0)
})
test('AISI EWM explicitly refuses holes, lips, missing valid Fy',()=>{
 const x=aisiDeckEffectivePair(geometry,profile,{FyMPa:275,hasHoles:true})
 assert.equal(x.status,'REVIEW_REQUIRED')
 assert.equal(aisiEffectiveWidth({widthMm:10,tMm:0,fMPa:275}).status,'INVALID_INPUT')
})
test('AISI S100 G5-5 unfastened EOF numerical equation and per-metre web count',()=>{
 const p=aisiDeckWebCrippling({tMm:1,FyMPa:300,webFlatMm:60,bearingMm:100,
  insideRadiusMm:2,webAngleDeg:70,pitchMm:200,loadCase:'EOF',fastened:false})
 const expected=3*300*Math.sin(70*Math.PI/180)*(1-.04*Math.sqrt(2))*
  (1+.29*Math.sqrt(100))*(1-.028*Math.sqrt(60))
 close(p.PnPerWebN,expected,1e-6)
 close(p.websPerM,10)
 close(p.availableKnPerM,expected*10*.6/1000,1e-6)
 assert.equal(p.status,'GEOMETRIC_G5_SCREEN')
})
test('G5-5 limits and fastened qualification block unverified cases',()=>{
 const base={tMm:1,FyMPa:300,webFlatMm:50,bearingMm:100,insideRadiusMm:2,
 webAngleDeg:70,pitchMm:250,loadCase:'IOF',fastened:false}
 assert.equal(aisiDeckWebCrippling({...base,webFlatMm:210}).status,'NOT_APPLICABLE')
 assert.equal(aisiDeckWebCrippling({...base,fastened:true}).status,'REVIEW_REQUIRED')
 assert.equal(aisiDeckWebCrippling({...base,bearingMm:10}).status,'NOT_APPLICABLE')
})
test('Reaction envelope preserves support-case location independent of V extrema',()=>{
 const d={steel:.082,concrete:2.52,reinforcement:.052}
 const e=designDeckComboEnvelope({stage:'construction',dead:d,loads:C,
   spansM:[2.5,2.5,2.5],factors:F.construction})
 const r=deckSupportReactionEnvelope(e)
 assert.equal(r.supports.length,4)
 assert.equal(r.supports[0].type,'END')
 assert.equal(r.supports[1].type,'INTERIOR')
 assert.ok(r.supports.every(s=>Number.isFinite(s.reactionKn)))
})
test('SDI positive K*My requires qualified profile and returns valid cracked NA / strength',()=>{
 const input={qualifiedK:true,qualifiedProfile:true,K:.85,FyMPa:275,fcMPa:30,
   sourceReference:'Manufacturer prequalified profile K/embossment report'}
 const r=sdiPrequalifiedPositiveMoment(geometry,profile,input)
 assert.equal(r.status,'QUALIFIED_PREQUALIFIED_SECTION')
 close(r.availableKnMPerM,.85*.85*275*r.IcrMm4M/(profile.slabTotalDepthMm-r.crackedNeutralAxisFromTopMm)/1e6)
 assert.ok(r.crackedNeutralAxisFromTopMm<profile.slabTotalDepthMm-profile.deckDepthMm)
 assert.equal(sdiPrequalifiedPositiveMoment(geometry,profile,{...input,qualifiedK:false}).status,'REVIEW_REQUIRED')
})
test('Negative bending top rebar on ribbed concrete: equilibrium and tension-control guard',()=>{
 const p=sdiNegativeMomentTopRebar(profile,{fcMPa:30,rebarFyMPa:420,
  barDiameterMm:10,barSpacingMm:200,topCoverMm:25,
  continuityVerified:true,developmentVerified:true})
 assert.equal(p.status,'TENSION_CONTROLLED_FLEXURE')
 const As=Math.PI*10**2/4*1000/200
 close(p.AsMm2M,As)
 assert.ok(p.availableKnMPerM>0)
 assert.ok(p.aMm<profile.slabTotalDepthMm)
 assert.equal(sdiNegativeMomentTopRebar(profile,{fcMPa:30}).status,'REVIEW_REQUIRED')
})
test('Table G5-5 R/t limit covers end and interior rows of each loading group',()=>{
 const base={tMm:1,FyMPa:300,webFlatMm:50,bearingMm:100,webAngleDeg:70,pitchMm:250,
  fastenerSpacingMm:300,connectionVerified:true}
 for(const [fastened,loadCase,limit] of [[false,'EOF',20],[false,'IOF',20],[false,'ETF',5],[false,'ITF',5],
  [true,'EOF',20],[true,'IOF',20],[true,'ETF',10],[true,'ITF',10]]){
  assert.equal(aisiDeckWebCrippling({...base,fastened,loadCase,insideRadiusMm:limit}).status,'GEOMETRIC_G5_SCREEN')
  assert.equal(aisiDeckWebCrippling({...base,fastened,loadCase,insideRadiusMm:limit+.1}).status,'NOT_APPLICABLE')
 }
})
test('AISI 1.1.2(a) deep web (ho/bo > 4) uses b2 = be/(1+psi) - b1',()=>{
 const p={...profile,topFlatMm:12,bottomFlatMm:60,pitchMm:200,deckDepthMm:100,slabTotalDepthMm:200}
 const s=aisiDeckEffectivePair(deckProfileGeometry(p),p,{FyMPa:350,EMPa:203000}).positive
 const w=s.webs[0],be=w.rho*Math.hypot(64,100)
 assert.ok(w.rho<1)
 close(w.b1Mm,be/(3+w.psi),1e-6)
 close(w.b2Mm,Math.min(be/(1+w.psi)-w.b1Mm,w.compressedLengthMm-w.b1Mm),1e-6)
})
test('Negative moment compression block uses real rib width (wb to pitch - wt), not full width at the crest',()=>{
 const input={fcMPa:30,rebarFyMPa:400,barDiameterMm:12,barSpacingMm:100,topCoverMm:25,
  continuityVerified:true,developmentVerified:true}
 const r=sdiNegativeMomentTopRebar(profile,input)
 // Independent quadratic: rib 405 mm/m at soffit to 595 mm/m at y = 50 mm.
 const T=Math.PI*144/4*10*400,target=T/(.85*30),slope=(595-405)/50
 const a=(-405+Math.sqrt(405**2+2*slope*target))/slope
 assert.ok(a<50)
 close(r.aMm,a,1e-6)
 const yc=(405*a*a/2+slope*a**3/3)/target
 close(r.availableKnMPerM,.9*T*(160-25-6-yc)/1e6,1e-6)
 // Block reaching the topping: rib area (405+595)/2*50 = 25000 mm2/m, then 1000 mm/m.
 const deep=sdiNegativeMomentTopRebar({...profile,slabTotalDepthMm:220},{...input,barDiameterMm:16,barSpacingMm:120})
 const area=Math.PI*256/4*1000/120*400/(.85*30)
 assert.ok(area>25000)
 close(deep.aMm,50+(area-25000)/1000,1e-6)
})
