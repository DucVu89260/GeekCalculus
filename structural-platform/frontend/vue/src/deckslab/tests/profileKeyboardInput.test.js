import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const text=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components/DeckProfilePanel.vue'),'utf8')
const subgroup=text.slice(text.indexOf('<section class="profile-detail-sections">'),text.indexOf(' <div class="profile-grid">'))
test('Steel Deck / Stud number controls are keyboard-only text and never scroll-spinners',()=>{
 assert.equal((subgroup.match(/type="text" inputmode="decimal"/g)||[]).length,2)
 assert.equal((subgroup.match(/type="number"/g)||[]).length,0)
 assert.equal((subgroup.match(/@blur="commitNumber\(key\)"/g)||[]).length,2)
 assert.equal((subgroup.match(/@keydown\.enter\.prevent/g)||[]).length,2)
 assert.match(subgroup,/shearStudDiameterMm|studDetails/)
})
test('Typing is buffered; typed decimal values are not rounded every keystroke',()=>{
 assert.match(text,/numericDrafts=reactive\(\{\}\)/)
 assert.match(text,/numericDrafts\[key\]=value/)
 assert.match(text,/set\(key,value,'raw-number'\)/)
 assert.match(text,/type==='raw-number'\?value/)
 assert.match(subgroup,/numericDrafts\[key\]\?\?inputValue/)
 assert.match(text,/normalized=raw\.replace\(',', '\.'\)/)
 assert.match(text,/Number\.isFinite\(value\)/)
})
test('Boolean fastening checkboxes stay explicitly boolean and outside text handler',()=>{
 assert.match(subgroup,/type="checkbox"/)
 assert.match(text,/type==='checkbox'\?Boolean\(value\)/)
 assert.match(text,/numericErrors\[key\]/)
})
