// Small TeX subset for the I/H calculation report: one parse tree drives both the printed MathML
// and the numeric check of every substitution in the test suite.
const NAMES={lambda:'λ',phi:'φ',Omega:'Ω',pi:'π',eta:'η',rho:'ρ',gamma:'γ',Sigma:'Σ'}
const OPS={times:'×',cdot:'·',le:'≤',ge:'≥',ne:'≠',Rightarrow:'⇒',to:'→'}

export function parse(source){
  const tokens=source.match(/\\[a-zA-Z]+|\\[ ,;]|\d+(?:\.\d+)?|[^\s]/g)||[]
  let i=0
  function braces(){
    if(tokens[i++]!=='{')throw Error('Expected { in '+source)
    const body=list('}')
    i++
    return body
  }
  function argument(){return tokens[i]==='{'?braces():[atom()]}
  function atom(){
    const s=tokens[i++]
    if(s===undefined)throw Error('Unexpected end of '+source)
    if(s==='{'){const body=list('}');i++;return {t:'row',a:body}}
    if(s==='\\frac')return {t:'frac',a:braces(),b:braces()}
    if(s==='\\sqrt')return {t:'sqrt',a:braces()}
    if(s==='\\text'||s==='\\mathrm')return {t:'text',v:braces().map(n=>n.v).join('')}
    if(s==='\\min'||s==='\\max')return {t:'fn',v:s.slice(1)}
    if(s==='('||s==='['){const c=s==='('?')':']',body=list(c);i++;return {t:'fence',o:s,c,a:body}}
    if(s==='|'){const body=list('|');i++;return {t:'fence',o:'|',c:'|',a:body}}
    if(/^\d/.test(s))return {t:'num',v:s}
    if(s==='\\,'||s==='\\ '||s==='\\;')return {t:'space'}
    if(s[0]==='\\'){
      const name=s.slice(1)
      if(NAMES[name])return {t:'id',v:NAMES[name]}
      if(OPS[name])return {t:'op',v:OPS[name]}
      throw Error('Unknown command '+s)
    }
    if(/\p{L}/u.test(s))return {t:'id',v:s}
    return {t:'op',v:s==='-'?'−':s}
  }
  function list(end){
    const out=[]
    while(i<tokens.length&&tokens[i]!==end){
      let item=atom(),sub,sup
      while(tokens[i]==='_'||tokens[i]==='^'){
        const kind=tokens[i++]
        if(kind==='_')sub=argument();else sup=argument()
      }
      if(sub||sup)item={t:'script',base:item,sub,sup}
      out.push(item)
    }
    if(end&&tokens[i]!==end)throw Error('Missing '+end+' in '+source)
    return out
  }
  return list()
}

/** Thin-space digit groups, display only. */
export const group=s=>String(s).replace(/^([−-]?)(\d{5,})/,(_,sign,digits)=>sign+digits.replace(/\B(?=(\d{3})+$)/g,'\u202f'))
const escape=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
function render(nodes){return '<mrow>'+nodes.map(one).join('')+'</mrow>'}
function one(n){
  switch(n.t){
    case 'num':return '<mn>'+group(n.v)+'</mn>'
    case 'id':return '<mi>'+escape(n.v)+'</mi>'
    case 'text':return '<mtext>'+escape(n.v)+'</mtext>'
    case 'fn':return '<mi mathvariant="normal">'+n.v+'</mi>'
    case 'op':return '<mo>'+escape(n.v)+'</mo>'
    case 'space':return '<mspace width="0.17em"></mspace>'
    case 'row':return render(n.a)
    case 'frac':return '<mfrac>'+render(n.a)+render(n.b)+'</mfrac>'
    case 'sqrt':return '<msqrt>'+render(n.a)+'</msqrt>'
    case 'fence':return '<mrow><mo stretchy="true">'+n.o+'</mo>'+render(n.a)+'<mo stretchy="true">'+n.c+'</mo></mrow>'
    case 'script':{
      const base=one(n.base)
      // Multi-letter subscripts are names, not products of variables.
      const sub=n.sub&&(n.sub.every(x=>['id','num','op'].includes(x.t))?'<mtext>'+escape(n.sub.map(x=>x.v).join(''))+'</mtext>':render(n.sub))
      if(n.sub&&n.sup)return '<msubsup>'+base+sub+render(n.sup)+'</msubsup>'
      return n.sub?'<msub>'+base+sub+'</msub>':'<msup>'+base+render(n.sup)+'</msup>'
    }
  }
}
export function mathml(source){
  return '<math xmlns="http://www.w3.org/1998/Math/MathML" displaystyle="true">'+render(parse(source))+'</math>'
}
