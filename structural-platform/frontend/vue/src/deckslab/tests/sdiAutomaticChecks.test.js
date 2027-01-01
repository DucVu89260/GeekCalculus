import test from 'node:test'
import assert from 'node:assert/strict'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {sdiEmbossmentFactor,minimumEmbossmentFactor,minimumEmbossmentK} from '../sdiEmbossmentFactor.js'
import {sdiOverReinforcedMoment} from '../compositeServiceDesign.js'
import {crackedSteelTransformedSlabSection} from '../crackedCompositeSection.js'
import {topBarDevelopment} from '../aciDevelopment.js'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {example} from './deckCompleteChecks.test.js'
const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const byId=(r,id)=>r.rows.find(x=>x.id===id)
const factor=(input,p={})=>{const profile={...deckProfileDefaults,...p};return sdiEmbossmentFactor(profile,deckProfileGeometry(profile),input)}
const type1={kMethod:'embossment',embossmentType:1,embossmentHeightMm:1.5,embossmentL1Mm:35,embossmentS1Mm:30}

test('App. 2 K for the three embossment types equals an inch-unit hand calculation',()=>{
 // H50W1000: web projection 31.667, slope length 59.184, angle 57.65 deg, R + t/2 = 2.555 mm.
 const Dw=(59.1843-2*2.555*Math.tan(57.6525/2*Math.PI/180))/25.4,ph=2/25.4,t=1.11/25.4
 const one=factor({...type1,embossmentHeightMm:2})
 near(one.Dw/25.4,Dw,1e-4);assert.equal(one.ps,14);near(one.K1,.07*Math.sqrt(Dw)/ph,1e-4);assert.equal(one.K,1)
 assert.equal(factor(type1).K1,1.55);near(factor(type1).K,1.4/1.55)
 const two=factor({embossmentType:2,embossmentHeightMm:2,embossmentL1Mm:20,embossmentL2Mm:20,embossmentS1Mm:50})
 near(two.ps,9.6);near(two.K1,15*t/(Dw*Math.sqrt(ph)),1e-4)
 const three=factor({embossmentType:3,embossmentHeightMm:2,embossmentL1Mm:35,embossmentS1Mm:60,embossmentL2Mm:20,embossmentS2Mm:40})
 near(three.ps,13);near(three.K1,(one.K1*7+two.K1*6)/13)
})
test('embossments outside Appendix 2 give no K',()=>{
 assert.equal(factor({...type1,embossmentHeightMm:.8}).reasonCode,'EMBOSSMENT_HEIGHT')
 assert.equal(factor({...type1,embossmentL1Mm:29}).reasonCode,'EMBOSSMENT_FACTOR') // ps 11.6 < 12
 assert.equal(factor({...type1,embossmentS1Mm:null}).reasonCode,'EMBOSSMENT_INPUT')
 assert.deepEqual([38,51,60,75,76.2,90].map(d=>minimumEmbossmentFactor(1,d)),[5.5,12,18,18,18,null])
 const r=byId(deckCompleteChecks(example({service:{...type1,embossmentHeightMm:.8}})),'S1')
 assert.ok(r.conditions.includes('MECHANICS_S1'));assert.equal(r.reasonCode,'EMBOSSMENT_HEIGHT');assert.ok(r.ratio>0)
})
test('K from embossment dimensions needs no manufacturer certificate',()=>{
 const r=deckCompleteChecks(example({spansM:[1.5,1.5,1.5],profile:{shearStudMaterialCode:'AWS_TYPE_B'},service:{...type1,deckElongation:'atLeast10'}})),s=byId(r,'S1')
 assert.equal(s.status,'OK');assert.equal(r.overall.status,'OK');assert.ok(s.basis.includes('EMBOSSMENT_DRAWING'))
 near(s.capacity,.85*1.4/1.55*s.data.MyKnMPerM)
})
test('over-reinforced flexure follows equilibrium and strain compatibility',()=>{
 const profile={...deckProfileDefaults,pitchMm:150,topFlatMm:60,bottomFlatMm:60,deckDepthMm:38,nominalThicknessMm:2.54,slabTotalDepthMm:90}
 const g=deckProfileGeometry(profile),o=sdiOverReinforcedMoment(g,profile,{fcMPa:21,FyMPa:345,elongation:'atLeast10',K:1,MyKnMPerM:1e3})
 const d=90-g.gross.centroidYmm,As=g.gross.areaMm2M
 let lo=1,hi=d;for(let i=0;i<80;i++){const c=(lo+hi)/2;21*.85*1000*c>As*203000*.003*(d-c)/c?hi=c:lo=c}
 near(o.cMm,lo,1e-9);const cUsed=o.cYieldedMm??lo;assert.ok(cUsed<=lo);near(o.concreteKnMPerM,21*.85*1000*cUsed*(d-.85*cUsed/2)/1e6,1e-9)
 near(o.bottomStrain,.003*(90-lo)/lo,1e-9);assert.equal(o.status,o.bottomStrain<=345/203000?'CALCULATED':'DECK_YIELDS')
 near(sdiOverReinforcedMoment(g,profile,{fcMPa:21,FyMPa:345,elongation:'atLeast10',K:.5,MyKnMPerM:10}).availableKnMPerM,4.25)
})
test('cracked neutral axis stops at the concrete above the deck, Eq. A5-1',()=>{
 const input={steelAreaPerWidth:6000,fullSteelInertiaPerWidth:1e6,stripWidth:1000,deckCentroidDepth:90,concreteCover:50,steelModulus:203000,concreteModulus:23000}
 const n=203/23,r=crackedSteelTransformedSlabSection(input)
 assert.equal(r.neutralAxisFromTop,50);assert.equal(r.limitedToTopping,true)
 near(r.crackedInertiaTransformedToSteel,1000*50**3/(3*n)+6000*40**2+1e6)
 assert.equal(crackedSteelTransformedSlabSection({...input,steelAreaPerWidth:1000}).limitedToTopping,false)
})
test('C7 always checks Eq. H3-1 at interior supports, also for webs closer than 254 mm',()=>{
 for(const profile of [{},{pitchMm:460,topFlatMm:195,bottomFlatMm:195}]){
  const {data:d,ratio}=byId(deckCompleteChecks(example({profile})),'C7')
  assert.equal(d.exemptFromH3,false);near(d.interaction,(.91*d.PuPerWebKn/d.Pn+d.MuPerWebKnM/d.Mnlo)/(1.33*.9))
  near(ratio,Math.max(d.individualP,d.individualM,d.interaction))
 }
})
test('fasteners at more than 460 mm fall back to the unfastened coefficients',()=>{
 const run=p=>byId(deckCompleteChecks(example({profile:p})),'C4').data.fastened
 assert.equal(run({deckFastenedToSupport:true,fastenerSpacingMm:300}),true)
 assert.equal(run({deckFastenedToSupport:true,fastenerSpacingMm:500}),false)
 assert.equal(run({deckFastenedToSupport:false,fastenerSpacingMm:300}),false)
})
test('outside AISI Table B4.1-1 the deck strengths use phi 0.80 of §A1.2(c)',()=>{
 const r=deckCompleteChecks(example({profile:{steelFyMPa:560}})),c=byId(r,'C1')
 for(const id of ['C1','C2','C3','C4','C5','C6','C7']){const x=byId(r,id);assert.ok(x.ratio>0&&x.reasonCode==='B4_LIMITS'&&x.conditions.includes('RATIONAL_DECK'),id)}
 near(c.capacity,.8*560*c.data.section.effectiveSectionModulusMm3M/1e6);assert.equal(byId(r,'C3').data.phi,.8);assert.equal(byId(r,'C5').data.coefficientSet.phi,.8)
})
test('an entered deck strength asks for its source',()=>{
 const r=deckCompleteChecks(example({construction:{flexureAvailablePositive:9}}))
 assert.ok(byId(r,'C1').conditions.includes('ENTERED_STRENGTH'));assert.deepEqual(byId(r,'C2').conditions,[])
})
test('ACI 318-19 development length: D10 grade 400 in f\'c 24 concrete',()=>{
 const r=topBarDevelopment({diameterMm:10,spacingMm:200,coverMm:25,fyMPa:400,fcMPa:24})
 near(r.ldMm,400/(2.1*Math.sqrt(24))*10);near(r.lapMm,1.3*r.ldMm)
 assert.equal(topBarDevelopment({diameterMm:22,spacingMm:60,coverMm:20,fyMPa:500,fcMPa:24}).coefficient,1.1)
 assert.equal(topBarDevelopment({diameterMm:6,spacingMm:200,coverMm:25,fyMPa:400,fcMPa:40}).ldMm,300)
})
test('the report prints K, the design basis and the lap length in one language',()=>{
 const input=example({service:type1}),c=deckCompleteChecks(input)
 for(const locale of ['vi','en']){
  const out=deckReportHtml(buildDeckReport(input,c,{locale}),x=>x)
  assert.match(out,/K_3/);assert.match(out,/ell_\{st\}/);assert.doesNotMatch(out,/undefined|NaN/)
  assert.match(out,locale==='vi'?/Giả thiết tính toán:/:/Design assumptions:/)
 }
})
test('no permitted embossment gives a K below the minimum K',()=>{
 for(const t of [.75,1.11,1.5]){
  const p={...deckProfileDefaults,nominalThicknessMm:t},g=deckProfileGeometry(p),low=minimumEmbossmentK(p,g).K;let least=1
  for(const type of [1,2,3])for(const ph of [.89,1.2,1.8,2.67])for(const a of [20,35,50])for(const b of [20,40]){
   const r=sdiEmbossmentFactor(p,g,{embossmentType:type,embossmentHeightMm:ph,embossmentL1Mm:a,embossmentL2Mm:b,embossmentS1Mm:50,embossmentS2Mm:50})
   if(r.status==='COMPUTED'){assert.ok(r.K>=low-1e-12,`${type} ${ph}`);least=Math.min(least,r.K)}
  }
  near(least,low,1e-9)
 }
})
test('end bearing length: blank is half the flange, an entered length changes only the end support',()=>{
 const run=endBearingMm=>deckCompleteChecks(example({construction:{endBearingMm}})),half=run(null),full=run(150)
 assert.equal(byId(half,'C4').data.bearingFullMm,75);assert.ok(byId(half,'C4').basis.includes('END_BEARING_HALF'))
 assert.ok(byId(half,'C4').ratio>byId(full,'C4').ratio);assert.ok(byId(full,'C4').basis.includes('END_BEARING_ENTERED'));assert.equal(byId(full,'C4').data.bearingFullMm,150)
 for(const id of ['C5','C7','C8'])assert.equal(byId(half,id).ratio,byId(full,id).ratio)
 assert.equal(byId(run(500),'C4').data.bearingFullMm,150)
})
test('bearing longer than the Table G5-5 limits counts only up to the limit',()=>{
 const input={...example({profile:{nominalThicknessMm:.75},construction:{endBearingMm:400}}),supportWidthMm:400},d=byId(deckCompleteChecks(input),'C4').data
 near(d.bearingMm,Math.min(210*d.tMm,3*d.webMm));assert.equal(d.bearingFullMm,400)
})
test('partly yielded over-reinforced section balances forces and stays below the elastic result',()=>{
 const p={...deckProfileDefaults,nominalThicknessMm:3.04,slabTotalDepthMm:101},g=deckProfileGeometry(p)
 const o=sdiOverReinforcedMoment(g,p,{fcMPa:24,FyMPa:350,elongation:'atLeast10',K:1,MyKnMPerM:1e3})
 assert.equal(o.status,'DECK_YIELDS');assert.ok(o.cYieldedMm<o.cMm)
 const C=24*1000*.85*o.cYieldedMm;assert.ok(C<345*g.gross.areaMm2M)
 // Closed form: top flat elastic, bottom flat at 345 MPa, web elastic to its yield level and constant below it.
 const c=o.cYieldedMm,k=203000*.003/c,t=g.designThicknessMm,flat=135*t*3,web=2*Math.hypot(50,(1000/3-270)/2)*t*3
 const zy=c+345/k,part=(zy-51)/50,T=flat*k*(51-c)+flat*345+web*(part*(k*(51-c)+345)/2+(1-part)*345)
 near(C,T,1e-3)
 assert.ok(o.concreteKnMPerM>0&&o.concreteKnMPerM<24*.85*1000*o.cMm*(101-g.gross.centroidYmm-.85*o.cMm/2)/1e6)
})
test('every applicable check has a D/C over a wide input range, also outside code limits',()=>{
 const profiles=[{},{nominalThicknessMm:.75},{topFlatMm:180,bottomFlatMm:60},{deckDepthMm:75,slabTotalDepthMm:150},{slabTotalDepthMm:95},{nominalThicknessMm:3.04,slabTotalDepthMm:101},{steelFyMPa:220},{steelFyMPa:560},{insideRadiusMm:25},{topFlatMm:110,bottomFlatMm:110,insideRadiusMm:2},{slabTotalDepthMm:85}]
 const services=[{},type1,{...type1,embossmentHeightMm:5},{fcMPa:16},{topBarDiameterMm:16,topBarSpacingMm:75}]
 for(const spans of [1,2,4])for(const profile of profiles)for(const service of services){
  const r=deckCompleteChecks(example({spansM:Array(spans).fill(2.25),profile,service:{kMethod:'embossment',...service}}))
  for(const x of r.rows)assert.ok(x.status==='NOT_APPLICABLE'||x.ratio>0,`${x.id} ${x.status} ${x.reasonCode} ${spans} ${JSON.stringify([profile,service])}`)
 }
})
