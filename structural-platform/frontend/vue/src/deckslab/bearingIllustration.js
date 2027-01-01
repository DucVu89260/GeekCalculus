/**
 * Drawing for thin deck on a wide support: the web crippling check counts only
 * the bearing length within N/t <= 210 and N/h <= 3 (AISI S100-16 Table G5-5).
 * `d` is `construction.data.bearing`, the widest support. Lengths along the span are to scale.
 */
const f=(x,d=0)=>Number(x).toFixed(d)
export function bearingIllustrationSvg(d,locale='vi'){
 const L=(vi,en)=>locale==='vi'?vi:en
 const {tMm:t,webMm:h,bearingMm:used,bearingFullMm:full,radiusMm:R}=d
 const limited=used<full-1e-9,k=300/Math.max(full,3*h,150),cx=235,a=full*k/2,b=used*k/2,top=70,deck=54,y=top+deck
 const arrows=Array.from({length:7},(_,i)=>cx-b+2*b*i/6).map(x=>`<path d="M${f(x,1)} ${y-7}V${top+16}m-3 6l3-6l3 6" stroke="#b4232c" fill="none" stroke-width="1.6"/>`).join('')
 const dim=(x1,x2,yy,color)=>`<path d="M${f(x1,1)} ${yy}H${f(x2,1)}M${f(x1,1)} ${yy-5}v10M${f(x2,1)} ${yy-5}v10" stroke="${color}" fill="none"/>`
 const text=(x,yy,s,extra='')=>`<text x="${f(x,1)}" y="${yy}" font-size="12" ${extra}>${s}</text>`
 const mid='text-anchor="middle"'
 return `<svg viewBox="0 0 700 262" role="img" aria-label="${L('Tôn mỏng trên gối rộng: chiều dài ép tựa được tính','Thin deck on a wide support: bearing length counted')}" font-family="Arial,sans-serif" fill="#222">`+
  text(20,20,L('Nhìn theo phương nhịp','View along the span'),'font-weight="bold"')+text(500,20,L('Một bụng tôn tại gối','One web at the support'),'font-weight="bold"')+
  `<rect x="20" y="${top}" width="430" height="${deck}" fill="#dbe7f0" stroke="#17466b"/><path d="M20 ${top+4}H450M20 ${y-4}H450" stroke="#17466b" stroke-width="1"/>`+
  `<rect x="${f(cx-b,1)}" y="${top}" width="${f(2*b,1)}" height="${deck}" fill="#b4232c" fill-opacity=".22"/>`+
  `<rect x="${f(cx-a,1)}" y="${y}" width="${f(2*a,1)}" height="13" fill="#8b98a5"/><rect x="${cx-6}" y="${y+13}" width="12" height="52" fill="#8b98a5"/>${arrows}`+
  dim(cx-b,cx+b,54,'#b4232c')+text(cx,46,`N${L(' tính',' counted')} = ${f(used)} mm`,`${mid} font-weight="bold"`)+
  dim(cx-a,cx+a,206,'#444')+text(cx,224,`${d.end?L('Chiều dài tựa tại gối biên','Bearing at the end support'):L('Bề rộng gối','Support width')} N = ${f(full)} mm`,mid)+
  text(20,248,`N = min(${f(full)}; 210t = ${f(210*t)}; 3h = ${f(3*h)}) = ${f(used)} mm. ${limited?L('Phần gối còn lại không được tính.','The rest of the support does not count.'):L('Toàn bộ bề rộng gối được tính.','The full support width counts.')}`,limited?'font-weight="bold"':'')+
  `<path d="M520 62H562Q570 62 573 70L596 ${y+42}Q599 ${y+50} 607 ${y+50}H650" fill="none" stroke="#17466b" stroke-width="4"/>`+
  `<path d="M573 70Q606 ${y-14} 596 ${y+42}" fill="none" stroke="#b4232c" stroke-width="2" stroke-dasharray="5 4"/>`+
  `<rect x="560" y="${y+53}" width="100" height="9" fill="#8b98a5"/><path d="M596 ${y+88}V${y+66}m-4 7l4-7l4 7" stroke="#b4232c" fill="none" stroke-width="2"/>`+text(604,y+86,'R')+
  text(618,112,L('ép bụng','crippling'))+text(500,112,`h = ${f(h,1)}`)+text(500,130,`t = ${f(t,2)}`)+text(500,148,Number.isFinite(R)?`r = ${f(R,1)}`:'')+'</svg>'
}
