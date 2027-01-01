/** Large payloads travel and rest as gzip: a report of a whole item is mostly repeated words. */
const PLAIN = 100_000; const MOST = 80 * 1024 * 1024
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
const toText = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s) }

export async function packPayload(payload) {
  const text = JSON.stringify(payload); if (text.length < PLAIN) return payload
  return { gzip: toText(await through(new TextEncoder().encode(text), new CompressionStream('gzip'))) }
}
/** The payload again. A file of someone else can hold anything, so the unpacked size is limited. */
export async function unpackPayload(payload) {
  if (typeof payload?.gzip !== 'string') return payload
  const bytes = Uint8Array.from(atob(payload.gzip), c => c.charCodeAt(0)); let size = 0
  const limit = new TransformStream({ transform(chunk, out) { size += chunk.length; if (size > MOST) throw Error('The stored result is too large.'); out.enqueue(chunk) } })
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(limit)).text())
}
