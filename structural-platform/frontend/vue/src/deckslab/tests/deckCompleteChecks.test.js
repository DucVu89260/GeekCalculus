import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {constructionDefaultLoads,serviceDefaultLoads} from '../stageLoadCases.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {shoringModel} from '../shoring.js'
import {compositeSlabStiffness,uniformDeflections,patternedDeflections} from '../deckServiceStiffness.js'

const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const serviceForm={fcMPa:24,compositeMethod:'prequalified',K:null,topBarDiameterMm:10,topBarSpacingMm:200,rebarFyMPa:400,topCoverMm:25}
export function example({spansM=[2.25,2.25,2.25],profile:p={},service={},construction={},mell=3,shores=0,factors=defaultDesignFactors}={}){
 const profile={...deckProfileDefaults,...p},geometry=deckProfileGeometry(profile)
 const dead={steel:geometry.steel.weightKnM2,concrete:geometry.concrete.wetWeightKnM2,reinforcement:.06}
 const loads={construction:{...constructionDefaultLoads},service:{...serviceDefaultLoads,mell}}
 const shoring=shores?shoringModel({spansM,count:shores,supportWidthMm:150}):null
 const envelopes=Object.fromEntries(['construction','service'].map(stage=>[stage,designDeckComboEnvelope({stage,dead,loads:loads[stage],factors:factors[stage],
  ...(stage==='construction'&&shoring?{spansM:shoring.segmentsM,spanNames:shoring.spanNames,supportNames:shoring.supportNames}:{spansM})})]))
 return {profile,geometry,spansM,supportWidthMm:150,shoring,dead,loads,factors,envelopes,forms:{construction:{endBearingMm:150,...construction},service:{...serviceForm,...service}}}
}
const byId=(r,id)=>r.rows.find(x=>x.id===id)

