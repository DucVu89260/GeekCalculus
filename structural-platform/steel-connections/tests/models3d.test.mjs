import assert from 'node:assert/strict'
import test from 'node:test'
import { CALCULATORS } from '../modules/index.mjs'
import { defaults, toInput, write } from '../modules/base.mjs'
import { MODELS, draw, hasModel } from '../modules/models3d.mjs'

const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
const modelOf = (id, change = {}) => { const c = CALCULATORS[id]; const form = defaults(c); for (const [k, v] of Object.entries(change)) write(form, k, v); return MODELS[id](toInput(c, form), false)[0] }
const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }

test('every 3D model belongs to a calculator and draws finite shapes in each preset view', () => {
  for (const id of Object.keys(MODELS)) {
    assert.ok(CALCULATORS[id], id); assert.ok(hasModel(id))
    for (const vi of [true, false]) {
      const [model] = MODELS[id](toInput(CALCULATORS[id], defaults(CALCULATORS[id])), vi)
      assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length > 0, id)
      for (const view of VIEWS) {
        const f = draw(model.scene, { ...model.view, ...view })
        assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${id} ${JSON.stringify(view)}`)
        const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14), id)
      }
    }
  }
  assert.equal(hasModel('bolt_group'), false)
})

test('the models follow the entered dimensions', () => {
  // Beam depth: the web of the shear tab beam grows by the same amount.
  assert.equal(Math.round(extent(modelOf('shear_tab', { 'beam.d': 600, 'plate.L': 300 }).scene, 2) - extent(modelOf('shear_tab').scene, 2)), 200)
  // Bolt rows: three hexagonal prisms of eight faces for each added bolt.
  const faces = id => change => modelOf(id, change).scene.items.filter(i => i.fill).length
  assert.equal(faces('shear_tab')({ rows: 3 }) - faces('shear_tab')({ rows: 2, 'plate.L': 300 }), 24)
  assert.equal(faces('bolted_flange_plate')({ 'plate.rows': 5 }) - faces('bolted_flange_plate')({}), 4 * 24)
  // Base plate: the plan of the model is the concrete block.
  const base = modelOf('moment_base', { 'conc.N': 1500, 'conc.B': 1400 }).scene
  assert.equal(Math.round(extent(base, 0)), 1500); assert.equal(Math.round(extent(base, 1)), 1400)
  // Continuity plates add four boxes.
  assert.equal(faces('welded_flange_plate')({ 'column.stiff': true }) - faces('welded_flange_plate')({}), 24)
})

test('a coped beam loses its flange over the cope', () => {
  const xs = change => Math.min(...modelOf('shear_tab', change).scene.items.filter(i => i.fill && i.points.every(p => Math.abs(p[2] - (400 + 150)) < 1e-9)).flatMap(i => i.points.map(p => p[0])))
  assert.equal(Math.round(xs({ 'beam.dct': 40, 'beam.c': 120 }) - xs({})), 120)
})
