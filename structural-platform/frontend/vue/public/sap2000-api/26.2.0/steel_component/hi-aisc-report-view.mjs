// A4 view of the AISC 360-10 I/H report. Vietnamese and English are separate documents of the same result.
import {buildAiscReport,num,ratio} from './hi-aisc-report.mjs'
import {group,mathml} from './hi-report-tex.mjs'

const metadata={}
// Bundled so radicals and brackets stretch over fractions on every machine and in the printed PDF.
const MATH_FONT=new URL('./stix-two-math.woff2',import.meta.url).href
const CSS=`
@font-face{font-family:"GeekCalculus Math";src:url("${MATH_FONT}") format("woff2")}
*{box-sizing:border-box}
body{margin:0;color:#141c26;background:#e1e6ed;font:13px/1.4 "Times New Roman",Times,serif}
nav{position:sticky;top:0;z-index:1;background:#f8fafc;border-bottom:1px solid #a9b5c5;display:flex;align-items:center;gap:6px;padding:7px;flex-wrap:wrap;font:13px Arial,sans-serif}
nav button,nav select,nav input{font:inherit;color:inherit;border:1px solid #adbacb;border-radius:3px;background:white;padding:6px 9px}
nav button,nav select{cursor:pointer}nav button:hover{background:#edf4ff}nav button:disabled{opacity:.45}
nav button[aria-pressed=true]{background:#1f4b7d;border-color:#1f4b7d;color:white}
nav input{width:56px}#close{margin-left:auto}
main{width:max-content;margin:auto;padding:14px 0}
article{width:210mm;height:297mm;margin:0 auto 14px;padding:10mm 12mm 9mm 18mm;background:white;box-shadow:0 2px 12px #25334e30;display:flex;flex-direction:column;overflow:hidden}
header{display:grid;grid-template-columns:34mm 1fr 1fr 34mm;border:1px solid #35506f;font:10.5px Arial,sans-serif;flex:none}
header>*{border:.5px solid #9fb0c4;padding:3px 6px;display:flex;align-items:center;gap:5px;min-width:0;white-space:nowrap}
header b{grid-row:span 3;flex-direction:column;justify-content:center;gap:2px;font-size:14px;color:#1f4b7d}
header b small{font-size:8.5px;font-weight:normal;color:#45566a}
header label{color:#45566a}
header input{min-width:0;flex:1;border:none;padding:1px 0;font:bold 10.5px Arial,sans-serif;color:#141c26;background:none}
section{flex:1;min-height:0;padding-top:9px}
h1{text-align:center;font-size:21px;margin:14px 0 2px}
.subtitle{text-align:center;font-size:14px;margin:0 0 14px}
h2{font-size:14.5px;margin:13px 0 5px;color:#1f4b7d;border-bottom:1px solid #1f4b7d;padding-bottom:2px}
h3{font-size:13px;margin:9px 0 3px}
p{margin:4px 0}ul{margin:3px 0;padding-left:18px}li{margin:2px 0}
table{font:inherit;color:inherit;width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 4px}
td,th{border:.5px solid #a9b5c3;padding:3px 6px;text-align:left;vertical-align:middle;overflow-wrap:break-word}
th{background:#e9eff6;color:#1f3a5a;font:bold 11px Arial,sans-serif}
.calc col:nth-child(1){width:26%}.calc col:nth-child(3){width:17.5%}.calc col:nth-child(4){width:11%}
.expr{display:flex;flex-wrap:wrap;align-items:center;column-gap:3px}
.calc td:nth-child(3){text-align:right;font-weight:bold;white-space:nowrap}
.calc tr:not(.band):not(.plain) td:last-child,.sum td:last-child{font-size:12px}
.calc small{display:block;font-size:11.5px;color:#45566a;font-style:italic}
.calc .band td{background:#f4f7fa;font-weight:bold;text-align:left}
.calc .plain td{text-align:left;font-weight:normal;white-space:normal}
.calc .check td{text-align:left;font-weight:normal;white-space:normal}
.sum col:nth-child(1){width:33%}
.sum td:nth-child(n+2){text-align:center}
.ok{color:#0b6b3a;font-weight:bold}.bad{color:#b3202a;font-weight:bold}.review{color:#8a5a00;font-weight:bold}
.verdict{border:1.5px solid currentColor;padding:7px 10px;margin:8px 0;font-size:14px;text-align:center}
math{font-size:14px;font-family:"GeekCalculus Math","Cambria Math","STIX Two Math",math;display:block;margin:2px 0;text-align:left}
math+math{color:#33485f}
.figure{display:flex;gap:14px;align-items:center}.figure table{flex:1}.figure svg{width:178px;flex:none}
.sign{margin-top:16px}.sign td{height:74px;vertical-align:top;text-align:center;font-weight:bold}
.symbols td:first-child{text-align:center}.symbols col:nth-child(1){width:17%}.symbols col:nth-child(3){width:14%}
@page{size:A4;margin:0}
@media print{
 nav{display:none}body{background:white}main{padding:0;zoom:1!important}
 article[hidden]{display:flex!important}article{box-shadow:none;margin:0;break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 article:last-child{break-after:auto}
}`

