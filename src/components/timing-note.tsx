import { today } from '@/lib/dates'
import { getTimings } from '@/lib/timing-data'
import { hoursOf, startOf, timingAfter, timingOn } from '@/lib/timings'

/** Which school timings a timetable shows, and when the next ones start. */
export async function TimingNote() {
  const timings = await getTimings(), now = timingOn(timings, today()), next = timingAfter(timings, today())
  return now && (
    <p className="mb-5 text-muted-foreground print:mb-2 print:text-[9pt]">
      School timings: {now.name}, {hoursOf(now)}.{next && ` ${next.name} starts on ${startOf(next)}.`}
    </p>
  )
}
