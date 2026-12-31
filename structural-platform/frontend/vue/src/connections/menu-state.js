// Where the user was in the steel menu (tab and connection group), kept for the browser tab so that
// going back from a connection page lands on the connection list again.
const KEY = 'geekcalculus-steel-menu'
export function readMenu() { try { return JSON.parse(sessionStorage.getItem(KEY)) ?? {} } catch { return {} } }
export function saveMenu(change) { try { sessionStorage.setItem(KEY, JSON.stringify({ ...readMenu(), ...change })) } catch { /* storage may be unavailable */ } }
