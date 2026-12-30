import { request, demoMode } from './api'

export async function seismicRequest(path, body) {
  if (demoMode) return (await import('./seismic-local.js')).localSeismicRequest(path, body)
  return (await request(`/api/v1/seismic${path}`, body === undefined ? {} : { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) })).data
}

export { bridgeRequest, bridgeField } from './seismic-bridge.mjs'
