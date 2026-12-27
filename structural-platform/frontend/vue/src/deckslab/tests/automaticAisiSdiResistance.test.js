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
