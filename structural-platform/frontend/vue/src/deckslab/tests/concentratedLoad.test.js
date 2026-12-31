import test from 'node:test'
import assert from 'node:assert/strict'
import {concentratedActions,concentratedWidth,punchingStrength,toppingFlexure,weakAxisMoment} from '../concentratedLoad.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {embossmentPreset} from '../sdiEmbossmentFactor.js'
import {example} from './deckCompleteChecks.test.js'

const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.abs(b),`${a} != ${b}`)
const emb={kMethod:'embossment',...embossmentPreset(50)}
const by=(i,id)=>deckCompleteChecks(i).rows.find(r=>r.id===id)
const shape={b2Mm:300,toppingMm:0,hcMm:100,HMm:150}
test('effective width: Eqs. 2.4.10 to 2.4.13 and the inch limit',()=>{
 const w=(action,continuous,xMm=1000)=>concentratedWidth({...shape,xMm,LMm:4000,action,continuous})
 // bm = 300 + 200 = 500; (1 - 0.25) 1000 = 750
 near(w('bending',false,500).beMm,500+2*.875*500);near(w('bending',true).beMm,1500);near(w('shear',true).beMm,1250);near(w('shear',true,0).beMm,500)
 // 106.8 in x 100/150 = 1808.5 mm; at midspan 500 + 2 x 1000 is cut to it.
 near(w('bending',false,2000).beMm,106.8*25.4*100/150)
})
test('simple span: PL/4 + qL^2/8, shear beside the support, PL^3/48EI',()=>{
 const r=concentratedActions({spansM:[3],qDeadKnM:4,PuKn:16,PKn:10,EIknM2:2000,...shape})
 const be=Math.min(500+2*.5*1500,106.8*25.4/1.5)/1000
 near(r.Mplus.value,16/be*3/4+4*9/8);near(r.V.value,16/.5+4*1.5);near(r.deflection.value,10/be*27/48/2000*1000,1e-5);assert.ok(Math.abs(r.Mminus.value)<1e-9)
})
test('continuous slab agrees with a separate three-moment calculation',()=>{
 // Python, no shared code: spans 2.25 x 6, qD 6, Pu 14.24, b2 762, hc 110, H 160.
 const r=concentratedActions({spansM:Array(6).fill(2.25),qDeadKnM:6,PuKn:14.24,PKn:8.9,EIknM2:2000,b2Mm:762,hcMm:110,HMm:160})
 for(const [k,v] of Object.entries(REFERENCE))near(r[k].value,v,1e-4)
})
const REFERENCE={"Mplus": 6.19995, "Mminus": 5.14968, "V": 22.6789, "deflection": 0.43139}
test('weak axis: W = L/2 + b3 <= L, Mwa = P be/(15 W), topping flexure by hand',()=>{
 const m=weakAxisMoment({spansM:[3],PuKn:16,b3Mm:300,...shape});near(m.WMm,1800);near(m.MwaKnM,16*m.beMm/(15*1800))
 near(weakAxisMoment({spansM:[.5],PuKn:16,b3Mm:300,...shape}).WMm,500)
 const f=toppingFlexure({AsMm2M:251.327,fyMPa:400,fcMPa:24,dMm:39}),a=251.327*400/(.85*24*1000)
 near(f.phiMnKnM,.9*251.327*400*(39-a/2)/1e6);assert.ok(f.tensionControlled)
})
test('punching: Eq. 2.4.9b, perimeter hc/2 outside, both limits',()=>{
 const p=punchingStrength({b2Mm:200,b3Mm:200,hcMm:100,fcMPa:25});near(p.boMm,1200);near(p.VprKn,.75*.043*6*5*1200*100/1000)
 // Long plate: 2 + 4/4 = 3. Factor never exceeds 0.332.
 near(punchingStrength({b2Mm:100,b3Mm:400,hcMm:100,fcMPa:25}).factor,.129)
})
test('S13 to S15 in the full set: defaults, NG for a heavy post, P = 0, shores',()=>{
 for(const spansM of [[2.25],[2.25,2.25,2.25]])for(const id of ['S13','S14','S15']){const r=by(example({spansM,service:emb}),id);assert.ok(r.ratio>0&&r.ratio<=1,`${id} ${r.ratio}`)}
 const heavy={...emb,concentratedKn:60,concentratedB2Mm:100,concentratedB3Mm:100}
 for(const id of ['S13','S14'])assert.equal(by(example({service:heavy}),id).status,'NG')
 near(by(example({service:heavy}),'S15').demand,96)
 for(const id of ['S13','S14','S15'])assert.equal(by(example({service:{...emb,concentratedKn:0}}),id).status,'NOT_APPLICABLE')
 assert.ok(by(example({shores:1,service:emb}),'S10').ratio>0)
 // D6a200 gives 141 mm2/m, below 0.0018 x 1000 x hc.
 const thin=by(example({service:{...emb,tempBarDiameterMm:6}}),'S14');assert.equal(thin.status,'NG');near(thin.ratio,thin.data.AsMin/(Math.PI*9*5))
 assert.equal(by(example({service:{...emb,tempBarDepthMm:400}}),'S14').status,'INPUT_REQUIRED')
 assert.equal(by(example({service:{...emb,concentratedB2Mm:null}}),'S15').status,'INPUT_REQUIRED')
})
test('the capacities of S13 are those of S1, S3 and S4; tested bond adds S2',()=>{
 const i=example({service:emb}),r=deckCompleteChecks(i).rows,q=id=>r.find(x=>x.id===id)
 for(const x of q('S13').data.parts.filter(x=>x.id!=='S5'))near(x.capacity,q(x.id).capacity)
 const tested=by(example({service:{compositeMethod:'testedShearBond',testedVtKnPerM:80}}),'S13');assert.ok(tested.data.parts.some(x=>x.id==='S2'&&Math.abs(x.capacity-60)<1e-9))
})
test('report prints S13 to S15 in both languages',()=>{
 for(const locale of ['vi','en'])for(const spansM of [[2.25],[2.25,2.25]]){
  const i=example({spansM,service:emb}),h=deckReportHtml(buildDeckReport(i,deckCompleteChecks(i),{locale}),x=>x)
  assert.doesNotMatch(h,/NaN|undefined|Infinity/);for(const s of ['S13.','S14.','S15.','M_{wa}','V_{pr}'])assert.ok(h.includes(s),s)
 }
})
