import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../../public/hi-doubly-symmetric-aisc360-10.html',import.meta.url),'utf8');

test('Steel Design I/H toolbar exposes A4 Member Report, summary/detailed and VN/EN',()=>{
 assert.match(html,/id="member-report-open"/);
 assert.match(html,/id="member-report-dialog"/);
 assert.match(html,/id="report-variant"/);
 assert.match(html,/<option value="summary">/);
 assert.match(html,/<option value="detailed" selected>/);
 assert.match(html,/id="report-language"/);
 assert.match(html,/<option value="vi">Tiếng Việt<\/option>/);
 assert.match(html,/id="member-report-html"/);
 assert.match(html,/id="member-report-preview"/);
});
test('Report uses same current AISC result and canonical geometry, never legacy Excel',()=>{
 assert.match(html,/if\(!isAiscMode\(\)\)throw new Error\('Report is only available/);
 assert.match(html,/if\(latest.changed\|\|!verifiedResult\|\|!sharedResult\?\.canonical\)await run\(\)/);
 assert.match(html,/const input=structuredClone\(latest.input\),result=structuredClone\(verifiedResult\)/);
 assert.match(html,/const geometry=structuredClone\(sharedResult.canonical\)/);
 assert.match(html,/import\('\.\/aisc360-10-ih-report\.mjs'\)/);
 assert.match(html,/module.renderIHMemberReport\(\{/);
 assert.doesNotMatch(html,/module.calculateIH36010\(.*reportInput/);
});
test('Print/Save as PDF is browser A4 print, not a Docker or externally hosted service',()=>{
 assert.match(html,/window.open\('','_blank'\)/);
 assert.match(html,/Blob\(\[html\],\{type:'text\/html;charset=utf-8'\}\)/);
 assert.match(html,/member-report-open'\)\.disabled=true/);
 assert.match(html,/member-report-open'\)\.disabled=false/);
});
