// Typeset the engine's display strings only. Unknown notation stays verbatim.
const ns = 'http://www.w3.org/1998/Math/MathML'
function node(tag, ...children) {
  const el = document.createElementNS(ns, tag)
  el.append(...children)
  return el
}
const greek = {beta:'β',theta:'θ',omega:'ω',tau:'τ',psi:'ψ',phi:'φ',xbar:'x̄',ybar:'ȳ'}
const functions = ['max','min','abs','sin','cos','atan2','clip','ROUND','extreme','grad']
function symbol(token) {
  const [name,...suffix] = token.split('_')
  if(['xbar','ybar','x̄','ȳ'].includes(name))return node('mover',node('mi',name[0]==='x'?'x':'y'),node('mo','¯'))
  if(name==='∫')return node('msub',node('mo','∫'),node('mi',suffix.join(',')==='domain'?'Ω':suffix.join(',')))
  if(name==='Womega')return node('msub',node('mi','W'),node('mi',['ω',...suffix].join(',')))
  const base = greek[name] || name
  const plain = functions.includes(name) || name==='dA' || name==='ds'
  const split = !plain && !greek[name] && name.length>1 && !['SC','PNA','MPa','D/C'].includes(name)
  const sub = [split?name.slice(1):'',...suffix].filter(Boolean).join(',')
  const id = node('mi',split?name[0]:base)
  return sub ? node('msub',id,node('mi',sub)) : id
}

function expression(raw) {
  const domain=raw.match(/^∫_\{(.+?)\} (.*)$/)
  if(domain){
    const result=expression(domain[2])
    result.firstChild.prepend(node('msub',node('mo','∫'),expression(domain[1]).firstChild))
    return result
  }
  const source = raw.replaceAll('∫_Ω','∫_domain').replace(/∫(q[xy])²\/t ds/g,'∫($1²/t) ds').replaceAll('sqrt','√').replaceAll('integral','∫').replaceAll('<=','≤')
    .replaceAll('−','-').replaceAll('Mₙ,LTB','M_n,LTB').replaceAll('Fₙ','F_n')
    .replace(/([Sc](?:major|minor|[xy]))([+-])(?=\s*=|$)/g,'$1_$2')
    .replace(/(omega)([+-])$/,'$1_$2').replace(/PNA([xy])/g,'PNA_$1')
    .replaceAll('QF_y','Q F_y').replace(/Fe,([xy])/g,'F_e,$1')
    .replace(/([A-Za-zλ])_\{([^}]+)\}/g,'$1_$2 ')
  const tokens = source.match(/D\/C(?:_\w+)?|(?:[a-zA-ZθλφπηωτβΔȳψ]+[̄]?\d*|∫|Σ)(?:_(?:[+-]|\w+(?:,\w+)?))?|\d+(?:[.,]\d+)?|\S/gu)
  if (!tokens) throw Error()
  let i=0
  function atom() {
    const s=tokens[i++]
    if(!s) throw Error()
    if(s==='(' || s==='['){
      const end=s==='('?')':']'
      const inner=group(end)
      return node('mrow',node('mo',s),inner,node('mo',end))
    }
    if(s==='√'){
      const inner=atom()
      return node('msqrt',inner.firstChild?.textContent==='(' || inner.firstChild?.textContent==='[' ? inner.children[1] : inner)
    }
    if(/^\d/.test(s))return node('mn',s)
    if(/^[a-zA-ZθλφπηωτβΔȳψΣ∫]/u.test(s)){
      if(s.length>6 && !s.includes('_') && !functions.includes(s))throw Error()
      if(s==='Σ'||s==='∫')return node('mo',s)
      return symbol(s)
    }
    if('π×*·|½°'.includes(s))return node('mo',s==='*'?'·':s)
    throw Error()
  }
  function group(end) {
    const out=node('mrow')
    let top=[], bottom=null
    function flush(){
      if(bottom && (!top.length || !bottom.length))throw Error()
      if(bottom)out.append(node('mfrac',node('mrow',...top),node('mrow',...bottom)))
      else out.append(...top)
      top=[]; bottom=null
    }
    while(i<tokens.length && tokens[i]!==end){
      const s=tokens[i]
      if('=+-≤≥,;'.includes(s)){
        flush(); i++; out.append(node('mo',s==='-'?'−':s))
      }else if(s==='/'){
        if(bottom)throw Error()
        i++; bottom=[]
      }else{
        let item=atom()
        if(['²','³','^'].includes(tokens[i])){
          const power=tokens[i++]
          item=node('msup',item,power==='^'?atom():node('mn',power==='²'?'2':'3'))
        }
        ;(bottom || top).push(item)
      }
    }
    if(end && tokens[i++]!==end)throw Error()
    flush()
    return out
  }
  const math=node('math',group())
  math.setAttribute('display','block')
  math.setAttribute('aria-label',raw)
  return math
}

