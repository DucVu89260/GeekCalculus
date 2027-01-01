/** Force books and ticked combinations shared by every connection page. They outlive the page, until the browser tab is closed or reloaded. */
import { computed, reactive, shallowRef } from 'vue'
import { joinBooks } from './force-book.js'

export const books = shallowRef([])
const kept = reactive({ LRFD: [], ASD: [] })
export const book = computed(() => (books.value.length ? joinBooks(books.value) : null))
export const addBook = one => { books.value = [...books.value.filter(b => b.filename !== one.filename), one] }
export const removeBook = name => { books.value = books.value.filter(b => b.filename !== name) }
/** A load case is not a factored combination. An unknown case type stays usable. */
export const usable = c => c.combination !== false
export const pickedOf = method => { const names = new Set((book.value?.combos ?? []).filter(usable).map(c => c.name)); return kept[method].filter(n => names.has(n)) }
export const pick = (method, names) => { kept[method] = names }
export const ENVELOPE_NOTE = ['Đang dùng tổ hợp bao (Max/Min): đây chỉ là cách tạm dùng, vì các giá trị bao không xảy ra đồng thời. Module ghép các giá trị biên của N, V, M theo tổ hợp bất lợi, thiên về an toàn, và ghi [Env …] vào tên tổ hợp. Cách chuẩn là chọn các tổ hợp đơn lẻ.', 'Envelope combinations (Max/Min) are in use. This is a stopgap, because the limits of an envelope do not act together: the limits of N, V and M are combined in the unfavourable sense, which is conservative, and the case names carry [Env …]. The proper basis is the single combinations.']
