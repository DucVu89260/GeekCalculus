import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { prepareDesignJob } from '../../public/sap2000-api/26.2.0/design_handoff.mjs'
import { memberInput, memberReview, acceptsPanelMessage } from '../../src/components/memberSap.js'

test('Station and popup helpers stay identical to I/H', () => {
  const code = readFileSync(new URL('../../src/components/memberSap.js', import.meta.url), 'utf8')
  const html = ['ih-sap-station.js', 'hi-doubly-symmetric-aisc360-10.html'].map(f => readFileSync(new URL('../../public/' + f, import.meta.url), 'utf8')).join('\n')
  for (const fn of code.split('export {')[0].split('\nfunction ').slice(1))
    assert.ok(html.includes('function ' + fn.trim()), fn.split('(')[0])
  const frame = { contentWindow: {} },
    event = {
      origin: 'https://demo.test',
      source: frame.contentWindow,
      data: { nonce: 'abc', type: 'gc-ih-v2-data' },
    }
  assert.ok(acceptsPanelMessage(event, frame, 'abc', true, event.origin))
  assert.ok(!acceptsPanelMessage(event, frame, 'def', true, event.origin))
})
function fixture(key = 'pipe') {
  const model = 'example',
    pid = 42,
    frame = '17'
  const member = {
    frame,
    analysis_section: 'A',
    data: {
      geometry: { length_m: 4 },
      materials: { effective_material: 'Steel' },
      design_overwrites: [18, 19, 20].map((item) => ({
        item,
        status: 'ok',
        data: { Value: 0.5, ProgDet: false },
      })),
    },
  }
  const snapshot = {
    model,
    pid,
    units: { system: 'kN_m_C' },
    members: [member],
    sections: { A: { section_type: { key }, dimensions_mm: { t3_mm: 100, t2_mm: 80, tf_mm: 6, tw_mm: 6 } } },
    materials: { Steel: { normalized: { Fy_MPa: 345, Fu_MPa: 450 } } },
  }
  const rows = [0, 4].map((station) => ({
    frame,
    station,
    element_station: station,
    element: '17-1',
    output_case: 'ULS',
    case_kind: 'combo',
    step_num: 0,
    step_type: '',
    concurrency: 'concurrent',
    record_id: 's' + station,
    P: -20 + station,
    M3: -3,
    M2: 4,
    V2: 5,
    V3: -6,
    T: 0.1,
  }))
  return {
    model,
    pid,
    snapshot,
    dataset: { model, pid, units: 'kN_m_C', axes: 'SAP2000_local_123', rows },
    positions: { model },
  }
}
for (const [profile, key] of Object.entries({
  shs_rhs: 'tube',
  chs: 'pipe',
  circle: 'circular',
  angle: 'angle',
}))
  test(profile + ' · V2 dimensions, signed forces, provenance and lengths', () => {
    const data = memberReview(fixture(key), profile, prepareDesignJob)
    const { values: v, source } = memberInput(data, profile, 2, 'ASD')
    assert.deepEqual([v.n, v.mx, v.my, v.vy, v.vx, v.torque], [-18, -3, 4, 5, -6, 0.1])
    assert.deepEqual(source.row.provenance.source_record_ids, ['s0', 's4'])
    assert.equal(v.klx ?? v.lb, 2000)
    assert.equal(v.height ?? v.diameter ?? v.depth, 100)
    assert.equal(v.fy, 345)
    if (profile === 'chs') assert.equal(v.lv, '')
    if (profile !== 'circle') assert.equal(v.tn ?? v.thickness, 6)
  })
test('reject mixed units, model, shape, nonconcurrency, unsupported walls and element crossings', () => {
  for (const change of [
    (d) => d.dataset.pid++,
    (d) => (d.dataset.units = 'N_mm_C'),
    (d) => (d.snapshot.sections.A.section_type.key = 'tube'),
    (d) => (d.dataset.rows[1].record_id = 's0'),
  ]) {
    const d = fixture()
    change(d)
    assert.throws(() => memberReview(d, 'chs', prepareDesignJob))
  }
  const d = fixture()
  d.dataset.rows[1].element = '17-2'
  assert.throws(() => memberInput(memberReview(d, 'chs', prepareDesignJob), 'chs', 2, 'ASD'))
  d.dataset.rows[0].concurrency = 'envelope'
  assert.throws(() => memberInput(memberReview(d, 'chs', prepareDesignJob), 'chs', 0, 'ASD'))
  const a = fixture('angle')
  a.snapshot.sections.A.dimensions_mm.tf_mm = 5
  assert.throws(() => memberInput(memberReview(a, 'angle', prepareDesignJob), 'angle', 0, 'LRFD'))
})
test('Combo changes never mix stations. Program lengths and missing geometry require review', () => {
  const d = fixture()
  d.dataset.rows[1].output_case = 'ULS2'
  d.snapshot.members[0].data.design_overwrites[0].data.ProgDet = true
  d.snapshot.sections.A.dimensions_mm = {}
  const review = memberReview(d, 'chs', prepareDesignJob)
  assert.equal(
    review.rows.some((r) => r.provenance?.method === 'linear'),
    false,
  )
  const { values } = memberInput(review, 'chs', 0, 'LRFD')
  assert.equal(values.klx, '')
  assert.equal(values.diameter, '')
  assert.equal(values.lv, '')
})

test('I/H envelope shortlist keeps every original station for review, never interpolates Max/Min', () => {
  for (const step_type of ['Max', 'Min']) {
    const d = fixture()
    const sourceRows = d.dataset.rows.map((r) => ({ ...r, step_type }))
    d.envelope = { sourceRows }
    d.dataset.rows = sourceRows.slice(0, 1)
    const review = memberReview(d, 'chs', prepareDesignJob)
    assert.equal(review.rows.length, sourceRows.length)
    assert.equal(review.originals.size, sourceRows.length)
    assert.ok(review.rows.every((r) => r.provenance.method !== 'linear'))
    assert.throws(() => memberInput(review, 'chs', 0, 'ASD'))
    d.envelope.sourceRows = [...sourceRows, { ...sourceRows[0], frame: 'other' }]
    assert.throws(() => memberReview(d, 'chs', prepareDesignJob), /Frame mismatch/)
  }
})
test('a recognised combination blocks the other design method', () => {
  const data = fixture()
  for (const r of data.dataset.rows) r.case_kind = 'combination'
  const input = (methods, method) =>
    memberInput(memberReview({ ...data, combinationMethods: methods }, 'chs', prepareDesignJob), 'chs', 0, method)
  assert.throws(() => input({ ULS: 'LRFD' }, 'ASD'), /LRFD ≠ ASD/)
  assert.throws(() => input({ ULS: 'SERVICE' }, 'ASD'), /SERVICE ≠ ASD/)
  assert.ok(input({ ULS: 'LRFD' }, 'LRFD').values)
  assert.ok(input({ ULS: null }, 'ASD').values)
  assert.ok(input(undefined, 'ASD').values)
})
