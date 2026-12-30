import test from 'node:test'
import assert from 'node:assert/strict'
import {parseRebarDesignation,aciSlabReinforcement,sdiServiceShearBond,aciOneWayShear,aciPunchingShear,deckElasticDeflection} from '../sdiServiceLimitStates.js'
import {aisiConstructionInteraction,aisiMomentWebCripplingInteraction} from '../aisiConstructionInteractions.js'
import {solveDeckBeam} from '../beamAnalysis.js'
import {aisiG2UnstiffenedWebShear} from '../aisiDeckShear.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors as F} from '../designStageActions.js'
import {constructionDefaultLoads as C} from '../stageLoadCases.js'
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`)
const d={steel:.082,concrete:2.52,reinforcement:.052}
const env=designDeckComboEnvelope({stage:'construction',dead:d,loads:C,spansM:[2.5,2.5,2.5],factors:F.construction})
test('main reinforcing D10A200, D12@150 and Ø10a200 parse correctly',()=>{
 const x=parseRebarDesignation('D10A200')
 assert.equal(x.status,'PARSED')
 near(x.AsMm2M,Math.PI*100/4*5)
 assert.equal(parseRebarDesignation(' d12 @ 150 ').normalized,'D12A150')
 assert.equal(parseRebarDesignation('Ø10a200').status,'PARSED')
 assert.equal(parseRebarDesignation('D10A0').status,'INVALID_INPUT')
 assert.equal(parseRebarDesignation('D10A200x').status,'INVALID_INPUT')
})
test('ACI shrinkage check uses As provided and 0.0018 bh minimum',()=>{
 const r=aciSlabReinforcement({designation:'D10A200',slabDepthMm:130,coverMm:25})
 near(r.requiredShrinkageMm2M,234)
 assert.equal(r.providedAtLeastShrinkageMinimum,true)
 assert.equal(r.spacingLimitMm,450)
})
test('AISI H2 evaluates concurrent M,V at same section and refuses local-only strength',()=>{
 assert.equal(aisiConstructionInteraction({envelope:env,momentPlusAvailable:10,momentMinusAvailable:10,shearAvailable:10}).status,'REVIEW_REQUIRED')
 const r=aisiConstructionInteraction({envelope:env,momentPlusAvailable:10,momentMinusAvailable:10,shearAvailable:10,
  localFlexureVerified:true,globalFlexureVerified:true,distortionalVerified:true,shearVerified:true})
 assert.equal(r.status,'SCREENING_ONLY')
 assert.ok(r.governing.ratio>0)
 assert.ok(r.governing.caseId)
 assert.ok(r.governing.xM>=0&&r.governing.xM<=2.5)
})
test('AISI H3 source-gated per-web simultaneous support reaction and moment',()=>{
 assert.equal(aisiMomentWebCripplingInteraction({envelope:env}).status,'REVIEW_REQUIRED')
 const bySupport=Array.from({length:4},()=>({PnPerWebN:10000,phi:.9}))
 const r=aisiMomentWebCripplingInteraction({envelope:env,webResistanceBySupport:bySupport,
  nominalLocalMomentKnMPerM:20,websPerM:6,independentUnreinforcedWebsVerified:true})
 assert.equal(r.status,'SCREENING_ONLY')
 assert.equal(r.results.length,4)
 assert.ok(r.governing.ratio>=0)
 const ex=aisiMomentWebCripplingInteraction({envelope:env,webResistanceBySupport:bySupport,
  nominalLocalMomentKnMPerM:20,websPerM:6,independentUnreinforcedWebsVerified:true,
  interiorCompressionFlangeBraced:true,adjacentWebSpacingMm:200})
 assert.equal(ex.results[1].exemptFromH3,true)
})
test('qualified SDI longitudinal shear bond only; missing test remains gated',()=>{
 assert.equal(sdiServiceShearBond({VuKnPerM:7}).status,'REVIEW_REQUIRED')
 near(sdiServiceShearBond({VuKnPerM:8,qualifiedCapacityKnPerM:16,qualified:true,source:'SDI T-CD matched test'}).ratio,.5)
})
test('ACI 318 one-way shear and punched two-way resistance require qualified geometry',()=>{
 assert.equal(aciOneWayShear({fcMPa:30,sectionWidthMm:1000,depthMm:100,AsMm2M:393,VuKnPerM:20}).status,'REVIEW_REQUIRED')
 const v=aciOneWayShear({fcMPa:30,sectionWidthMm:1000,depthMm:100,AsMm2M:393,VuKnPerM:20,solidConcreteWidthVerified:true})
 const rho=393/100000,lambdaS=Math.min(1,Math.sqrt(2/(1+.004*100)))
 near(v.availableKnPerM,.75*.66*lambdaS*Math.cbrt(rho)*Math.sqrt(30)*1000*100/1000)
 assert.equal(aciPunchingShear({fcMPa:30,depthMm:100,perimeterMm:2000,vuKn:80}).status,'REVIEW_REQUIRED')
 const p=aciPunchingShear({fcMPa:30,depthMm:100,perimeterMm:2000,vuKn:80,criticalPerimeterVerified:true,loadLocationVerified:true})
 const vc=Math.min(.33,.17*3,.083*(2+40*100/2000))*Math.sqrt(30)
 near(p.availableKn,.75*vc*2000*100/1000)
})
test('simple span service elastic deflection equals 5qL^4/(384 EI)',()=>{
 const q=5,L=2.5,EI=1000
 const a=solveDeckBeam({spansM:[L],loadsKnM:[q]})
 const r=deckElasticDeflection({analysis:a,EIknM2:EI,allowableRatio:360})
 assert.equal(r.status,'ELASTIC_ONLY')
 near(r.governing.peakM,5*q*L**4/(384*EI),1e-7)
 near(r.governing.xM,L/2,.01)
 assert.equal(deckElasticDeflection({analysis:a}).status,'REVIEW_REQUIRED')
})

test('AISI S100-16 w/S3-22 G2.1 unreinforced flat-web shear, web inclination and B4 guard',()=>{
 const args={webFlatMm:60,tMm:1,FyMPa:300,EMPa:200000,
 pitchMm:200,webAngleDeg:60,websPerPitch:2};
 const r=aisiG2UnstiffenedWebShear({...args,aisib4Verified:true})
 assert.equal(r.status,'QUALIFIED_G2_SCREEN')
 const Vy=.6*60*300,Vcr=60*(Math.PI**2*200000*5.34/(12*(1-.3**2)*60**2))
 const lambda=Math.sqrt(Vy/Vcr)
 assert.ok(lambda>.587)
 const c=(Vcr/Vy)**.65,Vn=(1-.25*c)*c*Vy
 near(r.nominalKnPerM,Vn*Math.sqrt(3)/2*10/1000)
 near(r.availableKnPerM,.90*Vn*Math.sqrt(3)/2*10/1000)
 // Hand check, lambda_v = 2: Vcr/Vy = 1/4, (1/4)^0.65 = 0.406126, Vn/Vy = 0.364891.
 const slender=aisiG2UnstiffenedWebShear({...args,webAngleDeg:90,
  webFlatMm:2*Math.sqrt(Math.PI**2*200000*5.34/(12*.91*.6*300))})
 near(slender.lambdaV,2,1e-9)
 near(slender.VnPerWebN/slender.VyPerWebN,.364891,1e-5)
 // Stocky web yields; both branches meet at lambda_v = 0.587 within 0.1%.
 const stocky=aisiG2UnstiffenedWebShear({...args,webFlatMm:20,webAngleDeg:90})
 near(stocky.VnPerWebN,.6*20*300)
 assert.equal(aisiG2UnstiffenedWebShear({...args,webAngleDeg:undefined}).status,'INVALID_INPUT')
 assert.equal(aisiG2UnstiffenedWebShear(args).status,'REVIEW_REQUIRED')
 assert.equal(aisiG2UnstiffenedWebShear({...args,hasWebHoles:true}).status,'NOT_APPLICABLE')
})
test('ACI 318-19 shear limits: 0.42 lambda sqrt(fc) bw d and sqrt(fc) <= 8.3 MPa',()=>{
 const base={sectionWidthMm:1000,depthMm:100,VuKnPerM:1,solidConcreteWidthVerified:true}
 // rho = 0.30 -> 0.66*0.30^(1/3) = 0.4418 > 0.42
 near(aciOneWayShear({...base,fcMPa:25,AsMm2M:30000}).availableKnPerM,.75*.42*5*100)
 near(aciOneWayShear({...base,fcMPa:100,AsMm2M:1000}).availableKnPerM,.75*.66*Math.cbrt(.01)*8.3*100)
 const p={depthMm:100,perimeterMm:1000,vuKn:1,criticalPerimeterVerified:true,loadLocationVerified:true}
 near(aciPunchingShear({...p,fcMPa:100}).availableKn,.75*.33*8.3*100)
})
