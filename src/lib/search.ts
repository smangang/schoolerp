/** The words as they can stand inside a PostgREST filter. */
// These characters have a meaning of their own there. An underscore stays, as it also finds itself: pay_123.
export const plainWords = (search: string): string => search.replace(/[%*,()"\\:]/g, ' ').trim()

/** A PostgREST "or" filter that looks for the words in any of the columns, or null for an empty search. */
export function searchFilter(columns: string[], search: string): string | null {
  const term = plainWords(search)
  return term ? columns.map((column) => `${column}.ilike.%${term}%`).join(',') : null
}
