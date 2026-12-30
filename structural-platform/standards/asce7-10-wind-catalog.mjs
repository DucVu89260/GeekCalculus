/** Cards of the wind picker. `envelope-low-rise` keeps its own picture-based workspace; every other card opens a calculator of standards/wind. */
import { CALCULATORS } from './wind/index.mjs';
export const WIND_GROUPS = [
  {id:'envelope',chapter:28,vi:'MWFRS · Phương pháp đường bao',en:'MWFRS · Envelope procedure'},
  {id:'directional',chapter:27,vi:'MWFRS · Phương pháp hướng gió',en:'MWFRS · Directional procedure'},
  {id:'other',chapter:29,vi:'Công trình khác và bộ phận phụ trợ',en:'Other structures & building appurtenances'},
  {id:'cladding',chapter:30,vi:'Cấu kiện và bao che · C&C',en:'Components & cladding · C&C'},
  {id:'site',chapter:26,vi:'Thông số gió chung',en:'General wind parameters'},
];
export const WIND_BUILDINGS = [
  {id:'envelope-low-rise',group:'envelope',shape:'gable',ref:'Fig. 28.4-1',vi:'Nhà thấp tầng · Báo cáo có hình minh họa',en:'Low-rise buildings · Illustrated report',text:['Tường và mái, h ≤ 18 m, 5 phần báo cáo.','Walls and roofs, h ≤ 18 m, 5 report sections.']},
  ...Object.values(CALCULATORS).map(c=>({id:c.id,group:c.group,shape:c.shape,ref:c.ref,vi:c.title[0],en:c.title[1],text:c.scope})),
];
