import { buttonVariants } from '@/components/ui/button'

/** Downloads what the screen shows, with the same filters. */
export function ExcelLink({ href, filters = {} }: { href: string; filters?: Record<string, string> }) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()
  return <a href={query ? `${href}?${query}` : href} download className={`${buttonVariants({ variant: 'outline' })} print:hidden`}>Save as Excel</a>
}
