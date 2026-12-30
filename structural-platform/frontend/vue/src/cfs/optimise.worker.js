/** Runs the search for the lightest arrangement away from the page: receives searchArguments, posts progress and the result. */
import { searchLightest } from './beam-form.js'

self.onmessage = ({ data }) => {
  try {
    const search = searchLightest(data)
    let step = search.next()
    let last = 0
    while (!step.done) {
      const now = performance.now()
      if (now - last > 200) { last = now; self.postMessage({ kind: 'progress', ...step.value }) }
      step = search.next()
    }
    self.postMessage({ kind: 'done', result: step.value })
  } catch (error) { self.postMessage({ kind: 'error', reason: error.message }) }
}
