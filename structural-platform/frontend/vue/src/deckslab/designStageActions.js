/**
 * DeckSlab design ACTIONS (not section resistance).
 * Construction factors: ANSI/SDI C-2017 §2.4.A.2.b, Eqs. 2.4.4 to 2.4.6:
 *   wet concrete: 1.6 w_dc + 1.2 w_dd + 1.4 w_lc
 *   point load:   1.6 w_dc + 1.2 w_dd + 1.4 P_lc (P_lc replaces w_lc)
 *   pre-pour:     1.2 w_dd + 1.4 w_cdl
 * Steel mesh and additional permanent construction actions are mapped to the
 * user-adjustable deck/permanent factor as a stated engineering assumption.
 * Service: simplified ASCE 7-16 §2.3.1 floor gravity 1.2D+1.6L.
 * These are editable single-action templates, NOT a full combination envelope.
 */
export const defaultDesignFactors = Object.freeze({
  construction:Object.freeze({
    deck:1.2,concrete:1.6,mesh:1.2,constructionLive:1.4,point:1.4,
    prePourLive:1.4,equipment:1.4,otherDead:1.2,
  }),
  service:Object.freeze({
    dead:1.2,col:1.2,otherDead:1.2,live:1.6,
  }),
});
const isValid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
export function calculateFactoredStageLoad(stage,selected,dead,loads,factors){
  if(!['construction','service'].includes(stage)) throw Error('Invalid design stage');
  if(!dead||!loads||!factors||Object.values(factors).some(x=>!isValid(x)))
    throw Error('All load factors must be finite nonnegative numbers');
  if(![dead.steel,dead.concrete,dead.reinforcement].every(isValid))
    throw Error('Calculated D components are invalid');
  if(Object.values(loads).some(x=>!isValid(x)))
    throw Error('Loads must be finite nonnegative');
  const parts=[];
  function add(key,nominal,factor){
    if(!isValid(factor))throw Error('Missing or invalid factor for '+key);
    parts.push({key,nominalKnM2:nominal,factor,designKnM2:nominal*factor});
  }
  if(stage==='construction'){
    if(loads.line>0)
      return {status:'NOT_APPLICABLE',reason:'Point/line loads are reserved; no factored design action available.'};
    if(['wet','point','dead'].includes(selected)){
      add('D_DECK',dead.steel,factors.deck);
      add('D_CONCRETE',dead.concrete,factors.concrete);
      add('D_MESH',dead.reinforcement,factors.mesh);
      if(selected!=='dead'){
        if(selected==='wet')add('L_CONST',loads.constructionLive,factors.constructionLive);
        add('E_CONST',loads.equipment,factors.equipment);
        add('D_CONST',loads.otherDead,factors.otherDead);
      }
    } else if(selected==='bare'){
      add('D_DECK',dead.steel,factors.deck);
      add('L_PREPOUR',loads.prePourLive,factors.prePourLive);
      add('E_CONST',loads.equipment,factors.equipment);
      add('D_CONST',loads.otherDead,factors.otherDead);
    } else throw Error('Unsupported construction case');
  } else {
    if(loads.line>0||loads.point>0)
      return {status:'NOT_APPLICABLE',reason:'Point/line loads are reserved; no factored design action available.'};
    if(selected==='serviceTotal'||selected==='dead'){
      add('D_DECK',dead.steel,factors.dead);
      add('D_CONCRETE',dead.concrete,factors.dead);
      add('D_MESH',dead.reinforcement,factors.dead);
      add('COL',loads.col,factors.col);
      add('SDL',loads.otherDead,factors.otherDead);
    }
    if(selected==='serviceTotal'||selected==='live')
      add('MELL',loads.mell,factors.live);
    if(!['serviceTotal','dead','live'].includes(selected))
      throw Error('Unsupported service case');
  }
  const nominalKnM2=parts.reduce((sum,p)=>sum+p.nominalKnM2,0);
  const designKnM2=parts.reduce((sum,p)=>sum+p.designKnM2,0);
  // Concentrated construction load per 1 m strip; kept apart from the kN/m² parts.
  const pointLoad=stage==='construction'&&selected==='point'
    ?{key:'P_CONST',nominalKn:loads.point,factor:factors.point,designKn:loads.point*factors.point}:null;
  if(pointLoad&&!isValid(pointLoad.designKn))throw Error('Missing or invalid factor for P_CONST');
  return {status:'SUPPORTED',stage,selected,nominalKnM2,designKnM2,pointLoad,
    parts,method:'Editable LRFD gravity action template',
    warnings:[
      'Demand only: section resistance and D/C are not verified.',
      'Single simultaneous full-span UDL, not patterned load envelope or full ASCE 7 combination set.',
      ...(stage==='construction'?['Construction extra dead and mesh use user-selected permanent factors; 1.4 equipment is provisional.'] : []),
    ]};
}
