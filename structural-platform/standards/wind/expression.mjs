/**
 * Evaluates the printed arithmetic of a report line, so that the value of a line is always the value of what it prints.
 * Grammar: numbers, [name], + − · /, ^{ }, parentheses, π, and √ ln exp min max sin cos tan atan abs with ; between arguments.
 */
const FUNCTIONS = { '√': Math.sqrt, ln: Math.log, exp: Math.exp, min: Math.min, max: Math.max, sin: d => Math.sin(d * Math.PI / 180), cos: d => Math.cos(d * Math.PI / 180), tan: d => Math.tan(d * Math.PI / 180), atan: v => Math.atan(v) * 180 / Math.PI, abs: Math.abs }
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|\[(\w+)\]|(√|ln|exp|min|max|sin|cos|tan|atan|abs)(?=\()|(\^\{)|([+−\-·/();}π]))/y
const cache = new Map()

function tokens(source) {
  if (cache.has(source)) return cache.get(source)
  const out = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < source.trimEnd().length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(source)
    if (!m) throw new Error(`Cannot read "${source}" at ${at}`)
    out.push(m[1] !== undefined ? ['number', Number(m[1])] : m[2] !== undefined ? ['name', m[2]] : m[3] ? ['call', m[3]] : ['sign', m[4] ?? m[5].replace('-', '−')])
  }
  cache.set(source, out)
  return out
}

/** Angles are in degrees. */
export function evaluate(source, values = {}) {
  const list = tokens(source)
  let i = 0
  const next = sign => list[i]?.[0] === 'sign' && list[i][1] === sign && (i += 1, true)
  const need = sign => { if (!next(sign)) throw new Error(`Expected ${sign} in "${source}"`) }
  const atom = () => {
    const [kind, value] = list[i++] ?? []
    if (kind === 'number') return value
    if (kind === 'name') { if (!Number.isFinite(values[value])) throw new Error(`${value} is not a number in "${source}"`); return values[value] }
    if (kind === 'call') { need('('); const args = [sum()]; while (next(';')) args.push(sum()); need(')'); return FUNCTIONS[value](...args) }
    if (value === '(') { const v = sum(); need(')'); return v }
    if (value === 'π') return Math.PI
    throw new Error(`Unexpected ${value} in "${source}"`)
  }
  const power = () => { const base = atom(); if (!next('^{')) return base; const exponent = sum(); need('}'); return base ** exponent }
  const signed = () => (next('−') ? -signed() : power())
  const product = () => { let v = signed(); for (;;) { if (next('·')) v *= signed(); else if (next('/')) v /= signed(); else return v } }
  const sum = () => { let v = product(); for (;;) { if (next('+')) v += product(); else if (next('−')) v -= product(); else return v } }
  const result = sum()
  if (i !== list.length) throw new Error(`Unread text in "${source}"`)
  return result
}
