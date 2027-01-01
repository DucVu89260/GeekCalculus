/** Filled share of the ring in percent; above 1.0 (or without limit) the ring is full and marked as over. */
export function ringOf(ratio) {
  const over = ratio > 1 + 1e-9
  return { over, percent: over ? 100 : Math.round(Math.max(0, ratio || 0) * 1000) / 10 }
}
