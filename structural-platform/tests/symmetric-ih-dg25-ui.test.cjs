'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),web='structural-platform/frontend/vue/public/';
const files=['hi-doubly-symmetric-aisc360-10.html','sap2000-api/26.2.0/steel_component/hi-doubly-symmetric-aisc360-10.html'];
test('Symmetric I/H Component offers verified eigenbuckling and material defaults in both standalone and embedded views',()=>{
 const bodies=files.map(f=>fs.readFileSync(path.join(root,web,f),'utf8'));
 for(const html of bodies){
  for(const id of ['dg25-tapered-panel','dg25-copy-current','dg25-run-eigen','dg25-run-variable','dg25-axial-profile','dg25-run-example52','dg25-run-example53','ltb-run','ltb-depth-stations','ltb-moment-stations','ltb-reference-confirmed','ltb-benchmark','steel-material-grade','dg25-output'])
   assert.ok(html.includes('id="'+id+'"'),'Missing '+id);
  assert.match(html,/Fy 345 MPa · E 200,000 · G 77,200 MPa/);
  assert.match(html,/Fy 450 MPa · E 200,000 · G 77,200 MPa/);
  assert.match(html,/ELASTIC_EIGENVALUE_ONLY \/ REVIEW_REQUIRED/);
  assert.match(html,/Number\(document\.querySelector\('\[data-section="material"\] \[data-key="e_mpa"\]'\)/);
  assert.match(html,/import\('\.\/nonprismatic-eigenbuckling\.mjs'\)/);
  assert.match(html,/import\('\.\/dg25-example53-ltb\.mjs'\)/);
  assert.match(html,/import\('\.\/dg25-example52-compression\.mjs'\)/);
  assert.match(html,/material preset not applied|Material preset not applied/);
  // Unconfirmed tapered geometry must not be silently populated from the published worked example.
  assert.doesNotMatch(html,/id="dg25-hi"[^>]*value="317\.5"/);
  assert.doesNotMatch(html,/id="dg25-hj"[^>]*value="622\.3"/);
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(x=>!x[1].includes('src='));
  assert.equal(scripts.length,2,'Preserve existing Component browser-test script boundaries');
  for(const script of scripts)new vm.Script(script[2]);
 }
 assert.equal(bodies[0],bodies[1],'Standalone and SAP-embedded copies must remain byte-for-byte identical.');
});
test('Shared kernels are mirrored beside each Component entrypoint',()=>{
 for(const name of ['nonprismatic-eigenbuckling.mjs','nonprismatic-ltb.mjs','dg25-example52-compression.mjs','dg25-example53-ltb.mjs']){
  const a=fs.readFileSync(path.join(root,web,name),'utf8'),b=fs.readFileSync(path.join(root,web,'sap2000-api/26.2.0/steel_component/',name),'utf8');
  assert.equal(a,b,name+' mirrored asset differs');
 }
});
