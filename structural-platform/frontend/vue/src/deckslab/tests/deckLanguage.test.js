import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {deckMessage,deckStatus,DECK_MESSAGE_KEYS} from '../deckMessages.js'

const dir=new URL('../../components/',import.meta.url)
const files=readdirSync(dir).filter(f=>/^Deck.*\.vue$/.test(f))
const VIETNAMESE=/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i

test('no Deck Slab label mixes Vietnamese and English in one string',()=>{
 for(const f of files){
  const s=readFileSync(new URL(f,dir),'utf8')
  const mixed=s.match(/[^\n'"`>]*[A-Za-z]{3,}[^\n'"`<>]* \/ [^\n'"`<>]*/g)?.filter(x=>{
   const [a,b]=x.split(' / ');return VIETNAMESE.test(a)!==VIETNAMESE.test(b)&&/[A-Za-z]{4,}/.test(a)&&/[A-Za-z]{4,}/.test(b)&&/^[\x00-\x7F]*$/.test(VIETNAMESE.test(a)?b:a)
  })??[]
  assert.deepEqual(mixed,[],f)
 }
})
test('the English branch of every template pair has no Vietnamese text',()=>{
 for(const f of files){
  const s=readFileSync(new URL(f,dir),'utf8')
  for(const m of s.matchAll(/<template v-else>((?:(?!<\/?template)[\s\S])*)<\/template>/g))assert.doesNotMatch(m[1],VIETNAMESE,f)
  for(const m of s.matchAll(/\bL\('((?:[^'\\]|\\.)*)','((?:[^'\\]|\\.)*)'\)/g))assert.doesNotMatch(m[2],VIETNAMESE,f)
 }
})
test('engine messages translate to Vietnamese and stay unchanged in English',()=>{
 for(const key of DECK_MESSAGE_KEYS){
  assert.equal(deckMessage('en',key),key)
  assert.notEqual(deckMessage('vi',key),key)
 }
 assert.equal(deckStatus('vi','NEGATIVE_S2'),'Uốn âm tại gối S2')
 assert.equal(deckStatus('en','REVIEW_REQUIRED'),'Review required')
 assert.equal(deckStatus('vi',undefined),'—')
})
