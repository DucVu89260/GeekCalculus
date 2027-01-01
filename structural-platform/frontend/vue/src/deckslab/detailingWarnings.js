/**
 * Cover and room for bars and studs in the slab. Shared by S9, the input warnings and the report.
 * SDI C-2017 §2.4.B.6.a, ACI 318-19 Table 20.5.1.3.1, AISC 360 §I3.2c. mm.
 */
import {studDetailing,studLayout} from './shearStud.js'
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
/** SDI C-2017 §3.1.B average spacing of the deck attachment; project limit for all fasteners and studs. */
export const ATTACHMENT_SPACING_MAX_MM=400
const item=(id,demand,capacity,extra={})=>({id,demand,capacity,ratio:capacity>0?demand/capacity:99,...extra})
/** S9: topping, cover of the outermost bar and the bars that must fit above the deck. */
export function coverItems({slabDepthMm:H,deckDepthMm:h,topCoverMm,topBarMm=0,tempBarMm=0,tempBarDepthMm=null}){
 const hc=H-h,top=topBarMm||0,temp=tempBarMm||0,own=pos(tempBarDepthMm)
 const covers=[...(top||!own?[topCoverMm]:[]),...(own?[tempBarDepthMm-temp/2]:[])],cover=Math.min(...covers.map(Number))
 const used=own?Math.max(top?Number(topCoverMm)+top:0,tempBarDepthMm+temp/2):Number(topCoverMm)+top+temp
 return [item('TOPPING',50,hc),item('COVER',20,cover),item('BARS_FIT',used,hc)]
}
/** Everything of S9 and the stud items that depend on the slab depth, deck depth, bar diameters or stud height. */
export function detailingWarnings({profile,topCoverMm,topBarMm,tempBarMm,tempBarDepthMm,bars=true}){
 const H=Number(profile?.slabTotalDepthMm),h=Number(profile?.deckDepthMm)
 if(!pos(H)||!pos(h))return []
 const list=coverItems({slabDepthMm:H,deckDepthMm:h,topCoverMm,topBarMm,tempBarMm,tempBarDepthMm}).filter(x=>bars||x.id==='TOPPING')
 const layout=studLayout(profile)
 if(layout){
  for(const x of studDetailing(profile,layout))if(['PROJECTION','COVER'].includes(x.id))list.push(item('STUD_'+x.id,x.required,x.provided))
  list.push(item('STUD_SPACING',layout.spacingMm,ATTACHMENT_SPACING_MAX_MM))
 }
 return list.filter(x=>!(x.ratio<=1+1e-9))
}
