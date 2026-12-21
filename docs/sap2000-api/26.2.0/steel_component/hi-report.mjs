import {typeset, glossary} from './hi-report-math.mjs'
const metadata = {}

export function showReport(aisc, method, changes = []) {
  const vi = document.documentElement.lang === 'vi'
  const t = (en, vn) => vi ? vn : en
  const dialog = document.createElement('dialog')
  dialog.style.cssText = 'width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:0;margin:0'
  const frame = document.createElement('iframe')
  frame.title = t('Calculation report','Báo cáo tính toán')
  frame.style.cssText = 'width:100%;height:100%;border:none;display:block'
  dialog.append(frame)
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  dialog.showModal()
  const doc = frame.contentDocument
  doc.documentElement.lang = document.documentElement.lang
  doc.title = 'GeekCalculus - I-H - ' + method
  doc.head.innerHTML = `<style>
    *{box-sizing:border-box}
    body{margin:0;color:#141921;background:#e1e6ed;font:15px "Times New Roman",serif}
    nav{position:sticky;top:0;z-index:1;background:#f8fafc;border-bottom:1px solid #a9b5c5;display:flex;align-items:center;gap:5px;padding:7px;flex-wrap:wrap;font:13px Arial}
    button,select,input{font:inherit;color:inherit;border:1px solid #adbacb;border-radius:3px;background:white;padding:6px}
    button,select{cursor:pointer}button:hover{background:#edf4ff}button:disabled{opacity:.45}
    nav input{width:54px}#close{margin-left:auto}
    main{width:max-content;margin:auto;padding:14px 0}
    article{width:210mm;min-height:296mm;padding:10mm;background:white;box-shadow:0 2px 12px #25334e30}
    section{border:1px solid #a5bad7;min-height:275mm;padding:0 12mm 8mm}
    header{display:grid;grid-template-columns:25% 26% 24% 25%;border:2px solid #2454b5;margin:-1px -12mm 20px;font:13px Arial}
    header label,header span{border:1px solid #89a6da;padding:6px;display:flex;align-items:center;gap:4px}
    header input{min-width:0;width:100%;border:none;padding:3px 0;font-weight:bold}
    header b{grid-row:span 3;display:grid;place-content:center;text-align:center;color:#10498a;border-right:2px solid #2454b5;font-size:20px}
    header small{margin-top:8px;font: bold 11px Arial;letter-spacing:1px}
    h1{text-align:center;font-size:23px;margin:22px 0}h2{font-size:16px;text-decoration:underline;margin:17px 0 4px}
    table{width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:8px}
    td,th{border:1px dotted #85919f;text-align:left;padding:5px;overflow-wrap:anywhere}
    th{font-style:italic;font-weight:normal;background:#fafbfd}
    td,strong{color:#a72926}td{font:12px/1.35 Arial}
    .detail td{color:#202a38}.detail:not(.geometry) td:nth-last-child(2),.geometry td:last-child{color:#a72926}
    .detail.geometry th:nth-child(2){width:60%!important}
    .detail.geometry th:nth-child(3){width:23%!important}
    .detail small,.detail a{display:block;color:#455567}
    .detail:not(.formula) th:last-child{width:21%}
    .formula th{width:auto!important;font-size:13px}
    .formula th:nth-child(2){width:46%!important}
    .formula th:nth-child(3){width:22%!important}
    .formula td:nth-child(3){font-variant-numeric:tabular-nums;font-size:11px}
    .formula td{padding:8px 5px}
    math{font:17px "Cambria Math","Latin Modern Math",math; margin:5px 0;color:#132f52}
    .shared-substitution,.sub-line{display:block;border-top:1px solid #dee5ee;margin-top:7px;padding-top:5px;color:#47596e;font:12px/1.45 Arial}
    .glossary th:nth-child(2){width:55%}
    .glossary th:first-child{width:29%}
    .glossary td:nth-child(2){color:#182a42}
    .glossary td:last-child{text-align:center}
    .glossary math{margin:0;font-size:16px}
    .formula th,.glossary th{background:#e9eff7;color:#17375c;font:bold 12px Arial}
    .formula tr:nth-child(even),.glossary tr:nth-child(even){background:#f8fafc}
    svg{width:208px;display:block;margin:auto}
    p{line-height:1.4;overflow-wrap:anywhere}
    @page{size:A4;margin:0}
    @media print{
      nav{display:none}body{background:white}main{padding:0;zoom:1!important}
      article[hidden]{display:block!important}article{box-shadow:none;break-after:page}
      article:last-child{break-after:auto}
    }
  </style>`
  doc.body.innerHTML = `<nav>
    <select aria-label="Zoom"><option value="fit">${t('Fit width','Vừa chiều rộng')}</option>
    ${[50,75,100,125,150,200].map(n=>`<option value="${n}">${n}%</option>`).join('')}</select>
    <button id="prev">${t('Back','Trước')}</button><input type="number" min="1" aria-label="Page"> / <output></output>
    <button id="next">${t('Next','Sau')}</button><button id="load">${t('Design Load','Tải trọng')}</button>
    <button id="symbols">${t('Symbols','Ký hiệu')}</button>
    <button id="pdf">${t('Save To PDF','Lưu PDF')}</button><button id="print">${t('Print','In')}</button>
    <button id="close">${t('Close','Đóng')} ×</button>
  </nav><main></main>`
  const get = selector => doc.querySelector(selector)
  const main = get('main')
  const pages = []
  const mode = aisc ? 'AISC 360-10' : t('Legacy Excel 360-05 · comparison only','Excel 360-05 · chỉ đối chiếu')
  const status = document.querySelector('#status').textContent
  const fields = ['Project','No.','Subject','Ref.','Company','Designer','Date']
  const labels = vi ? ['Dự án','Số','Hạng mục','Tham chiếu','Công ty','Thiết kế','Ngày'] : fields
  const field = i => `<label style="grid-column:span ${i===0?2:1}">${labels[i]}<input data-field="${i}"></label>`
  let sheet
  function page() {
    const article = doc.createElement('article')
    article.innerHTML = `<section><header><b>GeekCalculus<small>STEEL DESIGN · I/H</small></b>
      ${field(0)}${field(1)}${field(2)}${field(3)}<span></span>${field(4)}${field(5)}${field(6)}</header></section>`
    main.append(article)
    pages.push(article)
    sheet = article.firstChild
    sheet.querySelectorAll('input').forEach(input=>{
      const key = input.dataset.field
      input.value = metadata[key] ?? (key==='6'?new Date().toLocaleDateString(vi?'vi-VN':'en-GB'):'')
      input.oninput = ()=>{
        metadata[key] = input.value
        doc.querySelectorAll(`[data-field="${key}"]`).forEach(other=>other.value=input.value)
      }
    })
    add('strong',[mode,method,status].filter(Boolean).join(' · '))
  }
  function add(tag,text,parent=sheet) {
    const node = doc.createElement(tag)
    node.textContent = text
    parent.append(node)
    return node
  }
  function grid(title, entries, columns=5) {
    add('h2',title)
    for(let i=0;i<entries.length;i+=columns){
      const table = add('table','')
      const head = table.insertRow(), values = table.insertRow()
      for(const [label,value] of entries.slice(i,i+columns)){
        const heading = add('th',label,head)
        if (String(value).length > 16) heading.style.width = '29%'
        add('td',value || '—',values)
      }
    }
  }
  function inputs(title,keys) {
    grid(title,keys.map(pair=>{
      const [key,label] = pair
      const change=aisc && changes.find(a=>a.key===key)
      if(change)return [label,change.design.toFixed(3)]
      return [label,document.querySelector(`[data-key="${key}"]`).value]
    }))
  }
  page()
  add('h1',t('Symmetric I/H Section Design','Thiết kế tiết diện I/H đối xứng'))
  inputs(t('01 · Material properties','01 · Thông số đầu vào · Vật liệu'),[['fy_mpa','Fy (MPa)'],['fu_mpa','Fu (MPa)'],['e_mpa','E (MPa)'],['g_mpa','G (MPa)']])
  inputs(t('Section dimensions','Kích thước tiết diện'),[['h_mm','h (mm)'],['bf_mm','bf (mm)'],['tw_mm','tw (mm)'],['tf_mm','tf (mm)']])
  sheet.append(document.querySelector('.diagram svg').cloneNode(true))
  inputs(t('Design loads','Tải trọng thiết kế'),[['axial_kN','N (kN)'],['moment_x_kNm','Mx (kN·m)'],['moment_y_kNm','My (kN·m)'],['shear_x_kN','Vx (kN)'],['shear_y_kN','Vy (kN)'],['torsion_kNm','T (kN·m)']])
  if(!aisc)inputs(t('Member lengths','Chiều dài cấu kiện'),['lx_mm','ly_mm','lz_mm','lb_mm'].map(key=>[key,key.split('_')[0]+' (mm)']))
  page()
  grid(t('02 · Section properties','02 · Đặc trưng tiết diện'),Array.from(document.querySelectorAll('.shared-stat'),el=>{
    const [symbol,value,unit] = el.children
    return [symbol.textContent+' ('+unit.textContent+')',value.textContent]
  }))
  const full = ()=>sheet.getBoundingClientRect().height > 276*96/25.4
  function details(title,source,formula=false) {
    let body
    function start(){
      add('h2',title)
      const table = add('table','')
      table.className = source.matches('.flow-table,#cb-calculation-table')?'detail formula':formula?'detail formula':source.className==='glossary'?'detail glossary':'detail'
      if(source.matches('.shared-table'))table.classList.add('geometry')
      table.append(source.tHead.cloneNode(true))
      body = table.createTBody()
    }
    start()
    for(const original of source.tBodies[0].rows){
      const row = original.cloneNode(true)
      row.hidden = false
      if(formula) typeset(row)
      body.append(row)
      for(const math of row.querySelectorAll('math')){
        const width=math.clientWidth || math.getBoundingClientRect().width
        if(math.scrollWidth>width+1)math.style.fontSize=(16*width/math.scrollWidth)+'px'
      }
      if(full()){
        row.remove()
        if (!body.rows.length) {
          const table = body.closest('table')
          table.previousElementSibling.remove()
          table.remove()
        }
        page()
        start()
        body.append(row)
      }
    }
  }
  function formulaGroups(selector){
    for(const table of document.querySelectorAll(selector)){
      const group=table.closest('details')
      details(group.querySelector('summary strong')?.textContent || group.querySelector('summary').textContent,table,true)
    }
  }
  if(aisc)formulaGroups('.shared-table')
  page()
  add('p',document.querySelector('#overview').textContent)
  details(t('03 · Results summary','03 · Tổng hợp kết quả tính toán'),document.querySelector('#checkrows').closest('table'))
  for(const warning of document.querySelectorAll(aisc?'#member-compliance-blockers > *,#warnings > *':'#warnings > *')){
    const line = add('p',Array.from(warning.childNodes,n=>n.textContent).join(' · '))
    if(full()){line.remove();page();sheet.append(line)}
  }
  page()
  add('h2',t('04 · Calculations and member stability','04 · Thuyết minh tính toán và ổn định cấu kiện'))
  if(aisc){
    function step(id,label){
      const table=document.querySelector('#'+id+' table')
      if(table)details(label,table)
    }
    step('resolved-lengths',t('Unbraced lengths','Chiều dài không giằng'))
    add('p',document.querySelector('#aisc-review-class').innerText)
    step('flow-classification',t('Section classification · B4','Phân loại tiết diện · B4'))
    function inputsElastic(){
      grid(t('Elastic model','Mô hình đàn hồi'),[['dg25-hi','hI'],['dg25-hj','hJ'],['dg25-L','L']].map(([id,k])=>[k+' (mm)',document.getElementById(id).value]))
    }
    const elastic=document.querySelector('#elastic-result-summary')
    if(elastic?.children.length){
      add('h2',t('Elastic buckling · independent review','Ổn định đàn hồi · kiểm tra độc lập'))
      inputsElastic()
      add('p',Array.from(elastic.children,c=>Array.from(c.children,v=>v.textContent).join(' = ')).join(' · '))
      const stations=document.querySelector('#elastic-stations')
      if(stations?.tHead && stations.tBodies.length && !stations.hidden)details(t('Stations','Tiết diện khảo sát'),stations)
    }
    step('flow-axial',t('Axial strength · D / E','Kéo và nén · D / E'))
    const ltb=t('Lateral-torsional buckling resistance · LTB','Sức kháng mất ổn định uốn xoắn · LTB')
    step('flow-limits',ltb)
    const cb=document.querySelector('#cb-calculation-table')
    if(cb)details(t('Cb calculation · AISC 360-10 F1-1','Tính toán Cb · AISC 360-10 F1-1'),cb)
    step('flow-ltb',t('LTB resistance','Sức kháng LTB'))
    step('flow-strength',t('Flexure, shear and interaction · F / G / H','Uốn, cắt và tương tác · F / G / H'))
  }else formulaGroups('.step-table')
  page()
  const symbolsPage=pages.length
  const index=glossary(doc,aisc,t)
  index.className='glossary'
  details(t('05 · Symbols and units','05 · Tổng hợp chú thích ký hiệu'),index)
  pages.forEach((article,i)=>article.querySelector('header span').textContent = t('Sheet ','Trang ')+(i+1)+' / '+pages.length)
  const number = get('nav input')
  number.max = pages.length
  get('output').value = pages.length
  function go(index){
    const current = Math.min(pages.length,Math.max(1,Math.round(index)||1))
    pages.forEach((article,i)=>article.hidden=i+1!==current)
    number.value = current
    get('#prev').disabled = current===1
    get('#next').disabled = current===pages.length
    frame.contentWindow.scrollTo(0,0)
  }
  const zoom = get('select')
  function scale(){
    main.style.zoom = zoom.value==='fit'?Math.min(1,doc.documentElement.clientWidth/795):Number(zoom.value)/100
  }
  zoom.onchange = frame.contentWindow.onresize = scale
  number.onchange = ()=>go(+number.value)
  get('#prev').onclick = ()=>go(+number.value-1)
  get('#next').onclick = ()=>go(+number.value+1)
  get('#load').onclick = ()=>go(1)
  get('#symbols').onclick = ()=>go(symbolsPage)
  get('#close').onclick = ()=>dialog.close()
  get('#pdf').title = t('Choose Save as PDF in the print dialog','Chọn Lưu dưới dạng PDF trong hộp thoại in')
  get('#pdf').onclick = get('#print').onclick = ()=>frame.contentWindow.print()
  go(1)
  scale()
}