test('uncracked inertia matches an independent slice integration of the Appendix 5 section',()=>{
 const {profile:p,geometry}=example(),r=compositeSlabStiffness(geometry,p,{fcMPa:24})
 let A=0,Q=0,I=0;const N=160000,dy=p.slabTotalDepthMm/N
 for(let i=0;i<N;i++){
  const y=(i+.5)*dy,b=y>50?1000:(135+(1000/3-135))/2*3 // average rib width Wr
  A+=b*dy/r.n;Q+=b*dy*y/r.n;I+=b*dy*y*y/r.n
 }
 const g=geometry.gross;A+=g.areaMm2M;Q+=g.areaMm2M*g.centroidYmm;I+=g.inertiaMm4M+g.areaMm2M*g.centroidYmm**2
 near(r.IuMm4M,I-Q*Q/A,1e-6);assert.ok(r.IcrMm4M<r.IuMm4M);near(r.IdMm4M,(r.IuMm4M+r.IcrMm4M)/2)
})
test('deflections: simple span 5wL^4/384EI and unloaded-neighbour pattern governs',()=>{
 near(uniformDeflections([3],4,500)[0],5*4*81/384/500*1000,1e-5)
 near(patternedDeflections([3],4,500)[0],uniformDeflections([3],4,500)[0])
 assert.ok(patternedDeflections([3,3],4,500)[0]>uniformDeflections([3,3],4,500)[0])
})
test('without K the smallest Appendix 2 K gives a D/C and the missing data is requested',()=>{
 const r=deckCompleteChecks(example()),s1=byId(r,'S1')
 assert.equal(s1.status,'OK');assert.ok(s1.conditions.includes('K_MINIMUM'))
 near(s1.capacity,.85*s1.data.K*s1.data.MyKnMPerM);assert.ok(s1.data.K<=1.4/1.55)
 // An entered K above 1 is not used either.
 assert.equal(byId(deckCompleteChecks(example({service:{K:1.2}})),'S1').capacity,s1.capacity)
})
test('every in-scope check gets a ratio once K is entered; open confirmations stay visible',()=>{
 const r=deckCompleteChecks(example({service:{K:.8}}))
 for(const x of r.rows)assert.ok(x.status==='NOT_APPLICABLE'||Number.isFinite(x.ratio),`${x.id} ${x.status} ${x.reasonCode}`)
 assert.equal(byId(r,'S1').status,'OK')
 for(const c of ['K_CERT','PROFILE_MATCH'])assert.ok(byId(r,'S1').conditions.includes(c))
 // Construction needs no confirmation; the assumptions go to the design basis.
 assert.deepEqual(r.construction.summary.conditions,[]);assert.ok(r.overall.basis.includes('FC_SPECIFIED'))
 assert.notEqual(r.overall.status,'OK')
})
test('SDI one-way shear equals the hand calculation and its cap',()=>{
 const r=byId(deckCompleteChecks(example({service:{K:.8}})),'S4'),d=r.data
 // Figure 2-1: web lines reach 198.33+2*0.63333*110 = 337.67 mm at the surface, so the pitch limits b3.
 const Ac=((135+1000/3-135)/2*50+(1000/3-135+1000/3)/2*110)*3
 near(Ac,112725,1e-6);near(d.Ac,Ac)
 const sum=.75*.166*Math.sqrt(24)*Ac/1000+.85*d.VD,cap=.75*.332*Math.sqrt(24)*Ac/1000
 near(r.capacity,Math.min(sum,cap));near(cap,137.51,1e-3)
 assert.ok(!r.conditions.includes('SHEAR_AREA'))
 const own=byId(deckCompleteChecks(example({service:{K:.8,shearAreaMm2M:60000}})),'S4')
 assert.equal(own.data.Ac,60000);assert.ok(own.conditions.includes('SHEAR_AREA'))
})
test('construction deflection uses unfactored slab weight, clear span/180 and 19 mm',()=>{
 const input=example({spansM:[2.25]}),r=byId(deckCompleteChecks(input),'C8')
 const q=input.dead.steel+input.dead.concrete+input.dead.reinforcement
 near(r.demand,5*q*2.25**4/384/(203000*r.data.I*1e-9)*1000,1e-5)
 near(r.capacity,2100/180);near(byId(deckCompleteChecks(example({spansM:[4]})),'C8').capacity,19)
})
test('total deflection adds creep on sustained load only',()=>{
 const base=byId(deckCompleteChecks(example({service:{K:.8,creepXi:0}})),'S6'),creep=byId(deckCompleteChecks(example({service:{K:.8}})),'S6')
 near(creep.demand-base.demand,2*creep.data.sustained,1e-6)
})
test('blocked branches stay blocked',()=>{
 const low=byId(deckCompleteChecks(example({service:{K:.8,fcMPa:18}})),'S1')
 assert.equal(low.reasonCode,'FC_BELOW_SDI');assert.equal(low.status,'OK');assert.ok(low.conditions.includes('MECHANICS_S1'));assert.ok(low.ratio>0)
 const heavy=byId(deckCompleteChecks(example({service:{K:.8,topBarDiameterMm:16,topBarSpacingMm:75}})),'S3')
 assert.equal(heavy.status,'PROVISION');near(heavy.ratio,heavy.demand/heavy.capacity);assert.ok(heavy.ratio<1);assert.ok(heavy.data.phi<.9);assert.equal(heavy.reasonCode,'NOT_TENSION_CONTROLLED')
 // Strength alone never turns this into a plain OK, and a strength above 1 stays NG.
 const light=deckCompleteChecks(example({spansM:[1.5,1.5,1.5],service:{K:.8,topBarDiameterMm:16,topBarSpacingMm:75}}))
 assert.equal(light.service.summary.status,'PROVISION');assert.ok(light.service.summary.maxRatio<=1)
 assert.equal(byId(deckCompleteChecks(example({mell:150,service:{K:.8,topBarDiameterMm:16,topBarSpacingMm:75}})),'S3').status,'NG')
 assert.equal(byId(deckCompleteChecks(example({service:{compositeMethod:'testedShearBond'}})),'S2').reasonCode,'VT')
})
test('overload is NG and lowered load factors are flagged',()=>{
 const r=deckCompleteChecks(example({service:{K:.8},mell:60}))
 assert.equal(r.overall.status,'NG')
 const factors={...defaultDesignFactors,service:{...defaultDesignFactors.service,live:1.2}}
 assert.ok(deckCompleteChecks(example({factors})).warnings.includes('FACTOR_LOW'))
})
test('OK is reached once the K source and the steel elongation are supplied',()=>{
 const service={K:.8,qualifiedK:true,qualifiedProfile:true,positiveSource:'Test report',deckElongation:'atLeast10'}
 const r=deckCompleteChecks(example({spansM:[1.5,1.5,1.5],profile:{shearStudMaterialCode:'AWS_TYPE_B'},service}))
 assert.deepEqual(r.rows.filter(x=>!['OK','NOT_APPLICABLE'].includes(x.status)).map(x=>[x.id,x.status,x.ratio]),[])
 assert.equal(r.overall.status,'OK')
})
