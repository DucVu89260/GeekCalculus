/**
 * AISC 360-10 §J10.2 — web local yielding under a concentrated force.
 * Units: MPa, mm, kN. Caller supplies the required force from the
 * matching ASD or LRFD load combination. This function does not factor loads.
 * 
 * Application: single concentrated force or each component of a pair;
 * not a complete crane runway or member capacity check.
 */
export function webLocalYieldingJ102({ fywMpa, twMm, kMm, bearingMm, depthMm, endDistanceMm, requiredKn, method }) {
  const values = { fywMpa, twMm, kMm, bearingMm, depthMm, endDistanceMm, requiredKn }
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new RangeError(name + ' must be finite and nonnegative')
  }
  if (fywMpa <= 0 || twMm <= 0 || kMm <= 0 || depthMm <= 0 || bearingMm <= 0) throw new RangeError('Positive material and geometry values required')
  if (method !== 'ASD' && method !== 'LRFD') throw new RangeError('method must be ASD or LRFD')
  const interior = endDistanceMm > depthMm
  if (!interior && bearingMm < kMm) throw new RangeError('For end beam reactions, bearing length lb must be at least k')
  const coefficient = interior ? 5 : 2.5
  const equation = interior ? 'J10-2' : 'J10-3'
  const nominalKn = fywMpa * twMm * (coefficient * kMm + bearingMm) / 1000
  const phi = 1
  const omega = 1.5
  const availableKn = method === 'LRFD' ? phi * nominalKn : nominalKn / omega
  return { nominalKn, availableKn, utilization: requiredKn / availableKn, phi, omega, equation, method, scope: 'WEB_LOCAL_YIELDING_ONLY' }
}
