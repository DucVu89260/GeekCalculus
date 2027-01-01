import test from 'node:test'
import assert from 'node:assert/strict'
import tables from '../../qcvn02-2022-locations.json' with { type: 'json' }
import { communesOf, districtsOf, newPlace, oldCommunesOf, oldPlace, oldProvinces, provinces, qcvnRows, sourcesOf, targetsOf } from '../places/places.mjs'

const find = (province, district, commune) => { const d = districtsOf(oldProvinces.find(p => p.name.endsWith(province)).code).find(k => k.name === district); return oldCommunesOf(d.code).find(c => c.name === commune).code }

test('the lists have the official numbers of units', () => {
  assert.equal(provinces.length, 34); assert.equal(oldProvinces.length, 63)
  const all = provinces.flatMap(p => communesOf(p.code)); assert.equal(all.length, 3321)
  const count = kind => all.filter(c => c.name.startsWith(kind)).length
  assert.deepEqual([count('Phường '), count('Xã '), count('Đặc khu ')], [709, 2599, 13])
  assert.deepEqual(oldProvinces.filter(p => !tables.provinces.some(q => q.id === p.qcvn)), [])
  assert.equal(new Set(oldProvinces.map(p => p.qcvn)).size, 63)
})
test('an old commune leads to its new ones and back', () => {
  const code = find('Hà Nội', 'Quận Ba Đình', 'Phường Trúc Bạch'); const names = targetsOf(code).map(t => t.commune.name)
  assert.ok(names.includes('Phường Ba Đình')); assert.ok(sourcesOf(targetsOf(code)[0].commune.code).some(s => s.commune.code === code))
  assert.equal(oldPlace(code).province.name, 'Thành phố Hà Nội')
  const long = targetsOf(find('Đồng Nai', 'Huyện Long Thành', 'Thị trấn Long Thành')); assert.deepEqual(long.map(t => [t.commune.name, t.province.name]), [['Phường Long Thành', 'Thành phố Đồng Nai']])
  assert.equal(newPlace('99999'), null); assert.equal(oldPlace('x'), null); assert.deepEqual(targetsOf('x'), [])
})
test('rows of QCVN 02:2022 follow from the old name, and are left open where the names do not settle them', () => {
  const at = (...path) => { const r = qcvnRows(tables, find(...path)); return [r.wind.row?.location ?? r.wind.why, r.seismic.row?.location ?? r.seismic.why] }
  assert.deepEqual(at('Hồ Chí Minh', 'Huyện Củ Chi', 'Thị trấn Củ Chi'), ['Huyện Củ Chi', 'Huyện Củ Chi'])
  assert.match(at('Hồ Chí Minh', 'Thành phố Thủ Đức', 'Phường Linh Trung')[0], /^Tất cả/)
  assert.deepEqual(at('Hồ Chí Minh', 'Quận 1', 'Phường Bến Nghé')[1], 'Quận 1')
  assert.match(at('Hà Nội', 'Huyện Mỹ Đức', 'Xã Đại Hưng')[0], /xã Đại Hưng/); assert.equal(at('Hà Nội', 'Huyện Mỹ Đức', 'Thị trấn Đại Nghĩa')[0], 'communes')
  assert.equal(oldCommunesOf(districtsOf(oldProvinces.find(p => p.name === 'Tỉnh Nghệ An').code).find(d => d.name === 'Thành phố Vinh').code).every(c => qcvnRows(tables, c.code).wind.why === 'joined'), true)
  assert.match(at('Kiên Giang', 'Huyện Kiên Hải', 'Xã An Sơn')[0], /Kiên Hải/)
  assert.equal(qcvnRows(tables, 'x'), null)
})
