import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateSeismic } from '../../../standards/asce7-10-seismic.mjs'
import { connectorBook, normalizeBook, previewBook } from '../../../standards/asce7-10-seismic-import.mjs'
import recorded from '../../../tests/fixtures/seismic-parity.json' with { type: 'json' }

// Results recorded from the Laravel services by scripts/seismic-parity-cases.php.
function same(actual, expected, path = '') {
  if (path.endsWith('.imported_at')) return
  if (typeof expected === 'number') return assert.ok(typeof actual === 'number' && Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)), `${path}: ${actual} instead of ${expected}`)
  if (expected === null || typeof expected !== 'object') return assert.equal(actual, expected, path)
  assert.ok(actual && typeof actual === 'object', path)
  // PHP writes an empty map as [].
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), path)
  for (const k of Object.keys(expected)) same(actual[k], expected[k], `${path}.${k}`)
}
const book = connectorBook(recorded.tables)
const dto = normalizeBook(book, recorded.mappings)

test('browser SAP2000 import equals the server import', () => {
  same(previewBook(book), recorded.preview, 'preview')
  same(dto, recorded.dto, 'dto')
})
for (const { name, input, result, error } of recorded.cases) test(`browser seismic run equals the server run: ${name}`, () => {
  if (error) return assert.throws(() => calculateSeismic(input, dto), { message: error })
  const { calculated_at, input: _, ...actual } = calculateSeismic(input, dto)
  const curve = actual.spectrum.curve
  if (curve) actual.spectrum.curve = { points: curve.length, every_16th: curve.filter((_, i) => i % 16 === 0) }
  same(actual, result, name)
})
test('empty text counts as missing, as on the server', () => {
  const { input } = recorded.cases[0]
  assert.throws(() => calculateSeismic({ ...input, project: { ...input.project, TL_source: '  ' } }), /TL source required/)
  assert.equal(calculateSeismic({ ...input, project: { ...input.project, Fa_override: '' } }).spectrum.override_review_required, false)
})
test('unsafe or ambiguous SAP2000 tables are refused', () => {
  const change = fn => { const t = structuredClone(recorded.tables); fn(t); return () => connectorBook(t) }
  assert.throws(change(t => { t[0].truncated = true }), /truncated/)
  assert.throws(change(t => { t[1].model = 'other.sdb' }), /same SAP model/)
  assert.throws(() => normalizeBook(book, recorded.mappings.map(m => ({ ...m, units: 'guess' }))), /unit/i)
})
