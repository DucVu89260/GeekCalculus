import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calculateIH36010} from '../../../../standards/aisc360-10-verified-hi.mjs'
import {buildAiscReport} from '../../public/hi-aisc-report.mjs'
import {parse,mathml} from '../../public/hi-report-tex.mjs'
import {REASONS_VI} from '../../public/hi-report-reasons.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const factors=JSON.parse(read('../../../../standards/aisc360-10-strength-factors.json')).factors
const lib={availableStrength:(n,m,k)=>m==='LRFD'?n*factors[k].phi:n/factors[k].omega}

// Independent plate formulas for the section, not the production geometry core.
function properties({h_mm:d,bf_mm:b,tf_mm:t,tw_mm:w}){
  const h=d-2*t,A=2*b*t+h*w,Ix=(b*d**3-(b-w)*h**3)/12,Iy=(2*t*b**3+h*w**3)/12,ho=d-t
  return {area_mm2:A,ix_mm4:Ix,iy_mm4:Iy,sx_mm3:2*Ix/d,sy_mm3:2*Iy/b,zx_mm3:b*t*ho+w*h*h/4,zy_mm3:t*b*b/2+h*w*w/4,
    rx_mm:Math.sqrt(Ix/A),ry_mm:Math.sqrt(Iy/A),torsion_constant_j_mm4:(2*b*t**3+ho*w**3)/3,warping_constant_cw_mm6:t*b**3*ho**2/24}
}
function run({dims=[800,250,16,10],lb=6000,l=[6000,6000,6000],n=-300,mx=400,my=10,vx=20,vy=150,method='LRFD',cb,fy=345,stiffeners,more={},torsion=0}={}){
  const [h_mm,bf_mm,tf_mm,tw_mm]=dims
  const section={h_mm,bf_mm,tf_mm,tw_mm,fabrication:'BUILT_UP',web_attachment:'WELDED'}
  const input={method,material:{fy_mpa:fy,fu_mpa:null,e_mpa:200000},section,member:{kx:1,ky:1,kz:1,lx_mm:l[0],ly_mm:l[1],lz_mm:l[2],lb_mm:lb,g_mpa:77200},
    forces:{axial_kN:n,moment_x_kNm:mx,moment_y_kNm:my,shear_x_kN:vx,shear_y_kN:vy,torsion_kNm:torsion},assessment:{scope:'GROSS_MEMBER',force_source:'MANUAL'},analysis:{method:'DIRECT'},moment_diagram:cb??{mode:'CONSERVATIVE'},stiffeners,...more}
  const p=properties(section)
  return {input,section:p,result:calculateIH36010(input,p,lib)}
}
const build=(x,lang='en')=>buildAiscReport({...x,lang})

// Evaluate the printed substitution exactly as a reviewer would.
function evaluate(nodes){
  let i=0
  const scalar=n=>{
    switch(n.t){
      case 'num':return Number(n.v)
      case 'id':if(n.v==='π')return Math.PI;throw Error('Unsubstituted symbol '+n.v)
      case 'frac':return evaluate(n.a)/evaluate(n.b)
      case 'sqrt':return Math.sqrt(evaluate(n.a))
      case 'row':case 'fence':return evaluate(n.a)
      case 'script':return scalar(n.base)**evaluate(n.sup)
    }
    throw Error('Unexpected '+JSON.stringify(n))
  }
  const skip=()=>{while(nodes[i]?.t==='space')i++}
  function factor(){
    skip()
    const n=nodes[i++]
    if(n.t==='op'&&n.v==='−')return -factor()
    if(n.t==='fn'){
      const args=[[]]
      for(const x of nodes[i++].a)x.t==='op'&&x.v===';'?args.push([]):args.at(-1).push(x)
      return Math[n.v](...args.map(evaluate))
    }
    return scalar(n)
  }
  function product(){
    let v=factor()
    for(skip();i<nodes.length&&!(nodes[i].t==='op'&&'+−'.includes(nodes[i].v));skip()){
      if(nodes[i].t==='op'&&nodes[i].v==='×')i++
      v*=factor()
    }
    return v
  }
  let v=product()
  while(i<nodes.length){const op=nodes[i++].v;const x=product();v=op==='+'?v+x:v-x}
  return v
}
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<=1e-9+Math.abs(b)*2e-3,`${label}: ${a} vs ${b}`)

