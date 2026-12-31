/**
 * Runs the Symmetric I/H calculator over many stations. Lengths, K, Cb, forces, section and the check itself come from the block
 * shared with the I/H Symmetric page (public/ih-sap-station.js, passed in as `block`); here is only the loop and the worst case.
 */
/** The shared block with messages in both languages; words.js shows the one in use. */
export const stationBlock = shared => shared.create({ panelText: (vi, en) => `⟦${vi}|${en}⟧`, threeDecimals: v => v.toFixed(3), displayInputNumber: Number })

const NEAR = 1e-6
/** What the page asks the user to confirm for one member. In a batch it is assumed and reported with the result. */
export function assumptions(member, { sapAbsoluteGap, sapAssignment, sapSteelPlan }) {
  const out = []; const nonprismatic = member.section_type?.key === 'nonprismatic'; if (!nonprismatic) return { gap: null, notes: out }
  const gap = sapAbsoluteGap(member); const plan = sapSteelPlan(member)
  if (gap?.canConfirm && gap.complete) out.push(['Tổng các đoạn nonprismatic bằng chiều dài thông thủy, nên các đoạn được rải trên chiều dài thông thủy', 'The nonprismatic segments add up to the clear length, so they are laid out over the clear length'])
  if (sapAssignment(member).manual) out.push(['Không đọc được phạm vi gán tiết diện nonprismatic; xem như phủ cả thanh', 'The extent of the nonprismatic assignment could not be read; it is taken over the whole frame'])
  if (plan.verify && plan.name && plan.strength && !plan.conflict) out.push([`Vật liệu của các đoạn lấy chung là ${plan.name}`, `${plan.name} is used as the common steel of all segments`])
  return { gap, notes: out }
}
/** Cb as on the page: F1-1 over the brace interval that holds the station, or Cb = 1. At a brace point the interval with the smaller Cb counts. */
export function cbAt(block, review, row, member, lb, mode) {
  const one = reason => ({ value: 1, basis: 'CONSERVATIVE', start: null, reason })
  if (mode === 'CONSERVATIVE') return one(null)
  if (block.sapDefaultBasis(member, lb) === 'CONSERVATIVE') return one(['Lb = L, dài hơn đoạn thông thủy có nội lực', 'Lb = L, longer than the clear length with forces'])
  if (lb > member.length.value + NEAR) return one(['Lb dài hơn thanh SAP2000', 'Lb is longer than the SAP2000 frame'])
  const found = []; let reason = ['Station nằm ngoài các đoạn giằng', 'The station lies outside the brace intervals']
  const span = side => block.sapStationSpan(member, row.station_m, lb, 'AUTO', side, NaN); const first = span('LEFT')
  for (const side of first?.boundary ? ['LEFT', 'RIGHT'] : first ? ['LEFT'] : []) {
    const { start } = span(side)
    try {
      const diagram = block.sapSegmentDiagram(review, row, member, lb, start, 'AUTO')
      if (block.sapBoundaryChoice(review, row, diagram)) continue // this record belongs to the interval on the other side
      const { value } = review.cbF11(diagram); if (Number.isFinite(value)) found.push({ value, basis: 'F11', start, reason: null })
    } catch (error) { reason = [error.message, error.message] }
  }
  return found.length ? found.reduce((a, b) => (b.value < a.value ? b : a)) : one(reason)
}
/** Force rows of one member → checks by the I/H Symmetric calculator. `sections` are the SAP2000 sections of the snapshot. */
export async function designSymmetric(item, rows, { engines, method, snapshot, settings, onProgress }) {
  const { ih, block, factors } = engines; const { resolveSapProfile, sapCanDesign, sapSegmentSide, sapSeriesKey, stationPacket } = block; const L = item.lengths
  const member = structuredClone({ ...item.job, design_overwrites: null, sap_design_results: null }); block.sapPrepareMembers({ members: [member] }, snapshot)
  for (const [key, own] of [['major', 'Lx'], ['minor', 'Ly'], ['ltb', 'Lb']]) Object.assign(member.unbraced_lengths[key], { value: L[own].value, unit: 'm', source: L[own].source, status: 'provided' })
  const { gap, notes } = assumptions(member, block); const absoluteLengths = gap?.canConfirm && gap.complete ? true : null
  const series = Map.groupBy(item.rows, sapSeriesKey); const shapes = new Map(); const out = []; let best = null
  const values = { major: L.Lx.value, minor: L.Ly.value, ltb: L.Lb.value, method, absoluteLengths, steelConfirmed: true, fullConfirmed: true, pattern: 'AUTO' }
  const cases = rows.flatMap(row => {
    // At a plate step the record's element tells the side. Without that both sides are checked with the same forces.
    try {
      const side = sapSegmentSide({ dataset: { rows: series.get(sapSeriesKey(row)) ?? [] } }, row)
      const { profile } = resolveSapProfile(member, row, ih.stationReferenceMember, true, side, absoluteLengths)
      return profile.ambiguous ? [-1e-4, 1e-4].map(d => ({ ...row, station_m: row.station_m + d })) : [row]
    } catch { return [row] }
  })
  for (const [index, row] of cases.entries()) {
    const entry = { row, ratio: null, check: null, blocked: true, reference: false, reason: '' }
    try {
      if (!sapCanDesign(row)) throw Error('Envelope/modal/nonconcurrent vector: choose a concurrent constituent case/combo/step.')
      const review = { ...ih, job: { ...item.header, members: [member], cases: [row] }, dataset: { rows: series.get(sapSeriesKey(row)) ?? [] } }
      const cb = cbAt(block, review, row, member, L.Lb.value, settings.cb); entry.cb = cb
      const packet = stationPacket(review, 0, { ...values, basis: cb.basis, start: cb.start })
      const shape = JSON.stringify(packet.input.section); if (!shapes.has(shape)) shapes.set(shape, await ih.calculateHISectionProperties(packet.input.section, {}))
      const result = block.calculateSapStation(ih, ih.designActions, packet.input, shapes.get(shape), method, factors, packet.source.profile)
      const { blockers, checks } = result.member_compliance; const top = checks.filter(c => Number.isFinite(c.utilization)).reduce((a, b) => (a && a.utilization >= b.utilization ? a : b), null)
      Object.assign(entry, { ratio: top?.utilization ?? null, check: top?.key ?? null, blocked: blockers.length > 0, reference: packet.source.profile.variable, reason: blockers.map(b => b.reason).join('; ') })
      if (top && !(best && best.ratio >= top.utilization)) best = { ratio: top.utilization, row, check: top.key, clause: top.clause ?? null, cb, packet, result, reference: entry.reference }
    } catch (error) { entry.reason = error.message }
    out.push(entry); if (index % 20 === 0) { onProgress(index + 1, cases.length); await new Promise(r => setTimeout(r, 0)) }
  }
  return {
    rows: out, notes, governing: best && { row: best.row, ratio: best.ratio, check: best.check, clause: best.clause, cb: best.cb, failed: best.ratio > 1 },
    detail: best && { kind: 'i', packet: best.packet, result: best.result, reference: best.reference },
  }
}
