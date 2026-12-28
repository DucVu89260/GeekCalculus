import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const base=resolve(dirname(fileURLToPath(import.meta.url)),'../../components')
const parent=readFileSync(resolve(base,'DeckProfilePanel.vue'),'utf8')
const field=readFileSync(resolve(base,'DeckDecimalInput.vue'),'utf8')
const subgroup=parent.slice(parent.indexOf('<section class="profile-detail-sections">'),parent.indexOf(' <div class="profile-grid">'))

test('Steel Deck and Shear Stud inputs are isolated text fields, not native number spinners',()=>{
 assert.equal((subgroup.match(/<DeckDecimalInput /g)||[]).length,2)
 assert.doesNotMatch(subgroup,/type="number"/)
 assert.match(subgroup,/:model-value="profile\[key\]"/)
 assert.match(subgroup,/@update:model-value="set\(key,\$event,'raw-number'\)"/)
 assert.match(field,/<input type="text" inputmode="decimal"/)
 assert.doesNotMatch(field,/type="number"/)
})

test('multi-digit typing does NOT emit updates to parent on every keystroke',()=>{
 assert.match(field,/const draft=ref\(display\(props\.modelValue\)\)/)
 assert.match(field,/function input\(event\)\{\s*draft\.value=event\.target\.value/)
 assert.match(field,/@input="input"/)
 assert.match(field,/@blur="commit"/)
 assert.match(field,/@keydown\.enter\.prevent="\$event\.target\.blur\(\)"/)
 assert.match(field,/if\(!focused\.value\)draft\.value=display\(value\)/)
 const inputFn=field.slice(field.indexOf('function input('),field.indexOf('function commit('))
 assert.doesNotMatch(inputFn,/emit\(/)
 assert.match(field,/event\.target\.select\(\)/)
 const commitFn=field.slice(field.indexOf('function commit('),field.indexOf('</script>'))
 assert.match(commitFn,/emit\('update:modelValue',value\)/)
})

test('accepts keyboard decimal syntax and preserves three-decimal display only after committing',()=>{
 assert.ok(field.includes("raw.replace(',','.')"))
 assert.match(field,/\^\(\?:\\d\+/)
 assert.match(field,/Number\.isFinite\(value\)/)
 assert.match(field,/Number\(v\)\.toFixed\(3\)/)
 assert.match(field,/draft\.value=display\(value\)/)
 assert.match(field,/role="alert"/)
})

test('fastening remains checkbox and steel profile is the only numeric source',()=>{
 assert.match(subgroup,/type="checkbox"/)
 assert.match(parent,/type==='checkbox'\?Boolean\(value\)/)
 for(const key of ['steelFyMPa','steelPoissonRatio','insideRadiusMm','fastenerSpacingMm',
  'shearStudDiameterMm','shearStudHeightMm','shearStudSpacingMm'])
  assert.ok(parent.includes(key),key)
})


test('ALL general profile geometry/material numeric fields use multi-digit text component',()=>{
 const grid=parent.slice(parent.indexOf(' <div class="profile-grid">'),parent.indexOf('  <div class="profile-preview">'))
 assert.match(grid,/<input v-if="type==='text'" type="text"/)
 assert.match(grid,/<DeckDecimalInput v-else/)
 assert.match(grid,/:model-value="profile\[key\]"/)
 assert.match(grid,/@update:model-value="set\(key,\$event,'raw-number'\)"/)
 assert.doesNotMatch(grid,/type="number"/)
 assert.doesNotMatch(grid,/@input="set\(key,\$event\.target\.value/)
 const keys=['pitchMm','topFlatMm','bottomFlatMm','deckDepthMm','nominalThicknessMm',
 'coatingDeductionMm','slabTotalDepthMm','steelDensityKgM3','concreteUnitWeightKnM3',
 'meshMiscPercent','steelModulusMpa']
 for(const key of keys)assert.ok(parent.includes("['"+key+"'"),key)
 assert.equal((parent.match(/<DeckDecimalInput /g)||[]).length,3)
})

test('staged typing cannot set an intermediate invalid slab depth or recalculate the geometry on input',()=>{
 const decimalInputFn=field.slice(field.indexOf('function input('),field.indexOf('function commit('))
 assert.doesNotMatch(decimalInputFn,/emit\(/)
 assert.match(parent,/:required="true"/)
 assert.match(parent,/@update:model-value="set\(key,\$event,'raw-number'\)"/)
})