const quarter={mode:'QUARTER_POINTS',ends_braced:true,same_case:true,segment_maximum_confirmed:true,mmax:400,ma:-300,mb:200,mc:100}
const cases={
  'F2 Lb≤Lp':{dims:[600,300,24,14],lb:2500},
  'F2 inelastic, Cb':{dims:[600,300,24,14],lb:6000,cb:quarter},
  'F2 elastic':{dims:[600,200,16,14],lb:14000},
  'F3 noncompact':{dims:[500,300,14,14],lb:4000},
  'F3 slender':{dims:[500,500,9,14],lb:4000,fy:450},
  'F4 Lb≤Lp':{dims:[900,300,20,9],lb:2000},
  'F4 inelastic':{dims:[900,300,20,9],lb:6000},
  'F4 elastic':{dims:[900,300,14,9],lb:16000},
  'F4 slender flange':{dims:[900,500,10,9],lb:5000},
  'F5 inelastic':{dims:[940,250,12,6],lb:5500,l:[12000,12000,12000],n:-138.439},
  'F5 elastic':{dims:[1200,250,14,7],lb:12000},
  'F5 Lb≤Lp, slender flange':{dims:[1200,500,10,7],lb:2000},
  'tension':{n:500},'no axial force':{n:0},'zero flexure and shear':{mx:0,my:0,vx:0,vy:0},
  'stocky compression':{dims:[400,400,30,20],l:[3000,3000,3000],n:-2000},
  'web slender only':{dims:[800,300,24,10],l:[4000,4000,4000]},
  'very slender column':{dims:[800,300,24,10],l:[15000,15000,15000]},
  'inelastic web shear':{dims:[900,300,20,13.5]},
  'very slender minor flange':{dims:[600,700,10,12],fy:450},
  'verified stiffeners':{dims:[1200,300,16,6],vy:300,stiffeners:{spacing_mm:1200,thickness_mm:10,width_mm:100,layout:'PAIRED',orientation:'PERPENDICULAR_RECTANGULAR_PLATE',attachment_details_verified:true}},
}
const clauses=new Set()
for(const [name,options] of Object.entries(cases))for(const method of ['LRFD','ASD'])test(`every substitution reproduces its printed result: ${name}, ${method}`,()=>{
  const x=run({...options,method}),report=build(x)
  let count=0
  for(const section of report.sections)for(const row of section.rows){
    if(row.clause)clauses.add(row.clause)
    if(row.tex)mathml(row.tex)
    if(!row.sub)continue
    near(evaluate(parse(row.sub)),row.value,section.title+' / '+row.name)
    count++
  }
  assert.ok(count>=40,String(count))
  const s=x.result.limit_states,last=key=>report.sections.flatMap(a=>a.rows).find(r=>r.key===key)?.value
  assert.equal(last('Pc'),s.compression.available)
  assert.equal(last('Mcx'),s.major_flexure.available)
  assert.equal(last('Mcy'),s.minor_flexure.available)
  assert.equal(last('Vcy'),s.shear_web.available)
  assert.equal(last('Vcx'),s.shear_flange.available)
  assert.equal(report.summary.at(-1).dc,s.interaction.nominal)
})
test('the cases above print every flexure, compression and shear branch',()=>{
  for(const id of ['E3-2','E3-3','E4-4','E7-2','E7-3','E7-8','E7-9','E7-16','E7-17','F1-1','F2-1','F2-2','F2-3','F2-4','F2-5','F2-6','F2-7','F3-1','F3-2','F4-1','F4-2','F4-3','F4-5','F4-9b','F4-11','F4-13','F4-14','F5-1','F5-2','F5-3','F5-4','F5-5','F5-6','F5-7','F5-8','F5-9','F6-1','F6-2','F6-3','F6-4','G2-1','G2-3','G2-5','G2-6','G2-7','G2-8','F13-3','H1-1a','H1-1b'])
    assert.ok([...clauses].some(c=>c.split(/[^\w-]+/).includes(id)),id)
})

