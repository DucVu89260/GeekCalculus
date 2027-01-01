/**
 * Brings the connection into the page that asked for it. New connectors: the page collects the token with its own one-time code and
 * no tab opens. Older ones open a tab, which hands the token over on a same-origin channel and closes.
 */
import { CONNECTOR, PREFIX } from './client.js'

const PAIRING = 'sap2000-v2-pairing'; const EVERY = 1500; const LIMIT = 10 * 60 * 1000
/** Older launchers refuse an address with a code, so it is used only after a connector on this PC has said it knows it. */
export const knowsPairing = () => { try { return localStorage.getItem(PAIRING) === '1' } catch { return false } }
export const keepPairing = known => { try { known ? localStorage.setItem(PAIRING, '1') : localStorage.removeItem(PAIRING) } catch { /* the tab way still works */ } }
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('')

/** Waits for the token of a launch. Returns a function that stops waiting. `onToken` or `onTimeout` is called once at most. */
export function waitForToken({ code = '', onToken, onTimeout = () => {}, fetcher = (...a) => fetch(...a), every = EVERY, limit = LIMIT }) {
  let over = false; let timer = null; const ends = Date.now() + limit
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('geekcalculus-sap2000')
  const stop = () => { over = true; clearTimeout(timer); channel?.close() }
  const take = token => { if (over || typeof token !== 'string' || !token) return; stop(); onToken(token) }
  if (channel) channel.onmessage = event => { if (event.data?.type === 'token' && !over) { channel.postMessage({ type: 'taken' }); take(event.data.token) } }
  async function look() {
    if (code) try { const reply = await fetcher(`${CONNECTOR}${PREFIX}/pair/${code}`, { cache: 'no-store' }); if (reply.ok) take((await reply.json()).token) } catch { /* the connector is not running yet */ }
    if (over) return
    if (Date.now() >= ends) { stop(); onTimeout() } else timer = setTimeout(look, every)
  }
  timer = setTimeout(look, every)
  return stop
}
