/** Optional patterns of the SAP2000 table for buildings, off by default: torsion (Fig. 28.4-1 note 5), Case 2 of Fig. 27.4-8 and the minimum loads of 27.4.7 and 28.4.4. */
import { own as later } from './editions.mjs'
import { torsional } from './low-rise.mjs'
import { sapTotals } from './sap-models.mjs'
import { endFace, more, patterns, roofFace, sideOf } from './sap-loads.mjs'

export const hasSapOptions = id => id === 'low-rise-envelope' || id === 'directional-building'
/** Half of a face along its length: 1 next to X = 0 (Y = 0 for the ends), 2 at the other end. Both halves keep the loads of the whole. */
function halved(rows, sampled) {
  const end = face => (face > 4 ? ['Y = 0', 'Y = D'] : ['X = 0', 'X = W'])
  return rows.flatMap(r => (r.strip || r.half || r.face === 9 ? [r] : [1, 2].map(side => ({ ...r, side, area: `${r.area}${sampled && r.part === 'main' ? '-' : ''}${side === 1 ? 'A' : 'B'}`, name: more(r.name, `nửa phía ${end(r.face)[side - 1]}`, `half next to ${end(r.face)[side - 1]}`), values: [...r.values], zones: [...r.zones] }))))
}
const WALL_LEAST = 0.77; const ROOF_LEAST = 0.38
/** Adds the chosen patterns to the table `loads`. `each` is the low-rise table with the edge strips at one corner at a time. */
export function withOptions(id, i, g, form, loads, each) {
  const low = id === 'low-rise-envelope'; let rows = loads.rows.map(r => ({ ...r, values: [...r.values], zones: [...r.zones] })); const names = [...loads.patterns]; const report = []; const notes = []; const global = []
  const theta = i.roof === 'flat' ? 0 : low ? g.theta : g.s.theta; const force = (axis, sign, key) => (low ? g[key][axis] : (axis === 'X' ? g.totals.parallel ?? g.totals.y : g.totals.normal ?? g.totals.x ?? (sign > 0 ? g.totals.low : g.totals.high))[key])
  const list = low ? [] : patterns({ second: true }); const sums = low || !form.torsion ? null : sapTotals(id, i, g, loads)
  // The eccentricity goes to the rectangular parts of the windward and leeward walls and parapets; gables and roof slopes stay even.
  const across = (r, p) => r.part !== 'overhang' && !roofFace(r.face) && endFace(r.face) === (p.axis === 'X') && !(r.face > 4 && r.band?.[1] > i.he + 1e-6)
  /** Change of the pressure of a half that gives the torsion Fe for pattern k. */
  const lever = (rows, k, p) => {
    const B = p.axis === 'X' ? i.D : i.W; const pair = list.findIndex(t => t.axis === p.axis && t.sign === p.sign && t.second === p.second && t.k !== p.k)
    const outer = r => (r.part === 'parapet' ? r.values[k] : (r.values[k] + r.values[pair]) / 2); const held = rows.reduce((s, r) => s + (across(r, p) ? (sideOf(r.face) === 1 ? 1 : -1) * outer(r) * B / 2 * (r.part === 'parapet' ? i.hp - i.he : r.band[1] - r.band[0]) : 0), 0)
    const shift = 4 * g.e[p.axis] / B * sums[k].F[p.axis === 'X' ? 0 : 1] / held
    return (r, heavy) => (across(r, p) ? (r.side === heavy ? shift : -shift) * outer(r) : 0)
  }
  if (form.torsion) {
    rows = halved(rows, form.scheme === 'sample'); const sides = r => r.side ?? r.strip
    if (low) {
      const list = patterns({ corners: true }); const source = new Map(each.rows.map(r => [`${r.part}${r.face}${r.strip ?? ''}${r.half ?? ''}`, r]))
      for (const [k, p] of list.entries()) {
        names.push(p.name.replace('C', 'T')); report.push(null); const corner = p.axis === 'X' ? p.cy : p.cx
        for (const r of rows) {
          const from = source.get(`${r.part}${r.face}${r.strip ?? ''}${r.half ?? ''}`); const v = from.values[k]; const acts = p.axis === 'Y' || (r.face > 4 && r.face < 7)
          const side = r.face > 6 ? sideOf(r.face) : sides(r); const far = acts && side !== corner; const z = from.zones[k][0]; r.values.push(v === null ? null : !far ? v : r.part === 'main' && z ? torsional(i, theta, z[0], g.q, v, p.k === 1 ? g.GCpi : -g.GCpi) : 0.25 * v); r.zones.push(far && z && r.part !== 'parapet' ? [`${z}T`, `${z}T`] : from.zones[k])
        }
      }
      if (i.edition === '7-22') notes.push(later(['T1, T2 ở cuối tên tải: trường hợp xoắn 3 (gió Y) và 4 (gió X) của Hình 28.3-2, với góc đón gió T1 hoặc T2 (như C1, C2). Nửa nhà xa góc đó lấy hệ số vùng 1T đến 6T cùng toàn bộ GC_{pi}. Hình này không cho hệ số của parapet và mái đua; nửa xa của chúng lấy 25%. Nhà một tầng h ≤ 9,1 m được miễn (28.3.2).', 'T1, T2 at the end of a pattern name: torsional Load Cases 3 (wind Y) and 4 (wind X) of Fig. 28.3-2, for the windward corner T1 or T2 (as C1, C2). The half away from that corner takes the coefficients of zones 1T to 6T with the full GC_{pi}. The figure gives none for parapets and overhangs; their far half takes 25%. One-storey buildings with h ≤ 9.1 m are exempt (28.3.2).']))
      else notes.push(['T1, T2 ở cuối tên tải: trường hợp xoắn của Hình 28.4-1, chú thích 5, với góc đón gió T1 hoặc T2 (như C1, C2). Nửa nhà xa góc đó lấy 25% áp lực thiết kế (vùng 1T đến 6T). Nhà một tầng h ≤ 9,1 m được miễn.', 'T1, T2 at the end of a pattern name: torsional cases of Fig. 28.4-1, note 5, for the windward corner T1 or T2 (as C1, C2). The half away from that corner takes 25% of the design pressure (zones 1T to 6T). One-storey buildings with h ≤ 9.1 m are exempt.'])
    } else {
      for (const heavy of [1, 2]) for (const [k, p] of list.entries()) {
        names.push(`${p.name}T${heavy}`); report.push(0.75 * force(p.axis, p.sign, 'F')); const shift = lever(rows, k, p)
        for (const r of rows) { const v = r.values[k]; r.zones.push(r.zones[k]); r.values.push(v === null ? null : 0.75 * (v + shift(r, heavy))) }
      }
      notes.push([`T1, T2 ở cuối tên tải: trường hợp 2 của Hình 27.4-8, 75% áp lực cùng mô men xoắn M_{T} = 0,75Fe. Lệch tâm e được thể hiện bằng cách tăng áp lực ngoài của tường đón gió, khuất gió và parapet trên một nửa bề ngang và giảm trên nửa kia, cho đúng M_{T} với F là tổng lực ngang của bảng; T1 là nửa phía gốc tọa độ nặng hơn. Mái và phần tường trên mép mái lấy đều 75%. e_{X} = ${g.e.X.toFixed(2).replace('.', ',')} m cho gió X, e_{Y} = ${g.e.Y.toFixed(2).replace('.', ',')} m cho gió Y.`, `T1, T2 at the end of a pattern name: Case 2 of Fig. 27.4-8, 75% of the pressure with the torsion M_{T} = 0.75Fe. The eccentricity e is represented by a higher external pressure on the windward and leeward walls and parapets over one half of the width and a lower one over the other, which gives M_{T} with F the horizontal sum of the table; T1 has the heavier half at the origin. The roof and the walls above the eave keep 75%. e_{X} = ${g.e.X.toFixed(2)} m for wind X, e_{Y} = ${g.e.Y.toFixed(2)} m for wind Y.`])
    }
  }
  if (form.both && !low) {
    const signs = [1, -1].flatMap(x => [1, -1].map(y => ({ X: x, Y: y }))); const mark = v => (v > 0 ? '+' : '-')
    // Case 4: both torsions turn the same way. T1 is counterclockwise seen from above.
    for (const turn of form.torsion ? [0, 1, -1] : [0]) for (const n of [1, 2, 3, 4]) for (const sign of signs) {
      const at = Object.fromEntries(['X', 'Y'].map(axis => [axis, list.findIndex(p => p.axis === axis && p.sign === sign[axis] && p.k + (p.second ? 2 : 0) === n)]))
      const shift = turn ? { X: lever(rows, at.X, list[at.X]), Y: lever(rows, at.Y, list[at.Y]) } : null; const heavy = { X: turn * sign.X > 0 ? 1 : 2, Y: turn * sign.Y > 0 ? 2 : 1 }
      names.push(`WD${n}${mark(sign.X)}${mark(sign.Y)}${turn ? `T${turn > 0 ? 1 : 2}` : ''}`); report.push(null)
      for (const r of rows) {
        const own = roofFace(r.face) ? ((n < 3 ? r.values[at.X] <= r.values[at.Y] : r.values[at.X] >= r.values[at.Y]) ? 'X' : 'Y') : endFace(r.face) ? 'X' : 'Y'; const v = r.values[at[own]]
        r.zones.push(r.zones[at[own]]); r.values.push(v === null ? null : turn ? 0.563 * (v + shift[own](r, heavy[own])) : 0.75 * v)
      }
    }
    notes.push(['WD: trường hợp 3 của Hình 27.4-8, gió X và Y đồng thời, mỗi hướng 75%; hai dấu là chiều gió X rồi chiều gió Y, số 1 đến 4 như trên.' + (form.torsion ? ' Có T1, T2 là trường hợp 4: 56,3% hai hướng cùng mô men xoắn của cả hai, T1 xoay ngược chiều kim đồng hồ khi nhìn từ trên xuống.' : ' Trường hợp 4 có thêm khi bật trường hợp 2.') + ' Mỗi tường lấy áp lực của hướng gió vuông góc với nó, không lấy hút mặt bên. Mỗi mặt mái lấy hướng có lực hút lớn hơn (số 1, 2) hoặc nhỏ hơn (số 3, 4), không cộng hai hướng. Áp lực trong nhân cùng hệ số.', 'WD: Case 3 of Fig. 27.4-8, wind X and Y together, 75% of each; the two signs are the direction of wind X, then of wind Y; numbers 1 to 4 as above.' + (form.torsion ? ' With T1, T2 it is Case 4: 56.3% of both directions with the torsion of both, T1 counterclockwise seen from above.' : ' Case 4 is added when Case 2 is on.') + ' Each wall takes the pressure of the wind normal to it, not the side suction. Each roof face takes the direction with the larger suction (numbers 1, 2) or the smaller one (3, 4), not the sum. The internal pressure has the same factor.'])
  }
  if (form.least) {
    const tilt = Math.sin(theta * Math.PI / 180)
    for (const axis of ['X', 'Y']) for (const sign of [1, -1]) {
      global[names.length] = axis; names.push(`W${axis}M${sign > 0 ? '+' : '-'}`); while (report.length < names.length - loads.patterns.length - 1) report.push(null); report.push(force(axis, sign, 'least'))
      for (const r of rows) {
        const meets = r.face !== 9 && endFace(r.face) === (axis === 'X') && (i.roof === 'mono' && r.face === 2 ? sign > 0 : sideOf(r.face) === (sign > 0 ? 1 : 2)); const p = !meets || r.part === 'overhang' ? 0 : !roofFace(r.face) ? WALL_LEAST : ROOF_LEAST * tilt
        r.values.push(p ? sign * p : null); r.zones.push(['', ''])
      }
    }
    notes.push(['WXM, WYM: tải tối thiểu 0,77 kPa trên tường và 0,38 kPa trên hình chiếu đứng của mái ' + (low ? '(28.4.4)' : '(27.4.7)') + ', tác dụng theo trục tổng thể X hoặc Y; trên mái đã nhân sinθ vì SAP2000 lấy diện tích thật của tấm. Trường hợp này xét riêng, không cộng với các tải gió khác.', 'WXM, WYM: minimum load of 0.77 kPa on walls and 0.38 kPa on the vertical projection of the roof ' + (low ? '(28.4.4)' : '(27.4.7)') + ', along the global X or Y axis; the roof value includes sinθ because SAP2000 uses the true area. It is a separate case, not added to the other wind loads.'])
  }
  const own = loads.patterns.map((name, k) => loads.report?.[k] ?? force(name[1], name.includes('-') ? -1 : 1, 'F'))
  return { ...loads, patterns: names, rows, global, report: [...own, ...report], notes: [...loads.notes, ...notes] }
}
