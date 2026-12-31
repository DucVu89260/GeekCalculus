<script setup>
import {computed,ref,onMounted,onBeforeUnmount,useId,watch} from 'vue'

// Coordinates in m, ordinates in kN·m and kN (per metre for deck strips).
// Each trace contains ordered stations. Repeated x values preserve vertical jumps.
const props=defineProps({
  traces:{type:Array,required:true}, supports:{type:Array,required:true},
  length:{type:Number,required:true}, locale:{type:String,required:true},
  loads:{type:Array,default:()=>[]}, laps:{type:Array,default:()=>[]},
  strip:Boolean, lookup:{type:Function,default:null}, supportNames:{type:Array,default:null},
  // Shown positions are x − origin. critical: {x, label} marks one place. inspect: right click or Enter emits the position.
  origin:{type:Number,default:0}, critical:{type:Object,default:null}, pinned:{type:Number,default:null}, inspect:Boolean
})
const emit=defineEmits(['inspect'])
const uid=useId(),canvas=ref(null),width=ref(800),station=ref(null),extremes=ref(true)
const vi=computed(()=>props.locale==='vi')
const L=(a,b)=>vi.value?a:b
const fmt=n=>Math.abs(n)<.0005?'0.000':n.toFixed(3)
const signed=n=>(n>=.0005?'+':'')+fmt(n)
const color=n=>n<0?'#bd4824':'#076f9d'
const pad=34
const X=x=>pad+x/props.length*(width.value-2*pad)
const supportName=i=>props.supportNames?.[i]??(i<26?String.fromCharCode(65+i):'S'+(i+1))
const close=(a,b)=>Math.abs(a-b)<1e-9
let observer
onMounted(()=>{
  observer=new ResizeObserver(([box])=>{if(box.contentRect.width)width.value=Math.max(300,box.contentRect.width)})
  observer.observe(canvas.value)
})
onBeforeUnmount(()=>observer?.disconnect())
watch(()=>props.traces,()=>{station.value=null})
const axes=computed(()=>['M','V'].map((key,index)=>{
  const base=index?365:166
  let high=-Infinity,low=Infinity
  for(const points of props.traces)for(const p of points){
    high=Math.max(high,p[key]);low=Math.min(low,p[key])
  }
  const scale=(index?-1:1)*58/Math.max(1e-9,Math.abs(high),Math.abs(low))
  const Y=v=>base+v*scale
  const candidates=[],jumps=[]
  const curves=props.traces.map(points=>{
    let path=''
    points.forEach((p,i)=>{
      const a=points[i-1],b=points[i+1],v=p[key]
      const x=X(p.x),y=Y(v)
      path+=(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)
      if(a&&close(a.x,p.x)&&!close(a[key],v))jumps.push({x,y,other:Y(a[key])})
      const peak=v>0?(!a||v>=a[key])&&(!b||v>=b[key]):(!a||v<=a[key])&&(!b||v<=b[key])
      if(peak&&Math.abs(v)>=.0005&&(!a||v!==a[key]||!b)){
        candidates.push({x,y,v,tx:Math.min(width.value-38,Math.max(38,x)),ty:y+(y<base?-10:19)})
      }
    })
    return {path,area:path+' V'+base+' H'+X(points[0].x)+' Z'}
  })
  const labels=[]
  for(const p of candidates.sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))){
    if(!labels.some(q=>Math.abs(q.tx-p.tx)<Math.max(68,9*signed(p.v).length)&&Math.abs(q.ty-p.ty)<24))labels.push(p)
  }
  return {key,base,Y,curves,jumps,labels,high,low,unit:(index?'kN':'kN·m')+(props.strip?'/m':'')}
}))
const stops=computed(()=>[...new Set([0,...props.supports,...props.loads.map(p=>p.x),...props.traces[0].filter((p,i,a)=>i&&p.x===a[i-1].x&&!close(p.V,a[i-1].V)).map(p=>p.x),props.length])].sort((a,b)=>a-b))
function move(e){
  const rect=canvas.value.getBoundingClientRect()
  const px=(e.clientX-rect.left)*width.value/rect.width
  const nearest=stops.value.reduce((a,b)=>Math.abs(X(a)-px)<Math.abs(X(b)-px)?a:b)
  station.value=Math.abs(X(nearest)-px)<6?nearest:Math.max(0,Math.min(props.length,(px-pad)*props.length/(width.value-2*pad)))
}
function ask(e){
  if(!props.inspect)return
  e.preventDefault();move(e);emit('inspect',station.value)
}
function keyboard(e){
  if(props.inspect&&e.key==='Enter'&&station.value!==null){e.preventDefault();emit('inspect',station.value);return}
  const x=station.value??0
  const next={Home:0,End:props.length,ArrowLeft:x-props.length/200,ArrowRight:x+props.length/200,
    PageUp:stops.value.filter(a=>a<x).at(-1)??0,PageDown:stops.value.find(a=>a>x)??props.length}
  if(Object.hasOwn(next,e.key)){e.preventDefault();station.value=Math.max(0,Math.min(props.length,next[e.key]))}
}
// CFS uses linear interpolation only between adjacent solver stations.
function interpolate(points,x){
  const i=points.findIndex(p=>p.x>=x)
  if(i<0)return [points.at(-1)]
  const b=points[i],a=points[i-1]
  if(!a||close(b.x,x)){
    const exact=points.filter(p=>close(p.x,b.x)),last=exact.at(-1)
    return close(b.V,last.V)&&close(b.M,last.M)?[b]:[b,last]
  }
  const t=(x-a.x)/(b.x-a.x)
  return [{M:a.M+(b.M-a.M)*t,V:a.V+(b.V-a.V)*t}]
}
const active=computed(()=>{
  if(station.value===null)return []
  return props.lookup?props.lookup(station.value):interpolate(props.traces[0],station.value)
})
const supportIndex=computed(()=>props.supports.findIndex(x=>close(x,station.value)))
const visibleTicks=computed(()=>{
  const ticks=[0,props.length]
  for(const x of props.supports)if(ticks.every(t=>Math.abs(X(t)-X(x))>66))ticks.push(x)
  return ticks
})
</script>
<template>
  <div class="force-plot">
    <div class="plot-tools">
      <span class="pos">● {{L('Dương','Positive')}} (+)</span>
      <span class="neg">● {{L('Âm','Negative')}} (−)</span>
      <span v-if="traces.length>1">━━ Max　┄┄ Min</span>
      <span v-if="laps.length">▧ {{L('Nối chồng','Lap')}}</span>
      <label><input v-model="extremes" type="checkbox">{{L('Cực trị','Extremes')}}</label>
    </div>
    <svg ref="canvas" :viewBox="'0 0 '+width+' 495'" role="img" tabindex="0"
      :aria-label="L('Biểu đồ M và V. Phím Page Up và Page Down chuyển gối hoặc điểm tải','Moment and shear. Page Up and Page Down move between supports or load stations')"
      @pointermove="move" @pointerdown="move" @contextmenu="ask" @keydown="keyboard">
      <defs>
        <linearGradient v-for="a in axes" :id="uid+a.key" :key="a.key" gradientUnits="userSpaceOnUse"
          x1="0" x2="0" :y1="a.base-1" :y2="a.base+1">
          <stop offset=".5" :stop-color="color(a.key==='M'?-1:1)"/>
          <stop offset=".5" :stop-color="color(a.key==='M'?1:-1)"/>
        </linearGradient>
      </defs>
      <rect v-for="(l,i) in laps" :key="i" :x="X(l[0])" :width="X(l[1])-X(l[0])" y="32" height="414" fill="#778aa4" opacity=".13"/>
      <path :d="'M'+pad+' 32H'+(width-pad)" stroke="#294963" stroke-width="3"/>
      <g v-for="(s,i) in supports" :key="'s'+i">
        <path :d="'M'+X(s)+' 34l-7 11h14Z'" fill="#446782"/>
        <path :d="'M'+X(s)+' 47V446'" stroke="#c0cfdb" stroke-dasharray="3 5"/>
        <text v-if="!i||X(s)-X(supports[i-1])>24" :x="X(s)" y="21" text-anchor="middle">{{supportName(i)}}</text>
        <text v-if="i && X(s)-X(supports[i-1])>86" :x="X((s+supports[i-1])/2)" y="47" text-anchor="middle">{{fmt(s-supports[i-1])}} m</text>
      </g>
      <g v-for="p in loads" :key="p.x">
        <path :d="'M'+X(p.x)+' 8v21m-5-8 5 8 5-8'" fill="none" stroke="#ad3622" stroke-width="2"/>
        <text :x="Math.max(62,Math.min(width-62,X(p.x)))" y="64" text-anchor="middle">P = {{fmt(p.P)}} kN</text>
      </g>
      <g v-for="a in axes" :key="a.key">
        <text :x="pad" :y="a.base-84" font-weight="700">{{a.key}} ({{a.unit}})</text>
        <text v-if="width>420" :x="width-pad" :y="a.base-84" text-anchor="end">Min {{fmt(a.low)}}　 Max {{fmt(a.high)}}</text>
        <path :d="'M'+pad+' '+a.base+'H'+(width-pad)" stroke="#879daf"/>
        <text x="15" :y="a.base+4">0</text>
        <g v-for="(c,i) in a.curves" :key="i">
          <path :d="c.area" :fill="'url(#'+uid+a.key+')'" :opacity="traces.length > 1 ? 0.09 : 0.15"/>
          <path :d="c.path" :stroke="'url(#'+uid+a.key+')'" :stroke-dasharray="i?'6 4':undefined" stroke-width="2.4" stroke-linejoin="round" fill="none"/>
        </g>
        <line v-for="(j,i) in a.jumps" :key="'j'+i" :x1="j.x" :x2="j.x" :y1="j.y" :y2="j.other" stroke="white" stroke-width="3" stroke-dasharray="3 3"/>
        <g v-for="(p,i) in extremes?a.labels:[]" :key="'p'+i">
          <circle :cx="p.x" :cy="p.y" r="3.8" :fill="color(p.v)" stroke="white"/>
          <text :x="p.tx" :y="p.ty" text-anchor="middle" class="peak">{{signed(p.v)}}</text>
        </g>
      </g>
      <text v-for="s in visibleTicks" :key="'x'+s" :x="X(s)" y="464" text-anchor="middle">{{fmt(s-origin)}}</text>
      <text :x="width/2" y="488" text-anchor="middle">x (m)</text>
      <g v-if="critical">
        <path :d="'M'+X(critical.x)+' 68V446'" stroke="#b3261e" stroke-width="1.8" stroke-dasharray="7 4"/>
        <text :x="X(critical.x)+(X(critical.x)>width/2?-6:6)" y="64" :text-anchor="X(critical.x)>width/2?'end':'start'" class="critical">{{critical.label}}</text>
      </g>
      <path v-if="pinned!==null" :d="'M'+X(pinned)+' 30V446'" stroke="#14816f" stroke-width="1.8"/>
      <g v-if="station!==null">
        <path :d="'M'+X(station)+' 30V446'" stroke="#203858" stroke-width="1.4" stroke-dasharray="5 4"/>
        <g v-for="(p,i) in active" :key="i">
          <circle v-for="a in axes" :key="a.key" :cx="X(station)" :cy="a.Y(p[a.key])" r="5" fill="white" :stroke="color(p[a.key])" stroke-width="2.5"/>
        </g>
      </g>
    </svg>
    <div class="values" aria-live="polite">
      <template v-if="station!==null">
        <b>{{supportIndex>=0?L('Gối ','Support ')+supportName(supportIndex)+' · ':''}}X = {{fmt(station-origin)}} m</b>
        <span v-for="(p,i) in active" :key="i">
          <b>{{p.name || (active.length>1?(i?L('Phải','Right'):L('Trái','Left')):'')}}</b>
          M {{signed(p.M)}} {{axes[0].unit}} · V {{signed(p.V)}} {{axes[1].unit}}
        </span>
        <slot :x="station" :values="active"/>
      </template>
      <span v-else>{{L('Rê chuột, chạm hoặc dùng ← → để đọc M, V. PgUp/PgDn chuyển gối hoặc điểm tải.','Hover, tap or use ← → to read M, V. PgUp/PgDn step through supports or loads.')}}</span>
    </div>
    <input class="station" type="range" min="0" :max="length" step="any" :value="station??0" :aria-label="L('Vị trí mặt cắt','Section position')" @input="station=Number($event.target.value)"/>
  </div>
</template>
<style scoped>
.force-plot{min-width:0;width:100%;font:14px 'Segoe UI',sans-serif;color:#183751;font-variant-numeric:tabular-nums;background:white}
.plot-tools,.values{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;padding:9px 10px}
.plot-tools{border-bottom:1px solid #dde7ef;font-weight:600}
.plot-tools label{display:flex;align-items:center;gap:6px;margin-left:auto;cursor:pointer}
.plot-tools input{width:16px;height:16px;margin:0}
.pos{color:#076f9d}.neg{color:#bd4824}
svg{width:100%;display:block;touch-action:pan-y;cursor:crosshair}
text{fill:#294762;font-size:13px;paint-order:stroke;stroke:white;stroke-width:3px;stroke-linejoin:round}
.peak{font-weight:600}.critical{font-weight:700;fill:#b3261e}
.values{background:#eef5fa;border-radius:8px;overflow-wrap:anywhere}
.force-plot input.station{width:100%;height:20px;padding:0;margin:8px 0 0;accent-color:#076f9d;cursor:pointer}
@media print{.station,.plot-tools label{display:none}.force-plot{break-inside:avoid}}
</style>
