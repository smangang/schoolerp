import { Pager } from '@/components/pager'
import { formatDate } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { describeDays, describeSpan, KIND_LABEL, leaveDays, type LeaveStatus } from '@/lib/leave'
import { address, slicePage } from '@/lib/paging'
import { createClient } from '@/lib/supabase/server'
import { getYear, LEAVE, type Leave } from './data'
import { LeaveForm, Withdraw } from './leave-forms'

const STATUS: Record<LeaveStatus, { label: string; tone: string }> = {
  Pending: { label: 'Waiting for an answer', tone: 'text-wait' },
  Approved: { label: 'Approved', tone: 'text-open' },
  Declined: { label: 'Declined', tone: 'text-destructive' },
  Withdrawn: { label: 'Withdrawn', tone: 'text-muted-foreground' },
}

const PAGE = 20

export async function MyLeave({ staff, now, page: asked }: { staff: string; now: string; page: number }) {
  const [{ data, error }, year, holidays] = await Promise.all([
    (await createClient()).from('staff_leave').select(LEAVE).eq('staff_id', staff).order('starts', { ascending: false }).order('created_at', { ascending: false }).returns<Leave[]>(),
    getYear(now),
    getHolidays(),
  ])
  if (error) throw new Error(`Reading leave failed: ${error.message}`)
  const taken = data.filter(({ status }) => status === 'Approved').reduce((days, row) => days + leaveDays(row, year.start_date, year.end_date, holidays), 0)
  const { rows, page } = slicePage(data, asked, PAGE)
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold">Leave</h1>
      <LeaveForm />
      <section aria-labelledby="asked" className="mt-10">
        <h2 id="asked" className="text-xl font-bold">Your requests</h2>
        <p className="mb-3 text-muted-foreground">Approved in {year.name}: {taken ? describeDays(taken) : 'none'}. Sundays and holidays do not count.</p>
        {data.length > 0 && (
          <ul className="space-y-4">
            {rows.map((row) => (
              <li key={row.id} className="rounded-lg border bg-card px-5 py-4">
                <p className="flex flex-wrap justify-between gap-x-6"><span className="text-lg font-semibold">{describeSpan(row)}</span><span className={`font-semibold ${STATUS[row.status].tone}`}>{STATUS[row.status].label}</span></p>
                <p>{KIND_LABEL[row.kind]}, {describeDays(leaveDays(row, undefined, undefined, holidays))}</p>
                <p className="break-words whitespace-pre-line text-muted-foreground">{row.reason}</p>
                {row.reply && <p className="mt-2 border-l-4 border-primary pl-3 break-words whitespace-pre-line">{row.reply}</p>}
                <p className="mt-2 text-muted-foreground">Asked on {formatDate(row.created_at)}</p>
                {(row.status === 'Pending' || (row.status === 'Approved' && row.starts > now)) && <Withdraw id={row.id} />}
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} size={PAGE} total={data.length} href={(to) => `${address('/leave', { page: to })}#asked`} />
      </section>
    </>
  )
}
