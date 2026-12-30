import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { localizeServerError, serverMessage } from '../src/server-messages.js'

const base = new URL('../../../backend/laravel/app/', import.meta.url)
const php = dir => readdirSync(dir, { recursive: true }).filter(name => name.endsWith('.php')).map(name => readFileSync(new URL(name, dir), 'utf8')).join('\n')

test('every API message shown to the user has a Vietnamese version', () => {
  const demo = readFileSync(new URL('../src/demo-api.js', import.meta.url), 'utf8')
  const found = new Set()
  for (const line of php(base).split('\n').filter(line => /withMessages\(|abort\(\d|'message' => '/.test(line))) {
    for (const [, text] of line.matchAll(/'([A-Z][^']* [^']*)'/g)) found.add(text)
  }
  for (const [, text] of demo.matchAll(/fail\(\d+, '([^']+)'/g)) found.add(text)
  for (const [, text] of demo.matchAll(/add\('[^']+', '([^']+)'/g)) found.add(text)
  assert.ok(found.size > 40)
  const internal = ['Invalid email or password.', 'Combo Generator workspace saved.']
  assert.deepEqual([...found].filter(text => !internal.includes(text) && serverMessage(text, 'vi') === text), [])
})

test('field errors are translated and English stays untouched', () => {
  const make = () => Object.assign(new Error('materials / S1: Check the entered values.'), { errors: { code: ['Code is already in use.', 'Other'] } })
  const vi = localizeServerError(make(), 'vi')
  assert.equal(vi.message, 'materials / S1: Kiểm tra lại các giá trị đã nhập.')
  assert.deepEqual(vi.errors.code, ['Mã này đã được dùng.', 'Other'])
  assert.equal(localizeServerError(make(), 'en').message, 'materials / S1: Check the entered values.')
  assert.equal(serverMessage('Invalid email or password.', 'vi'), 'Invalid email or password.')
})
