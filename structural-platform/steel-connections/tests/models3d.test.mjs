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
  for (const id of Object.keys(CALCULATORS)) assert.ok(hasModel(id) || id === 'extended_end_plate', id)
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

const VARIANTS = {
  double_angle_shear: [{ atBeam: 'WELD' }, { atSupport: 'WELD' }, { 'beam.dct': 40, 'beam.c': 120 }], single_angle_shear: [{ atBeam: 'WELD', atSupport: 'WELD' }], unstiffened_seat: [{ atSupport: 'WELD' }],
  direct_welded_moment: [{ 'flange.weld': 'FILLET' }, { 'column.stiff': true }], bolted_beam_splice: [{ 'inner.on': true }, { 'web.columns': 2 }], bolted_column_splice: [{ 'inner.on': true }],
  bolt_group: [{ e: 0 }, { e: -200 }, { columns: 1 }], weld_group: [{ shape: 'LINES' }, { shape: 'L' }, { shape: 'BOX' }, { shape: 'HORIZ' }, { shape: 'LINE' }, { e: -100 }],
  headed_anchor: [{ 'rod.plate': 80 }, { nx: 1, ny: 1 }, { nx: 3, ny: 3 }], hooked_anchor: [{ nx: 1 }], expansion_anchor: [{ nx: 1, ny: 1 }, { nx: 3, sx: null }, { 'rod.type': 'DISP', 'conc.cracked': false }],
  hss_t_y: [{ shape: 'ROUND' }, { 'branch.theta': 45 }], hss_x: [{ shape: 'ROUND', 'branch.theta': 60 }], hss_k_n: [{ shape: 'ROUND' }, { layout: 'OVERLAP' }, { layout: 'OVERLAP', over: '1', shape: 'ROUND' }, { 'tens.theta': 90 }],
  hss_longitudinal_plate: [{ shape: 'ROUND' }, { through: true }], hss_transverse_plate: [{ shape: 'ROUND' }, { kind: 'X' }, { shape: 'ROUND', kind: 'X', 'plate.l': 219 }],
  brace_gusset: [{ attach: 'WELD' }, { planes: 1 }, { side: 'WEB' }, { columns: 2 }, { theta: 30 }], hss_slotted_gusset: [{ shape: 'ROUND' }, { side: 'WEB', theta: 60 }],
  rbs: [{ sides: '1' }, { top: 'TOP' }, { 'cp.t': 0, 'dp.t': 0 }], wuf_w: [{ sides: '2' }, { top: 'TOP' }], support_bracket: [{ attach: 'BOLT' }], hanger_connection: [{ 'tee.kind': 'WELDED' }, { n: 3 }], purlin_girt_cleat: [{ plies: 2 }, { columns: 1, rows: 3 }],
}
test('the models draw for the other input options', () => {
  for (const [id, list] of Object.entries(VARIANTS)) for (const change of list) {
    const model = modelOf(id, change); const f = draw(model.scene, model.view)
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined/.test(model.scene.legend.join()), `${id} ${JSON.stringify(change)}`)
  }
  // A cross joint has two branches, a round chord has no flat wall, bolts of a splice follow the rows.
  const faces = (id, change) => modelOf(id, change).scene.items.filter(i => i.fill).length
  assert.ok(faces('hss_x') > faces('hss_t_y')); assert.ok(faces('hss_t_y', { shape: 'ROUND' }) > faces('hss_t_y'))
  assert.equal(faces('bolted_beam_splice', { 'plate.rows': 5 }) - faces('bolted_beam_splice'), 8 * 24)
  assert.equal(faces('bolt_group', { rows: 5 }) - faces('bolt_group'), 2 * 24)
  // A column splice stands upright: its longest side is vertical.
  const size = (id, axis) => extent(modelOf(id).scene, axis)
  assert.ok(size('bolted_column_splice', 2) > size('bolted_column_splice', 0)); assert.ok(size('bolted_beam_splice', 0) > size('bolted_beam_splice', 2))
})

test('review fixes: hidden empty fields, welded brace faces, round through plate, anchor spacing, thick walls', () => {
  const clean = model => { const f = draw(model.scene, model.view, { width: 400, height: 300 }); assert.ok(!/NaN|Infinity|undefined/.test(JSON.stringify(f.shapes) + model.scene.legend.join())); return f }
  const faces = model => model.scene.items.filter(i => i.fill).length
  // A spacing hidden by "one column" or "one row" may be empty.
  for (const [id, change] of [['bolted_beam_splice', { 'web.gauge': null }], ['bolted_column_splice', { 'web.gauge': null }], ['headed_anchor', { nx: 1, sx: null }], ['hooked_anchor', { ny: 1, sy: null }], ['purlin_girt_cleat', { rows: 1, pitch: null }], ['purlin_girt_cleat', { columns: 1, gauge: null }], ['bolt_group', { columns: 1, gauge: null }]]) assert.ok(faces(modelOf(id, change)) > 20 && clean(modelOf(id, change)), id)
  assert.equal(faces(modelOf('purlin_girt_cleat', { columns: 1, gauge: null })), faces(modelOf('purlin_girt_cleat', { columns: 1 })))
  // A welded brace follows the welded faces, not the bolt shear planes.
  assert.equal(faces(modelOf('brace_gusset', { attach: 'WELD', faces: 1, planes: 2 })) + 6, faces(modelOf('brace_gusset', { attach: 'WELD', faces: 2, planes: 1 })))
  // The through plate exists for a rectangular HSS only.
  const low = change => Math.min(...modelOf('hss_longitudinal_plate', change).scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[2])))
  assert.ok(low({ through: true }) < -100 - 1); assert.ok(low({ through: true, shape: 'ROUND' }) >= -219 / 2 - 1e-6)
  // s_x is one spacing; the side edge c_y1 is on the +y side as in the plan.
  const anchors = modelOf('headed_anchor', { nx: 3, ny: 3, sx: 150, sy: 120, cy1: 150, cy2: 600 }).scene
  const sx = anchors.dims.find(d => d.text.startsWith('s_{x}')); assert.equal(Math.round(Math.abs(sx.q[0] - sx.p[0])), 150)
  const ys = anchors.items.filter(i => i.fill === '#d6d3cd' || i.opacity < 1).flatMap(i => i.points.map(p => p[1])); assert.equal(Math.round(Math.max(...ys)), 120 + 150); assert.equal(Math.round(Math.min(...ys)), -120 - 600)
  // A wall as thick as the section must not hang the drawing.
  clean(modelOf('hss_k_n', { shape: 'ROUND', 'comp.D': 6 })); clean(modelOf('hss_slotted_gusset', { shape: 'ROUND', 'brace.t': 139.7 })); clean(modelOf('hss_x', { shape: 'ROUND', 'branch.t': 114 }))
  // In a narrow figure the drawing starts below a legend of three lines or more.
  for (const id of ['brace_gusset', 'bolted_beam_splice', 'moment_base']) {
    const f = clean(modelOf(id)); const legend = f.shapes.filter(s => s[0] === 'text' && s[1]['text-anchor'] === 'start' && s[1].x === 14).map(s => s[1].y); const top = Math.min(...f.shapes.filter(s => s[0] === 'path' && s[1].d.endsWith('Z')).flatMap(s => [...s[1].d.matchAll(/[ML][\d.-]+ ([\d.-]+)/g)].map(m => Number(m[1]))))
    assert.ok(Number.isFinite(top) && (legend.length < 3 || top >= Math.max(...legend)), `${id}: ${top} ${Math.max(...legend)}`)
  }
})
