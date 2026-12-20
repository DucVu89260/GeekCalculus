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
  assert.match(html,/Fy 345 MPa · E 200 000 · G 77 200 MPa/);
  assert.match(html,/Fy 450 MPa · E 200 000 · G 77 200 MPa/);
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
