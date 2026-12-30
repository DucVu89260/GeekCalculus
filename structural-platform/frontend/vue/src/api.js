import { demoRequest } from './demo-api'
import { localizeServerError } from './server-messages'
export const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
let csrfToken = null
const currentLocale = () => localStorage.getItem('geekcalculus-locale') === 'en' ? 'en' : 'vi'
export function clearSessionToken() { csrfToken = null }
export async function request(path, options = {}, retried = false) {
  if (demoMode) {
    try { return await demoRequest(path, options) } catch (error) {
      if (error.status === 401) window.dispatchEvent(new Event('geekcalculus-session-expired'))
      throw localizeServerError(error, currentLocale())
    }
  }
  const method = options.method || 'GET'
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !csrfToken) {
    const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    if (!response.ok) throw localizeServerError(new Error('Cannot initialize session'), currentLocale())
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
    throw localizeServerError(error, currentLocale())
  }
  return payload
}
