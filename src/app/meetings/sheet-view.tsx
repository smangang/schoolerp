import { PrintButton } from '@/components/print-button'
import { formatDate } from '@/lib/dates'
import { clock } from '@/lib/exams'
import { isOver, slotTimes } from '@/lib/meetings'
import type { Meeting, Sheet } from './data'
import { FreeSlot, HoldSlot } from './slot-buttons'

/** One teacher's times, to fill beforehand and to print for the day. */
export function SheetView({ meeting, teacher, sheet }: { meeting: Meeting; teacher: string; sheet: Sheet }) {
  const over = isOver(meeting.held_on)
  // Bookings from before the times were changed cannot exist, so the slots are the whole list.
  const slots = slotTimes(meeting.starts, meeting.ends, meeting.slot_minutes)
  const booked = sheet.taken.filter(({ student }) => student).length
  return (
    <>
      <div className="mt-1 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-lg">{formatDate(meeting.held_on)}, {clock(meeting.starts)} to {clock(meeting.ends)}</p>
          {meeting.note && <p className="break-words whitespace-pre-line">{meeting.note}</p>}
          <p className="font-semibold">{booked} of {slots.length} times booked</p>
          {sheet.away && <p className="font-semibold text-wait">On leave that day, so parents cannot book.</p>}
        </div>
        <div className="print:hidden"><PrintButton /></div>
      </div>
      <ul className="divide-y rounded-lg border bg-card">
        {slots.map((slot) => {
          const row = sheet.taken.find(({ starts }) => starts === slot)
          return (
            <li key={slot} aria-label={clock(slot)} className="grid grid-cols-[5rem_1fr] gap-x-4 gap-y-1 px-4 py-3 break-inside-avoid sm:grid-cols-[6rem_1fr_auto] print:grid-cols-[6rem_1fr] print:py-1.5">
              <span className="font-semibold tabular-nums">{clock(slot)}</span>
              {!row ? <span className="text-muted-foreground">Free</span> : row.student ? (
                <span className="min-w-0">
                  <span className="font-semibold break-words">{row.student}</span>, {row.section}{row.roll_no && `, roll ${row.roll_no}`}
                  <span className="block text-muted-foreground">
                    {row.parent ?? 'Booked by the school'}{row.phone && <>, <a href={`tel:${row.phone.replace(/[^\d+]/g, '')}`} className="whitespace-nowrap text-primary underline underline-offset-4">{row.phone}</a></>}
                  </span>
                </span>
              ) : <span>Kept free</span>}
              {!over && <span className="col-start-2 sm:col-start-auto print:hidden">{row ? <FreeSlot meeting={meeting.id} teacher={teacher} slot={slot} student={row.student} /> : <HoldSlot meeting={meeting.id} teacher={teacher} slot={slot} time={clock(slot)} students={sheet.students} />}</span>}
            </li>
          )
        })}
      </ul>
    </>
  )
}