const flatten=r=>[r.title,r.subtitle,r.verdict,...r.basis,...r.inputs.flatMap(x=>[x.title,x.note,...x.cells.map(c=>c[0])]),...r.summary.map(x=>x.name),...r.sections.flatMap(s=>[s.title,...s.rows.flatMap(x=>[x.name,x.text,x.note,x.clause])]),...r.notes,...r.symbols.map(x=>x.meaning)].filter(Boolean)
test('Vietnamese and English reports hold the same numbers and never mix languages',()=>{
  const accents=/[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i
  const english=/\b(the|and|not|is|are|for|with|strength|flange|web|buckling|required|section|limit|stress|yielding|length|ratio|moment|review|verify|case)\b/i
  for(const [name,options] of Object.entries({...cases,torsion:{torsion:5},'missing Cb':{cb:{...quarter,ends_braced:false}},'stiffeners required':{dims:[1600,300,16,6],vy:900}})){
    const x=run(options),en=build(x,'en'),vi=build(x,'vi')
    const numbers=r=>r.sections.flatMap(s=>s.rows.map(row=>[row.kind,row.tex,row.sub,row.value]))
    assert.deepEqual(numbers(vi),numbers(en),name)
    for(const line of flatten(en))assert.doesNotMatch(line,accents,line)
    for(const line of flatten(vi))assert.doesNotMatch(line.replace('Specification for Structural Steel Buildings',''),english,line)
    for(const line of flatten(vi))assert.doesNotMatch(line,/KHÔNG[A-Z_]|_REQUIRED|_FLEXURE/,line)
  }
})
test('every reason the shear, flexure and compliance modules can return has Vietnamese text',()=>{
  const sources=['shear','flexure','compliance'].map(x=>read(`../../../../standards/aisc360-10-ih-${x}.mjs`)).map(x=>x.slice(Math.max(0,x.indexOf('const status =')))).join('\n')
  const start=sources.indexOf('export function reviewIHAnalysis'),end=sources.indexOf('export function assessIHMemberCompliance')
  const scoped=sources.slice(0,start)+sources.slice(end)
  const literals=[...scoped.matchAll(/(?:reason:\s*(?:[^'\n]*\?\?\s*)?|status\([^'\n]*'[^']+',\s*(?:'[A-Z_]+',\s*)?|makeUnavailable\([^\n]*?'(?:INPUT|REVIEW)_REQUIRED',\s*|failed\.push\(|[?:]\s)'([^'\n]{18,})'/g)].map(x=>x[1]).filter(x=>/ /.test(x)&&!/^[A-Z_ ]+$/.test(x))
  assert.ok(literals.length>40,String(literals.length))
  const allowed=/^(Declare |Manual |External |Chapter G I\/H|Gross|AISC 360-10 supported|Numerical|All §G3|Both bounding|The qualified|Verified intermediate|Input and canonical|Required F4|Cb is invalid|J is invalid|F4 input|This F4 branch|Required analysis|Sxt equals|These checks cover|Shear forces and adjacent|Tension field action is disabled|AISC h=hc)/
  const missing=literals.filter(x=>!REASONS_VI[x]&&!allowed.test(x))
  assert.deepEqual(missing,[])
})
test('unsatisfied and unverified members keep their status',()=>{
  const failed=build(run({mx:5000}),'vi')
  assert.equal(failed.verdict,'KHÔNG ĐẠT');assert.equal(failed.summary.at(-1).ok,false)
  const review=build(run({torsion:5}),'vi')
  assert.equal(review.verdict,'CẦN RÀ SOÁT');assert.ok(review.notes.some(x=>/H3/.test(x)))
})
