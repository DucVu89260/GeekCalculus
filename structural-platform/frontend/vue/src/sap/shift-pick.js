/**
 * Shift and a click on a tick box sets every row from the last clicked one to this one, as in a spreadsheet.
 * One picker per column. Rows are remembered by key, so sorting or filtering between two clicks does no harm.
 * A row that left the list by its own click ("picked only" is on) still marks the place where the range begins.
 */
export function shiftPicker() {
  let last = null; let before = []
  const start = (keys, to) => { const i = keys.indexOf(last); if (i >= 0) return i; const gone = before.indexOf(last); return gone >= 0 && before.length === keys.length + 1 && before.every((k, n) => n === gone || k === keys[n < gone ? n : n - 1]) ? (to < gone ? gone - 1 : gone) : -1 }
  return (keys, key, shift) => {
    const to = keys.indexOf(key); const from = shift ? start(keys, to) : -1; last = key; before = [...keys]
    return from < 0 || to < 0 ? [key] : keys.slice(Math.min(from, to), Math.max(from, to) + 1)
  }
}
