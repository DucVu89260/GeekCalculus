/**
 * Usual deflection limits of roof purlins, shown next to the limit input. `alone` is the ratio for one variable load
 * (L, Lr, S or W), `total` the one with dead load; null where the source gives none.
 * IBC: IBC 2018 Table 1604.3 and its notes a and f. REF: the table for pre-engineered buildings supplied by the user
 * (xaydungpro.org), itself based on IBC 2018 and AISC Design Guide 3. The MBMA manual itself has not been read.
 */
export const PURLIN_LIMITS = [
  { id: 'screwed', alone: 150, total: null, sources: ['IBC', 'REF'] },
  { id: 'seam', alone: null, total: 180, sources: ['REF'] },
  { id: 'ceiling', alone: 240, total: 180, sources: ['IBC', 'REF'] },
  { id: 'plaster', alone: 360, total: 240, sources: ['IBC', 'REF'] },
]
export const limitName = (id, vi) => ({
  screwed: vi ? 'Mái tôn bắt vít, không trần' : 'Screwed metal roof, no ceiling',
  seam: vi ? 'Mái tôn seam (standing seam)' : 'Standing seam metal roof',
  ceiling: vi ? 'Có trần, không phải thạch cao trát' : 'Ceiling other than plaster',
  plaster: vi ? 'Có trần thạch cao, vữa trát' : 'Plaster ceiling',
})[id]
export const sourceName = (id, vi) => ({ IBC: vi ? 'IBC 2018, Bảng 1604.3' : 'IBC 2018, Table 1604.3', REF: vi ? 'Bảng độ võng nhà tiền chế (xaydungpro.org)' : 'Pre-engineered building table (xaydungpro.org)' })[id]
