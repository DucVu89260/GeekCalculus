/** Formulas of the I/H report (TeX subset) as one line of text with the _{…} and ^{…} marks of the shared reports. */
import { parse } from '../../public/hi-report-tex.mjs'

const simple = nodes => { const n = nodes.filter(x => x.t !== 'space'); return n.length === 1 && n[0].t !== 'op' && n[0].t !== 'frac' }
const group = nodes => (simple(nodes) ? line(nodes) : `(${line(nodes)})`)
/** Marks cannot be nested: inside one, everything is plain. */
const flat = nodes => line(nodes).replaceAll(', ', ',').replace(/[_^]\{([^}]*)\}/g, '$1')
function one(n) {
  if (n.t === 'space') return ' '
  if (n.t === 'op') return ['+', '−', '=', '×', '≤', '≥', '≠', '<', '>', '⇒', '→'].includes(n.v) ? ` ${n.v} ` : n.v === ',' || n.v === ';' ? `${n.v} ` : n.v
  if (n.t === 'row') return line(n.a)
  if (n.t === 'frac') return `${group(n.a)} / ${group(n.b)}`
  if (n.t === 'sqrt') return `√${group(n.a)}`
  if (n.t === 'fence') return `${n.o}${line(n.a)}${n.c}`
  if (n.t === 'script') { const base = ['frac', 'sqrt', 'row'].includes(n.base.t) ? `(${one(n.base)})` : one(n.base); return `${base}${n.sub ? `_{${flat(n.sub)}}` : ''}${n.sup ? `^{${flat(n.sup).replaceAll(' ', '')}}` : ''}` }
  return n.v
}
const line = nodes => nodes.map(one).join('').replace(/ {2,}/g, ' ').replace(/([([|]) +/g, '$1').replace(/ +([)\]])/g, '$1').trim()
/** A sign in front of a number stays with it. */
export const linear = tex => line(parse(tex)).replace(/(^|[([=×/,] ?)− (?=\d)/g, '$1−')
