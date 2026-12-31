/** A PostgREST "or" filter that looks for the words in any of the columns, or null for an empty search. */
export function searchFilter(columns: string[], search: string): string | null {
  // These characters have a meaning of their own inside the filter.
  const term = search.replace(/[%_*,()"\\:]/g, ' ').trim()
  return term ? columns.map((column) => `${column}.ilike.%${term}%`).join(',') : null
}
