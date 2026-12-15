import test from 'node:test';
import assert from 'node:assert/strict';
import { cbF11 } from '../../../../standards/aisc360-10-verified-hi.mjs';
import { comboMomentDiagram } from '../../public/sap-steel-report.mjs';

const near=(actual,want,tol=1e-3)=>assert.ok(
 Math.abs(actual-want)<=tol*Math.max(1,Math.abs(want)),
 `Expected ${actual} near ${want}`
);
const row=(station,moment,extra={})=>({
 frame:'F1',case_kind:'combination',output_case:'ASD1',
 step_type:'',step_num:0,station,station_m:station,
 M3:moment,element:'E1',record_id:'r'+station,
 concurrency:'concurrent',...extra
});
const rows=[row(0,0),row(2.5,50),row(5,100),row(7.5,50),row(10,0)];
const dataset=(values=rows)=>({rows:values});
const member={
 length:{value:10},
 unbraced_lengths:{ltb:{value:10}}
};
const options={
 cbMode:'CALCULATED',segmentStart:0,segmentEnd:10,
 endsBraced:true,cbStationCoverageConfirmed:true
};

test('AISC Design Examples V14.0 F.1-2B Cb center segment = 1.01 (F1-1)',()=>{
 const r=cbF11({
  mode:'QUARTER_POINTS',ends_braced:true,same_case:true,
  segment_maximum_confirmed:true,mmax:1,ma:0.972,mb:1,mc:0.972
 });
 assert.equal(r.source,'SAME_SEGMENT_POINTS');
 near(r.value,1.01,0.005);
});

test('AISC Design Examples V14.0 F.1-2B Cb end segment = 1.46 (F1-1)',()=>{
 const r=cbF11({
  mode:'QUARTER_POINTS',ends_braced:true,same_case:true,
  segment_maximum_confirmed:true,mmax:0.889,ma:0.306,mb:0.556,mc:0.750
 });
 near(r.value,1.46,0.005);
});

test('SAP importer refuses auto-Cb without verified segment extrema coverage',()=>{
 assert.throws(()=>comboMomentDiagram(dataset(),rows[2],member,
  {...options,cbStationCoverageConfirmed:false}),
  /complete same-case segment moment diagram/);
 assert.equal(comboMomentDiagram(dataset(),rows[2],member,
  {cbMode:'CONSERVATIVE'}).mode,'CONSERVATIVE');
});

test('SAP importer accepts exact quarter-point SAP stations when coverage confirmed',()=>{
 const diagram=comboMomentDiagram(dataset(),rows[2],member,options);
 assert.equal(diagram.segment_maximum_confirmed,true);
 near(diagram.mmax,100);
 near(diagram.ma,50);
 near(diagram.mb,100);
 near(diagram.mc,50);
 near(cbF11(diagram).value,12.5*100/(2.5*100+3*50+4*100+3*50),1e-12);
 assert.equal(diagram.source.samples.every(p=>p.method==='SAP_original'),true);
});

test('SAP importer rejects curved/unknown moment interpolation by default',()=>{
 const sparse=[row(0,0),row(5,100),row(10,0)];
 assert.throws(()=>comboMomentDiagram(dataset(sparse),sparse[1],member,options),
  /Linear interpolation of a curved moment diagram is not permitted/);
 const accepted=comboMomentDiagram(dataset(sparse),sparse[1],member,
  {...options,cbPiecewiseLinearVerified:true});
 assert.equal(accepted.source.samples[1].method,'linear');
 assert.ok(cbF11(accepted).value>=1);
});

test('SAP importer rejects nonconcurrent and conflicting element moments',()=>{
 const nonConcurrent=[...rows.slice(0,2),row(5,100,{concurrency:'nonconcurrent'}),...rows.slice(3)];
 assert.throws(()=>comboMomentDiagram(dataset(nonConcurrent),nonConcurrent[1],member,options),
  /must all be concurrent/);
 const conflicting=[...rows,row(2.5,-50,{record_id:'other',element:'E2'})];
 assert.throws(()=>comboMomentDiagram(dataset(conflicting),rows[2],member,options),
  /conflicting moments at a shared station/);
});