function figure({h_mm:d,bf_mm:b,tw_mm:w,tf_mm:t}){
  // Real proportions, with plate thickness kept visible.
  const k=Math.min(110/d,90/b),D=d*k,B=b*k,T=Math.max(3,t*k),W=Math.max(3,w*k),x=30+(90-B)/2,y=12+(110-D)/2,c=x+B/2
  const label=(px,py,s,extra='')=>`<text x="${px}" y="${py}" font-size="8.5" font-family="Arial" ${extra}>${s}</text>`
  return `<svg viewBox="0 0 170 146" role="img"><g fill="#d5e0ec" stroke="#1f3a5a" stroke-width=".8"><path d="M${x} ${y}h${B}v${T}H${c+W/2}v${D-2*T}H${x+B}v${T}H${x}v${-T}H${c-W/2}v${-(D-2*T)}H${x}z"/></g>
  <g stroke="#5b6f86" stroke-width=".6" fill="none"><path d="M18 ${y}v${D}M14 ${y}h8M14 ${y+D}h8M${x} ${y+D+9}h${B}M${x} ${y+D+5}v8M${x+B} ${y+D+5}v8"/></g>
  ${label(12,y+D/2,'d = '+d,`text-anchor="middle" transform="rotate(-90 12 ${y+D/2})"`)}${label(c,y+D+19,'bf = '+b,'text-anchor="middle"')}${label(x+B+4,y+T+3,'tf = '+t)}${label(c+W/2+4,y+D/2+3,'tw = '+w)}</svg>`
}

