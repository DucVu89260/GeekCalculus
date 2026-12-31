/** Opens a saved connection project in its calculator page and brings the user back to the SAP2000 workspace. */
const KEY = 'geekcalculus-open-connection'
export function askOpen(name) { try { sessionStorage.setItem(KEY, name) } catch { /* the project can still be opened from the list */ } }
export function takeOpen() { try { const name = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return name } catch { return null } }
export const WORKSPACE = 'steel/sap2000-design'