export function typeset(row) {
  const line=row.querySelector('.shared-formula,.math-line')
  if(!line)return
  const copy=line.cloneNode(true)
  copy.querySelectorAll('sub').forEach(s=>s.replaceWith('_{'+s.textContent+'}'))
  const prefix=copy.textContent.match(/^H1-1[ab]: /)?.[0] || ''
  const text=copy.textContent.slice(prefix.length)
  // Split only between complete equations, never inside a function argument.
  const parts=text.split(/;\s+(?=[A-Za-zΔ][\wΔ]*\s*=|φ\s*=|use |local |unit-force |zero |normalized |q=|circle)/)
  const formatted=parts.map(part=>{
    const note=part.match(/ (?:\((?:median-wall|Vlasov|signed coordinate|preserves).*|for unit .*|modulo .*)$/)?.[0] || ''
    const body=part.slice(0,part.length-note.length)
    if(/\b(?:use|for|local|unit|zero|normalized|circle|Based|Indeterminate|Overall|Web|using|otherwise|Compact)\b|F2 \/|H1-/.test(body))return part
    try {
      const math=expression(body)
      return note?[math,note]:math
    } catch { return part }
  })
  if(formatted.some(x=>typeof x!=='string'))line.replaceChildren(prefix,...formatted.flat())
  const label=row.querySelector('.shared-formula') && row.cells[0].querySelector('strong')
  if(label && label.textContent!=='Orientation'){
    try {label.replaceChildren(expression(label.textContent))} catch { /* keep source label */ }
  }
  const substitution=row.querySelector('.shared-substitution,.sub-line')
  if(substitution)substitution.textContent=substitution.textContent.replace(/^↳\s*/,'')
  const unit=row.querySelector('.shared-result small')
  if(unit)unit.textContent=prettyUnit(unit.textContent)
}

export function prettyUnit(unit) {
  return unit.replace(/mm(-?)([23456])/g,(_,sign,n)=>'mm'+(sign?'⁻':'')+'⁰¹²³⁴⁵⁶'[n])
}

const common = [
 ['h','mm','Overall depth','Chiều cao toàn tiết diện'],
 ['bf','mm','Flange width','Bề rộng cánh'],
 ['tf','mm','Flange thickness','Chiều dày cánh'],
 ['tw','mm','Web thickness','Chiều dày bụng'],
 ['hw','mm','Clear web depth','Chiều cao thông thủy của bụng'],
 ['Fy','MPa','Yield strength','Giới hạn chảy'],
 ['Fu','MPa','Tensile strength','Giới hạn bền kéo'],
 ['E, G','MPa','Young’s modulus, shear modulus','Mô đun đàn hồi, mô đun trượt'],
 ['Lx, Ly, Lz','mm','Member lengths for buckling checks','Chiều dài cấu kiện dùng để kiểm tra ổn định'],
 ['Lb','mm','Laterally unbraced length','Chiều dài không giằng bên'],
 ['N','kN','Axial force','Lực dọc'],
 ['Mx, My','kN·m','Bending moments about x and y','Mô men uốn quanh trục x và y'],
 ['Vx, Vy','kN','Shear forces along x and y','Lực cắt theo phương x và y'],
 ['D/C','—','Demand / available strength','Tỷ số nội lực yêu cầu trên sức kháng khả dụng'],
 ['A','mm²','Cross-sectional area','Diện tích tiết diện'],
 ['Ix, Iy','mm⁴','Second moments of area','Mô men quán tính diện tích'],
 ['Sx, Sy','mm³','Elastic section moduli','Mô men kháng uốn đàn hồi'],
 ['Zx, Zy','mm³','Plastic section moduli','Mô men kháng uốn dẻo'],
 ['rx, ry','mm','Radii of gyration','Bán kính quán tính'],
 ['J','mm⁴','Saint-Venant torsion constant','Hằng số xoắn Saint-Venant'],
 ['Cw','mm⁶','Warping constant','Hằng số vênh'],
 ['xSC, ySC','mm','Shear center coordinates','Tọa độ tâm cắt'],
 ['Asx, Asy','mm²','Effective shear areas','Diện tích chịu cắt hữu hiệu']
]
const geometry = [
 ['bt, bb','mm','Top and bottom flange widths','Bề rộng cánh trên và cánh dưới'],
 ['tt, tb','mm','Top and bottom flange thicknesses','Chiều dày cánh trên và cánh dưới'],
 ['h0','mm','Distance between flange centroids','Khoảng cách giữa trọng tâm hai cánh'],
 ['It, Ib','mm⁴','Top and bottom flange inertia about y','Mô men quán tính cánh trên và dưới quanh y'],
 ['P','mm','Perimeter','Chu vi tiết diện'],
 ['x̄, ȳ','mm','Centroid coordinates','Tọa độ trọng tâm'],
 ['Ixy','mm⁴','Product of inertia','Mô men quán tính ly tâm'],
 ['Imax, Imin','mm⁴','Principal moments of inertia','Mô men quán tính chính'],
 ['θ','°','Principal axis angle','Góc xoay trục chính'],
 ['PNA_x, PNA_y','mm','Plastic neutral axis coordinates','Tọa độ trục trung hòa dẻo'],
 ['Ip, IpSC','mm⁴','Polar inertia at centroid and shear center','Mô men quán tính cực tại trọng tâm và tâm cắt'],
 ['rp, r0','mm','Polar radii at centroid and shear center','Bán kính quán tính cực tại trọng tâm và tâm cắt'],
 ['ex, ey','mm','Shear center offsets from centroid','Độ lệch tâm cắt so với trọng tâm'],
 ['H, B','mm','Overall depth and width in elastic section moduli','Chiều cao và bề rộng trong công thức mô men kháng uốn đàn hồi'],
 ['H','—','Flexural constant (stability)','Hằng số uốn trong kiểm tra ổn định'],
 ['u, v','mm','Principal coordinates','Tọa độ theo trục chính'],
 ['cmajor, cminor','mm','Extreme fiber coordinates','Tọa độ thớ biên theo trục chính'],
 ['Smajor, Sminor','mm³','Principal elastic section moduli','Mô men kháng uốn đàn hồi theo trục chính'],
 ['Zmajor, Zminor','mm³','Principal plastic section moduli','Mô men kháng uốn dẻo theo trục chính'],
 ['rmajor, rminor','mm','Principal radii of gyration','Bán kính quán tính theo trục chính'],
 ['pmajor, pminor','mm','Local plastic neutral axis positions','Vị trí trục trung hòa dẻo trong hệ trục chính'],
 ['M30, M21, M12, M03','mm⁵','Third moments of area','Mô men diện tích bậc ba'],
 ['beta_x, beta_y','mm','Monosymmetry coefficients','Hệ số đơn đối xứng'],
 ['Ax, Ay','mm²','Shear areas from unit shear flow','Diện tích chịu cắt từ dòng cắt đơn vị'],
 ['S_mx, S_my','mm³','Section moduli for applied bending moments','Mô men kháng uốn theo mô men tác dụng'],
 ['tau, T','MPa, N·mm','Shear stress and torque','Ứng suất tiếp và mô men xoắn'],
 ['Wt','mm³','Torsional section modulus','Mô men kháng xoắn'],
 ['Wvx, Wvy','mm²','Shear section moduli','Đặc trưng chịu cắt của tiết diện'],
 ['Cxx, Cxy, Cyy','mm⁻²','Shear energy coefficients','Hệ số năng lượng biến dạng cắt'],
 ['omega','mm²','Normalized sectorial coordinate','Tọa độ quạt chuẩn hóa'],
 ['Womega','mm⁴','Warping section modulus','Mô men kháng quạt (vênh)']
]
const legacy = [
 ['Mmax','kN·m','Maximum absolute moment over Lb','Mô men lớn nhất theo trị tuyệt đối trên Lb'],
 ['MA, MB, MC','kN·m','Moments at quarter points of Lb','Mô men tại ¼, ½ và ¾ đoạn Lb'],
 ['Mcr','kN·m','Elastic critical moment','Mô men tới hạn đàn hồi'],
 ['Pn, Vn','kN','Nominal axial and shear strengths','Sức kháng dọc trục và cắt danh nghĩa'],
 ['Ω','—','Safety factor (ASD)','Hệ số an toàn (ASD)'],
 ['CFY, FLB','—','Compression flange yielding and flange local buckling','Chảy dẻo cánh nén và mất ổn định cục bộ cánh'],
 ['LTB','—','Lateral-torsional buckling','Mất ổn định uốn xoắn'],

 ['λf, λw','—','Flange and web width-to-thickness ratios','Độ mảnh cánh và bụng'],
 ['λp, λr','—','Compact and noncompact limits','Giới hạn độ mảnh của bản đặc chắc và không đặc chắc'],
 ['Cb','—','Lateral-torsional buckling modification factor','Hệ số điều chỉnh ổn định uốn xoắn'],
 ['Lp, Lr','mm','Limiting unbraced lengths','Chiều dài không giằng giới hạn'],
 ['Fe, Fcr','MPa','Elastic buckling stress, critical stress','Ứng suất mất ổn định đàn hồi, ứng suất tới hạn'],
 ['Q, Qs, Qa','—','Slender element reduction factors','Hệ số giảm do bản mảnh'],
 ['Pr, Pc','kN','Required and available axial strengths','Lực dọc yêu cầu và sức kháng dọc trục khả dụng'],
 ['Mp, Mn','kN·m','Plastic and nominal moments','Mô men dẻo và mô men danh nghĩa'],
 ['φ','—','Resistance factor','Hệ số sức kháng'],
 ['η','—','Axial and bending interaction ratio','Tỷ số tương tác lực dọc và mô men'],
 ['kv, Cv','—','Shear buckling and shear strength coefficients','Hệ số ổn định cắt và sức kháng cắt']
]

export function glossary(doc,aisc,t) {
  const table=doc.createElement('table')
  const head=table.createTHead().insertRow()
  for(const label of [t('Symbol','Ký hiệu'),t('Definition','Ý nghĩa'),t('Unit','Đơn vị')]){
    const th=doc.createElement('th')
    th.textContent=label
    head.append(th)
  }
  const body=table.createTBody()
  for(const [key,unit,en,vi] of [...common,...legacy,...(aisc?geometry:[])]){
    const row=body.insertRow()
    const symbolCell=row.insertCell()
    if(['Ω','LTB','CFY, FLB'].includes(key))symbolCell.textContent=key
    else symbolCell.append(expression(key))
    row.insertCell().textContent=t(en,vi)
    row.insertCell().textContent=unit
  }
  return table
}

