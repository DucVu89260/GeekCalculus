import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newCode, waitForToken } from '../src/sap/pairing.js'
import { sap2000DesignHref } from '../src/modules.js'

const once = options => new Promise(resolve => waitForToken({ every: 5, limit: 2000, onToken: token => resolve(token), onTimeout: () => resolve(null), ...options }))
test('the page collects the token with its own code once the connector runs', async () => {
  const code = newCode(); assert.match(code, /^[0-9a-f]{32}$/); let calls = 0
  const fetcher = async url => { assert.ok(url.endsWith(`/pair/${code}`)); calls += 1; if (calls === 1) throw TypeError('offline'); return calls === 2 ? { ok: false } : { ok: true, json: async () => ({ token: 'secret' }) } }
  assert.equal(await once({ code, fetcher }), 'secret'); assert.equal(calls, 3)
})
test('an older connector: the new tab hands the token over and is told it was taken', async () => {
  const tab = new BroadcastChannel('geekcalculus-sap2000'); const taken = new Promise(resolve => { tab.onmessage = e => resolve(e.data.type) })
  const token = once({ fetcher: () => assert.fail('no code, no request') }); tab.postMessage({ type: 'token', token: 'secret' })
  assert.equal(await token, 'secret'); assert.equal(await taken, 'taken'); tab.close()
})
test('waiting ends at the limit', async () => assert.equal(await once({ limit: 20 }), null))
test('the code is added to the launcher address only when there is one', () => {
  assert.ok(sap2000DesignHref('vi').endsWith('?lang=vi&view=design')); assert.ok(sap2000DesignHref('en', 'ab').endsWith('&view=design&pair=ab'))
})
