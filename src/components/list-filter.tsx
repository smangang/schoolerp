import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { address } from '@/lib/paging'
import { cn } from '@/lib/utils'

interface Choice { name: string; label: string; value: string; options: (readonly [value: string, label: string])[] }

/** Narrows a long list by words or a choice, in the address, so that it can be sent on and the pages keep it. `keep` is what else the address holds. */
export function ListFilter({ path, search, choices = [], keep = {}, className }: {
  path: string
  search?: { value: string; label: string }
  choices?: Choice[]
  keep?: Record<string, string>
  className?: string
}) {
  const used = Boolean(search?.value) || choices.some(({ value }) => value)
  return (
    <form role="search" action={path} className={cn('mb-5 flex flex-wrap items-center gap-3 print:hidden', className)}>
      {Object.entries(keep).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
      {search && <div className="min-w-56 flex-1"><Input key={search.value} name="q" type="search" defaultValue={search.value} aria-label={`Search by ${search.label}`} placeholder={search.label[0].toUpperCase() + search.label.slice(1)} maxLength={100} /></div>}
      {choices.map(({ name, label, value, options }) => (
        <Select key={`${name} ${value}`} name={name} aria-label={label} defaultValue={value} className="w-48">
          {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
        </Select>
      ))}
      <Button variant="outline">Show</Button>
      {used && <Link href={address(path, keep)} className="text-primary underline underline-offset-4">Show all</Link>}
    </form>
  )
}
