import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'
import { BLOCKED, contacts, showNumber } from '@/lib/whatsapp-lists'
import { readList } from '../data'
import { NoticeForm } from '../notice-form'
import { SetupNote } from '../setup-note'

export const metadata: Metadata = { title: 'WhatsApp list' }

export default async function ListPage({ params }: { params: Promise<{ list: string }> }) {
  const { list } = await params
  const [found, session, school] = await Promise.all([readList(list), getSession(), getSchoolName()])
  if (!found) notFound()
  const { name, people, ready, online } = found, numbers = contacts(people).length, left = people.filter(({ blocked }) => blocked)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/messages" className="text-primary underline underline-offset-4">WhatsApp lists</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{name}</h1>
      <p className="mb-6 text-muted-foreground">{people.length} on the list, {numbers} {numbers === 1 ? 'number' : 'different numbers'}{left.length > 0 && `, ${left.length} without messages`}</p>
      <SetupNote ready={ready} online={online} admin={session?.role === 'super_admin'} />
      <div className="grid items-start gap-x-10 gap-y-10 md:grid-cols-2">
        <div className="space-y-10">
          {ready && numbers > 0 && <section aria-labelledby="write"><h2 id="write" className="mb-3 text-xl font-bold">Send a notice</h2><NoticeForm list={list} name={name} numbers={numbers} school={school} /></section>}
          <section aria-labelledby="phone" className="space-y-3">
            <h2 id="phone" className="text-xl font-bold">Use it in the WhatsApp app</h2>
            {numbers ? (
              <>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Save the contacts and open the file on the school’s phone.</li>
                  <li>In WhatsApp, make a new broadcast list or group and search for the class or for “staff” to tick them.</li>
                </ol>
                <p className="text-muted-foreground">A broadcast reaches only people who have saved the school’s number, and one list holds up to 256. In a group everybody sees the numbers of the others. Save the contacts again when people join or leave.</p>
                <a href={`/messages/${list}/contacts`} download className={buttonVariants({ variant: 'outline' })}>Save {numbers === 1 ? '1 contact' : `${numbers} contacts`}</a>
              </>
            ) : <p className="text-muted-foreground">Nobody on this list can be written to yet.</p>}
          </section>
        </div>
        <section aria-labelledby="people">
          <h2 id="people" className="mb-3 text-xl font-bold">On this list</h2>
          {people.length ? (
            <ul className="max-h-[40rem] divide-y overflow-y-auto rounded-lg border bg-card" tabIndex={0} aria-labelledby="people">
              {[...left, ...people.filter(({ blocked }) => !blocked)].map((person, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-x-6 px-4 py-2.5">
                  <span className="min-w-0 break-words"><span className="font-semibold">{person.name}</span> <span className="text-muted-foreground">{person.detail}</span></span>
                  {person.blocked ? <span className="text-wait">{BLOCKED[person.blocked]}</span> : <span className="tabular-nums">{showNumber(person.number!)}</span>}
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody yet.</p>}
          <p className="mt-3 text-muted-foreground">Students are reached at the number of their parents. Numbers come from the student and staff records, where messages can also be turned off for a person.</p>
        </section>
      </div>
    </main>
  )
}