/** data: {input,result,section,source,changes,elastic}, or a list of them with one report shown at a time or all as one document. lang is the first version shown. */
export function showAiscReport(data,lang='en'){
  const dialog=document.createElement('dialog')
  dialog.className='calculation-report'
  dialog.style.cssText='width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:0;margin:0'
  const frame=document.createElement('iframe')
  frame.style.cssText='width:100%;height:100%;border:none;display:block'
  dialog.append(frame);document.body.append(dialog)
  dialog.onclose=()=>dialog.remove()
  dialog.showModal()
  const list=Array.isArray(data)?data:[data]
  let run=0
  return render(lang,0)

  async function render(lang,which){
    const turn=++run,shown=which==='all'?list:[list[which]]
    const doc=frame.contentDocument,t=(en,vi)=>lang==='vi'?vi:en
    let report=buildAiscReport({...shown[0],lang})
    frame.title=t('Calculation report','Thuyết minh tính toán')
    doc.documentElement.lang=lang
    const fileName=t('Calculation-report','Thuyet-minh')+'-IH-AISC360-10-'+report.method+(list.length>1&&which!=='all'&&shown[0].source?.frame?'-'+String(shown[0].source.frame).replace(/[^\w-]+/g,'_'):'')+'-'+lang.toUpperCase()
    doc.title=fileName
    doc.head.querySelectorAll('style').forEach(x=>x.remove())
    const style=doc.createElement('style');style.textContent=CSS;doc.head.append(style)
    // Row heights depend on the math font, so pagination starts after it is available.
    await doc.fonts.load('14px "GeekCalculus Math"','√').catch(()=>{})
    if(!dialog.isConnected||turn!==run)return
    doc.body.innerHTML=`<nav>
      <button data-lang="vi" lang="vi" aria-pressed="${lang==='vi'}">Tiếng Việt</button><button data-lang="en" lang="en" aria-pressed="${lang==='en'}">English</button>
      ${list.length>1?`<select id="member" aria-label="${t('Member','Cấu kiện')}"></select>`:''}<select id="zoom" aria-label="Zoom"><option value="fit">${t('Fit width','Vừa chiều rộng')}</option>${[50,75,100,125,150,200].map(n=>`<option value="${n}">${n}%</option>`).join('')}</select>
      <button id="prev">${t('Back','Trước')}</button><input type="number" min="1" aria-label="${t('Page','Trang')}"> / <output></output><button id="next">${t('Next','Sau')}</button>
      <button id="load">${t('Inputs','Số liệu đầu vào')}</button><button id="summary">${t('Summary','Tổng hợp kết quả')}</button><button id="symbols">${t('Symbols','Ký hiệu')}</button>
      <button id="print">${t('Print / Save PDF','In / Lưu PDF')}</button><button id="close">${t('Close','Đóng')} ×</button></nav><main></main>`
    const get=q=>doc.querySelector(q),main=get('main'),pages=[]
    const labels=lang==='vi'?['Dự án','Số hồ sơ','Hạng mục','Tham chiếu','Công ty','Thiết kế','Ngày']:['Project','Doc. No.','Subject','Ref.','Company','Designed by','Date']
    let sheet
    const el=(tag,text,className)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n}
    function page(){
      const article=doc.createElement('article')
      const field=i=>`<label>${labels[i]}:<input data-field="${i}" aria-label="${labels[i]}"></label>`
      article.innerHTML=`<header><b>GeekCalculus<small>AISC 360-10 · ${report.method}</small></b>${field(0)}${field(4)}${field(1)}${field(2)}${field(5)}${field(6)}${field(3)}<span></span><span data-page></span></header><section></section>`
      main.append(article);pages.push(article);sheet=article.lastChild
      article.querySelector('header span:not([data-page])').textContent=t('Welded I/H member','Cấu kiện I/H tổ hợp hàn')
      article.querySelectorAll('input').forEach(input=>{
        const key=input.dataset.field
        input.value=metadata[key]??(key==='6'?new Date().toLocaleDateString(lang==='vi'?'vi-VN':'en-GB'):'')
        input.oninput=()=>{metadata[key]=input.value;doc.querySelectorAll(`[data-field="${key}"]`).forEach(x=>x.value=input.value)}
      })
    }
    const full=()=>sheet.scrollHeight>sheet.clientHeight+1
    /** Keep one block whole; move it to a new sheet when it does not fit. */
    function place(...nodes){
      sheet.append(...nodes)
      if(full()&&sheet.childElementCount>nodes.length){nodes.forEach(n=>n.remove());page();sheet.append(...nodes)}
      return pages.length
    }
    if(list.length>1){
      const pick=get('#member'),option=(value,text)=>{const o=el('option',text);o.value=value;pick.append(o)}
      option('all',t('All members in one document','Tất cả cấu kiện, một tập')+' ('+list.length+')')
      list.forEach((x,i)=>option(i,x.label??String(x.source?.frame??i+1)))
      pick.value=which;pick.onchange=()=>render(lang,pick.value==='all'?'all':+pick.value)
    }
    get('#close').onclick=()=>dialog.close()
    let loadPage,summaryPage,symbolsPage
    for(const [n,item] of shown.entries()){
      if(n){
        // Let the browser show the progress of a long document and answer Close.
        get('output').value='… '+n+' / '+shown.length
        await new Promise(resolve=>setTimeout(resolve))
        if(!dialog.isConnected||turn!==run)return
        report=buildAiscReport({...item,lang})
      }
      const at=write(item)
      loadPage??=at.loadPage;summaryPage??=at.summaryPage;symbolsPage??=at.symbolsPage
    }
    function write(data){
    let counter=0
    const heading=text=>el('h2',(++counter)+'. '+text)
    /** Repeat heading and header row on every sheet, never leave a heading or band row alone. */
    function table(title,className,columns,rows,together=false){
      let body,head
      const start=continued=>{
        const tb=el('table',undefined,className),group=doc.createElement('colgroup')
        columns.forEach(()=>group.append(doc.createElement('col')));tb.append(group)
        const tr=tb.createTHead().insertRow();columns.forEach(c=>tr.append(el('th',c)))
        body=tb.createTBody()
        head=[continued?el('h2',title.textContent+t(' (continued)',' (tiếp theo)')):title,tb]
        sheet.append(...head)
      }
      start(false)
      if(together){
        body.append(...rows)
        const move=full()&&sheet.childElementCount>2
        rows.forEach(r=>r.remove())
        if(move){head.forEach(n=>n.remove());page();start(false)}
      }
      const first=()=>pages.length
      let firstPage=null
      for(const row of rows){
        body.append(row)
        if(full()){
          row.remove()
          const carry=[]
          while(body.lastElementChild?.classList.contains('band')){carry.unshift(body.lastElementChild);body.lastElementChild.remove()}
          const empty=!body.rows.length
          if(empty)head.forEach(n=>n.remove())
          page();start(!empty)
          body.append(...carry,row)
        }
        firstPage??=first()
      }
      return firstPage
    }
    function number(node,value,unit){
      const [m,e]=value.split('\\times10^')
      node.textContent=group(m)+(e?' × 10':'')
      if(e)node.append(el('sup',e.replace(/[{}]/g,'').replace('-','−')))
      if(unit)node.append(' '+unit)
      return node
    }
    function calcRow(row){
      const tr=doc.createElement('tr')
      const cell=(content,span)=>{const td=doc.createElement('td');if(span)td.colSpan=span;if(content instanceof doc.defaultView.Node)td.append(content);else td.textContent=content??'';tr.append(td);return td}
      if(row.kind==='text'){tr.className=row.strong?'band':'plain';cell(row.text,4);return tr}
      if(row.kind==='check'){
        tr.className='check'
        cell(t('Check','Kiểm tra'))
        const td=cell('',2);td.innerHTML=mathml(row.tex)
        td.append(el('span',row.text,row.ok===null?'':row.ok?'ok':'bad'));cell(row.clause);return tr
      }
      const name=cell(row.name);if(row.note)name.append(el('small',row.note))
      const expr=cell('');expr.innerHTML='<div class="expr">'+mathml(row.tex)+(row.sub?mathml('= '+row.sub):'')+'</div>'
      if(row.kind==='dc'){
        const td=cell('');td.append(el('span',ratio(row.value)+(row.ok?' ≤ 1.0 ':' > 1.0 ')),el('small',row.ok?t('Satisfactory','Đạt'):t('Not satisfactory','Không đạt'),row.ok?'ok':'bad'))
      }else number(cell(''),num(row.value),row.unit)
      cell(row.clause);return tr
    }
    page()
    place(el('h1',report.title),el('p',report.subtitle,'subtitle'))
    const list=doc.createElement('ul');report.basis.forEach(x=>list.append(el('li',x)))
    place(heading(t('Design basis','Cơ sở thiết kế')),list)
    const inputTitle=heading(t('Input data','Số liệu đầu vào'))
    let loadPage
    report.inputs.forEach((group,i)=>{
      const tb=doc.createElement('table'),head=tb.insertRow(),values=tb.insertRow()
      for(const [name,value] of group.cells){head.append(el('th',name));values.append(number(el('td'),value))}
      let content=tb
      if(group.figure){content=el('div',undefined,'figure');content.innerHTML=figure(data.input.section);content.prepend(tb)}
      const nodes=[el('h3',group.title),content];if(group.note)nodes.push(el('p',group.note))
      const at=place(...(i?[]:[inputTitle]),...nodes);loadPage??=at
    })
    // Summary
    const summaryRows=report.summary.map(x=>{
      const tr=doc.createElement('tr')
      tr.append(el('td',x.name),el('td',x.demand?group(x.demand):'—'),el('td',group(x.capacity)),el('td',Number.isFinite(x.dc)?ratio(x.dc):'—'),el('td',x.ok===null?t('Review','Cần rà soát'):x.ok?t('Satisfactory','Đạt'):t('Not satisfactory','Không đạt'),x.ok===null?'review':x.ok?'ok':'bad'),el('td',x.clause))
      return tr
    })
    const tone={PASS:'ok',FAIL:'bad'}[report.status]||'review'
    const conclusion=()=>el('p',report.verdict+(report.governing?t(' · Governing check: ',' · Kiểm tra khống chế: ')+report.governing.name+', D/C = '+ratio(report.governing.dc):''),'verdict '+tone)
    const summaryPage=table(heading(t('Summary of results','Tổng hợp kết quả')),'sum',[t('Check','Kiểm tra'),t('Demand','Nội lực'),t('Available strength','Sức kháng khả dụng'),'D/C',t('Result','Kết luận'),t('Section','Điều khoản')],summaryRows,true)
    place(conclusion())
    if(report.notes.length){const ul=doc.createElement('ul');report.notes.forEach(x=>ul.append(el('li',x)));place(el('h3',t('Items requiring attention','Các điểm cần lưu ý')),ul)}
    for(const s of report.sections)table(heading(s.title),'calc',[t('Quantity','Đại lượng'),t('Formula and substitution','Công thức và thay số'),t('Result','Kết quả'),t('Section','Điều khoản')],s.rows.map(calcRow))
    if(report.elastic){
      const e=report.elastic
      place(heading(e.title),el('p',`${e.label} · ${e.key} = ${e.value} · ${e.geometry}`),el('p',e.note))
      if(e.table){
        const rows=e.table.rows.map(values=>{const tr=doc.createElement('tr');values.forEach(v=>tr.append(el('td',v)));return tr})
        table(el('h3',t('Stations','Các mặt cắt khảo sát')),'',e.table.head,rows)
      }
    }
    const sign=el('table',undefined,'sign'),row=sign.insertRow()
    for(const name of [t('Designed by','Người thiết kế'),t('Checked by','Người kiểm tra'),t('Approved by','Người phê duyệt')])row.append(el('td',name))
    place(heading(t('Conclusion','Kết luận')),conclusion(),el('p',report.status==='PASS'?t('The member satisfies the AISC 360-10 strength checks listed in this report for the load case above.','Cấu kiện thỏa các kiểm tra độ bền theo AISC 360-10 nêu trong thuyết minh này với trường hợp tải ở trên.')
      :report.status==='FAIL'?t('The member does not satisfy the AISC 360-10 strength checks for the load case above.','Cấu kiện không thỏa các kiểm tra độ bền theo AISC 360-10 với trường hợp tải ở trên.')
      :t('Some items must be reviewed before the member can be accepted. See the summary of results.','Còn nội dung phải rà soát trước khi chấp nhận cấu kiện. Xem phần tổng hợp kết quả.')),sign)
    const symbolRows=report.symbols.map(x=>{const tr=doc.createElement('tr'),a=el('td');a.innerHTML=mathml(x.tex);tr.append(a,el('td',x.meaning),el('td',x.unit||'—'));return tr})
    const symbolsPage=table(heading(t('Symbols','Ký hiệu')),'symbols',[t('Symbol','Ký hiệu'),t('Meaning','Ý nghĩa'),t('Unit','Đơn vị')],symbolRows)
    place(el('p',t('Calculated quantities are defined in the row where they are calculated.','Các đại lượng tính toán được giải thích ngay tại dòng tính tương ứng.')))
    return {loadPage,summaryPage,symbolsPage}
    }
    pages.forEach((a,i)=>a.querySelector('[data-page]').textContent=t('Sheet ','Trang ')+(i+1)+' / '+pages.length)
    // Wide substitutions shrink to their column instead of being clipped.
    for(const m of doc.querySelectorAll('.expr math')){
      m.style.flex='none'
      const room=m.parentElement.clientWidth
      for(let size=14;room>0&&m.getBoundingClientRect().width>room+.5&&size>7;)m.style.fontSize=(size-=.5)+'px'
    }
    const field=get('nav input');field.max=pages.length;get('output').value=pages.length
    function go(index){
      const current=Math.min(pages.length,Math.max(1,Math.round(index)||1))
      pages.forEach((a,i)=>a.hidden=i+1!==current);pages.forEach(a=>a.style.display=a.hidden?'none':'')
      field.value=current;get('#prev').disabled=current===1;get('#next').disabled=current===pages.length
      frame.contentWindow.scrollTo(0,0)
    }
    const zoom=get('#zoom'),scale=()=>{main.style.zoom=zoom.value==='fit'?Math.min(1,doc.documentElement.clientWidth/800):Number(zoom.value)/100}
    zoom.onchange=frame.contentWindow.onresize=scale
    field.onchange=()=>go(+field.value)
    get('#prev').onclick=()=>go(+field.value-1);get('#next').onclick=()=>go(+field.value+1)
    get('#load').onclick=()=>go(loadPage);get('#summary').onclick=()=>go(summaryPage);get('#symbols').onclick=()=>go(symbolsPage)
    get('#print').title=t('Choose Save as PDF in the print dialog','Chọn Lưu dưới dạng PDF trong hộp thoại in')
    get('#print').onclick=()=>{
      const title=document.title;document.title=fileName
      frame.contentWindow.print();document.title=title
    }
    doc.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>{if(b.dataset.lang!==lang)render(b.dataset.lang,which)})
    go(1);scale()
  }
}
