/**
 * Distinct DeckSlab construction/service uniform-load case assembly.
 * PRELIMINARY ELASTIC load cases, NOT SDI / ASCE 7 strength combinations.
 * Input/outputs in kN/m². A 1 m strip has same numeric kN/m.
 * SDI C-2017 §2.4; FDDM2 §2.1, §4.9 and C-2017 Appendix 1 Figures 1–2.
 */
export const constructionDefaultLoads = Object.freeze({
  constructionLive:0.960, // 20 psf, wet concrete placement
  prePourLive:2.400,       // 50 psf, bare steel deck
  equipment:0,otherDead:0,point:2.190,line:0, // 150 lb/ft, 1 m strip
});
export const serviceDefaultLoads = Object.freeze({
  col:1,mell:3,otherDead:0,point:0,line:0,
});
export function assembleStageUniformLoad(stage,selected,dead,loads) {
  const values=[dead.steel,dead.concrete,dead.reinforcement,...Object.values(loads)]
  if(values.some(x=>!Number.isFinite(x)||x<0))
    throw Error('Nonnegative finite input required')
  const d=dead.steel+dead.concrete+dead.reinforcement
  if(stage==='construction'){
    if(!['wet','bare','dead','point'].includes(selected)) throw Error('Invalid construction case')
    if(selected==='point')return {status:'NOT_APPLICABLE',reason:'SDI point-load alternative pending',uniformLoadKnM2:null}
    if(loads.line>0)return {status:'NOT_APPLICABLE',reason:'Construction line load not implemented',uniformLoadKnM2:null}
    if(selected==='dead')return {status:'SUPPORTED',uniformLoadKnM2:d,terms:{D:d}}
    if(selected==='bare')return {status:'SUPPORTED',
      uniformLoadKnM2:dead.steel+loads.prePourLive+loads.equipment+loads.otherDead,
      terms:{D_DECK:dead.steel,L_PREPOUR:loads.prePourLive,E_CONST:loads.equipment,D_EXTRA:loads.otherDead}}
    return {status:'SUPPORTED',uniformLoadKnM2:d+loads.constructionLive+loads.equipment+loads.otherDead,
      terms:{D:d,L_CONST:loads.constructionLive,E_CONST:loads.equipment,D_EXTRA:loads.otherDead}}
  }
  if(stage==='service'){
    if(!['serviceTotal','dead','live'].includes(selected))throw Error('Invalid service case')
    if(loads.line>0||loads.point>0)return {status:'NOT_APPLICABLE',reason:'Service point/line solver pending',uniformLoadKnM2:null}
    if(selected==='live')return {status:'SUPPORTED',uniformLoadKnM2:loads.mell,terms:{MELL:loads.mell}}
    if(selected==='dead')return {status:'SUPPORTED',uniformLoadKnM2:d+loads.col+loads.otherDead,
      terms:{D:d,COL:loads.col,D_EXTRA:loads.otherDead}}
    return {status:'SUPPORTED',uniformLoadKnM2:d+loads.col+loads.otherDead+loads.mell,
      terms:{D:d,COL:loads.col,D_EXTRA:loads.otherDead,MELL:loads.mell}}
  }
  throw Error('Unknown stage')
}
