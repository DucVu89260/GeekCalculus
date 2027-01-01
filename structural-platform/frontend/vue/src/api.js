import { demoRequest } from './demo-api'
export const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
let csrfToken = null
export function clearSessionToken() { csrfToken = null }
export async function request(path, options = {}, retried = false) {
  if (demoMode) {
    try { const payload = await demoRequest(path, options); announce(path, options.method); return payload } catch (error) {
      if (error.status === 401) window.dispatchEvent(new Event('geekcalculus-session-expired'))
      throw error
    }
  }
  const method = options.method || 'GET'
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !csrfToken) {
    const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error('Cannot initialize session')
    csrfToken = (await response.json()).csrf_token
  }
  // Let the browser provide the multipart boundary when uploading a private PDF.
  const multipart = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = { Accept: 'application/json', ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}), ...(!['GET', 'HEAD', 'OPTIONS'].includes(method) ? { 'X-CSRF-TOKEN': csrfToken } : {}), ...options.headers }
  const response = await fetch(path, { ...options, credentials: 'same-origin', headers })
  const payload = await response.json().catch(() => ({}))
  if (payload.csrf_token) csrfToken = payload.csrf_token
  if (!response.ok) {
    if ([419, 401].includes(response.status)) csrfToken = null
    // 419: the token expired and the server did not run the request. Get a new token and retry once.
    if (response.status === 419 && !retried) return request(path, options, true)
    const error = new Error(payload.message || `HTTP ${response.status}`)
    error.status = response.status; error.code = payload.code; error.errors = payload.errors || {}; error.data = payload.data
    if (response.status === 401) window.dispatchEvent(new Event('geekcalculus-session-expired'))
    throw error
  }
  announce(path, method)
  return payload
}
// The calculators read grades from the material library: App.vue loads it again after a change.
function announce(path, method = 'GET') {
  if (method !== 'GET' && /^\/api\/(materials|library\/import)/.test(path)) window.dispatchEvent(new Event('geekcalculus-materials-changed'))
}
