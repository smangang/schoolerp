/** What Next.js hands a page as the part of the address after the question mark. */
export type Query = Record<string, string | string[] | undefined>

/** One value of the address as text, or empty. */
export const one = (query: Query, key: string): string => (typeof query[key] === 'string' ? (query[key] as string) : '')

/** The search words of the address. */
export const searchOf = (query: Query, key = 'q'): string => one(query, key).trim().slice(0, 100)

/** The page asked for. Anything that is not a page number is the first page. */
export const readPage = (query: Query, key = 'page'): number => (/^[1-9]\d{0,3}$/.test(one(query, key)) ? Number(one(query, key)) : 1)

/** The first and last row of a page, as the database counts them. */
export const span = (page: number, size: number): [number, number] => [(page - 1) * size, page * size - 1]

/** One page of a list that is already here. A page after the last one shows the last one. */
export function slicePage<T>(all: T[], asked: number, size: number): { rows: T[]; page: number } {
  const page = Math.min(asked, Math.max(1, Math.ceil(all.length / size)))
  return { rows: all.slice((page - 1) * size, page * size), page }
}

/** The page numbers to offer: the ends and the neighbours. Null is a gap. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return near.flatMap((n, i) => {
    const gap = n - (near[i - 1] ?? 0)
    // A gap of one page is shown as that page.
    return gap === 2 ? [n - 1, n] : gap > 2 ? [null, n] : [n]
  })
}

/** An address with its filters. Empty ones and the first page are left out. */
export function address(path: string, values: Record<string, string | number | null | undefined>, first = 'page'): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value && !(key === first && value === 1)) params.set(key, String(value))
  return params.size ? `${path}?${params}` : path
}

/** True when every word of the search is in one of the texts. */
export function matches(search: string, ...texts: (string | null | undefined)[]): boolean {
  const all = texts.filter(Boolean).join(' ').toLowerCase()
  return search.toLowerCase().split(/\s+/).every((word) => all.includes(word))
}
