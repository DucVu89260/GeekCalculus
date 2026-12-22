'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),web='structural-platform/frontend/vue/public/';
const files=['hi-doubly-symmetric-aisc360-10.html','sap2000-api/26.2.0/steel_component/hi-doubly-symmetric-aisc360-10.html'];
test('Symmetric I/H Component mounts shared stability workspace and material defaults in standalone and hosted SAP views',()=>{
 const bodies=files.map(f=>fs.readFileSync(path.join(root,web,f),'utf8'));
 const shared=fs.readFileSync(path.join(root,web,'nonprismatic-member-panel.mjs'),'utf8');
 for(const id of ['dg25-tapered-panel','dg25-copy-current','dg25-run-eigen','dg25-run-variable','dg25-axial-profile','dg25-run-example52','dg25-run-example53','ltb-run','ltb-depth-stations','ltb-moment-stations','ltb-reference-confirmed','ltb-benchmark','dg25-output','elastic-download','elastic-stations','elastic-benchmark-output'])
  assert.ok(shared.includes('id="'+id+'"'),'Missing '+id);
 assert.match(shared,/ELASTIC_EIGENVALUE_ONLY \/ REVIEW_REQUIRED/);
 for(const file of ['nonprismatic-eigenbuckling','nonprismatic-ltb','dg25-example53-ltb','dg25-example52-compression'])
  assert.ok(shared.includes("import('./"+file+".mjs')"));
 // Unconfirmed tapered geometry must not silently use a published worked example.
 assert.doesNotMatch(shared,/id="dg25-hi"[^>]*value="317\.5"/);
 assert.doesNotMatch(shared,/id="dg25-hj"[^>]*value="622\.3"/);
 for(const html of bodies){
  assert.match(html,/id="steel-material-grade"/);
  for(const grade of ["Q345","Q355","Q235"]) assert.ok(html.includes('<option value="'+grade+'">'));
  // The numeric adapter keeps the unrounded E and G behind three-decimal inputs.
  const adapter=html.match(/const read=key=>[^\n]+/)[0];
  const getter=html.match(/getMaterial:(.*),/)[1];
  const raw=new Map([['[data-key="e_mpa"]',200000.00049],['[data-key="g_mpa"]',77200.00047]]);
  const material=vm.runInNewContext(adapter+'\n('+getter+')()',{
   document:{querySelector:selector=>raw.has(selector)?{value:raw.get(selector).toFixed(3),selector}:null},
   readForceDisplay:node=>raw.get(node.selector)
  });
  assert.equal(material.e_mpa,200000.00049);
  assert.equal(material.g_mpa,77200.00047);
  assert.match(html,/import\('\.\/nonprismatic-member-panel\.mjs'\)/);
  assert.match(html,/Material preset not applied/);
  assert.match(html,/href="#elastic-member-host"/);
  assert.ok(html.indexOf('id="elastic-member-host"')>html.indexOf('id="calculation-results"'));
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(x=>!x[1].includes('src='));
  assert.equal(scripts.length,2,'Preserve existing Component browser-test script boundaries');
  for(const script of scripts)new vm.Script(script[2]);
 }
 assert.equal(bodies[0],bodies[1],'Standalone and SAP-hosted copies must remain byte-for-byte identical.');
});
test('Shared kernels and view adapter are mirrored beside each Component entrypoint',()=>{
 for(const name of ['nonprismatic-eigenbuckling.mjs','nonprismatic-ltb.mjs','dg25-example52-compression.mjs','dg25-example53-ltb.mjs','nonprismatic-member-panel.mjs']){
  const a=fs.readFileSync(path.join(root,web,name),'utf8'),b=fs.readFileSync(path.join(root,web,'sap2000-api/26.2.0/steel_component/',name),'utf8');
  assert.equal(a,b,name+' mirrored asset differs');
 }
});
test('Crane workspace uses same panel via the existing Steel Component route and its actual calculated geometry',()=>{
 const src=path.join(root,'structural-platform/frontend/vue/src/components');
 const crane=fs.readFileSync(path.join(src,'CraneBeamView.vue'),'utf8');
 const shell=fs.readFileSync(path.join(src,'CraneBeamWorkspace.vue'),'utf8');
 const menu=fs.readFileSync(path.join(src,'SteelComponentMenu.vue'),'utf8');
 assert.match(crane,/nonprismatic-member-panel\.mjs/);
 assert.match(crane,/mountElasticMemberPanel\(elasticHost\.value/);
 assert.match(crane,/isEqualFlangeGeometry\(result\.value\.normalized_input\.geometry\.dimensions\)/);
 assert.match(crane,/checkCraneWheelWeb\(/);
 assert.match(shell,/\['crane-stability', 'stability'\]/);
 assert.match(menu,/moduleHref\('steel\/crane-beam'\)/);
 assert.match(menu,/hi-doubly-symmetric-aisc360-10\.html/);
});

test('Manual I/H plate presets, Lz ratio, SAP restraint links and summary rings',()=>{
 const html=fs.readFileSync(path.join(root,web,files[0]),'utf8');
 const nodes={},get=id=>nodes[id]??={value:'',dispatchEvent(){}};
 const ctx=vm.createContext({
  find:get,byId:get,lengthField:get,lengthValue:n=>n.value,
  document:{addEventListener(){},querySelector:s=>get(s.split('"')[1])},
  readForceDisplay:n=>n.value,writeForceDisplay:(n,v)=>n.value=v,
  location:{search:''},URLSearchParams,Event,sapComponentPacket:null,format:n=>n.toFixed(3)
 });
 const use=(a,b)=>vm.runInContext(html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a))),ctx);
 use('const gradePicker=', '})();');
 get('tw_mm').value=6;get('tf_mm').value=12;
 const preset=get('steel-material-grade');
 for(const [name,fy,fu] of [['Q345',345,470],['Q355',355,470],['Q235',235,370]]){
  preset.value=name;preset.onchange();
  assert.deepEqual(['fy_mpa','fu_mpa','e_mpa','g_mpa'].map(k=>get(k).value),[fy,fu,200000,77200]);
 }
 get('tf_mm').value=18;preset.value='Q355';preset.onchange();
 assert.equal(get('fy_mpa').value,235);assert.equal(preset.value,'custom');
 use('const validLengthNumber=', 'const lengthField=');
 use('function ratioProduct(', 'function syncLengthUi(');
 use('function syncTorsionEditor(', 'function updateInputs(');
 get('length_input_mode').value='RATIO';get('frame_length_mm').value=12000;
 get('lz_mm').value=6890;ctx.syncTorsionEditor(true);
 const ratio=get('aisc-ratio-lz');
 assert.equal(ratio.value,6890/12000);
 ratio.value=13/12;ctx.syncTorsionEditor();assert.equal(get('lz_mm').value,13000);
 get('length_input_mode').value='ABSOLUTE';get('lz_mm').value=6000;
 ctx.syncTorsionEditor();assert.equal(ratio.value,.5);assert.equal(ratio.readOnly,true);
 get('length_input_mode').value='RATIO';ctx.sapComponentPacket={source:{Lz:{source:'declared_Lz_equals_Ly'}}};
 ratio.value=2;ctx.syncTorsionEditor();assert.equal(ratio.value,.5);assert.equal(get('lz_mm').readOnly,true);
 get('tf_mm').value=12;preset.value='Q355';preset.onchange();assert.equal(get('fy_mpa').value,235);
 use('function designRatio(', 'function renderGrossDesignSummary(');
 assert.match(ctx.summaryRatio(.5),/0\.500.*180deg/);
 assert.match(ctx.summaryRatio(1.324),/dc-over.*1\.324.*360deg/);
 assert.equal(ctx.summaryRatio(null),'—');
});
