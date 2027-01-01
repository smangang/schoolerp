import { getDues, getMoney } from '@/app/reports/data'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { monthsBack } from '@/lib/expenses'
import { money } from '@/lib/fees'
import { agesChart, duesChart, headsChart, modesChart, moneyChart, spendingChart } from '@/lib/reports'
import { createClient } from '@/lib/supabase/server'
import { count } from '@/lib/today'
import { MONTHS, MONTHS_NOTE, moneyTiles } from './money'
import { ComingDays, getComing, Page, Part, Waiting, type Task } from './parts'

export async function AccountantDashboard({ now }: { now: string }) {
  const supabase = await createClient()
  const number = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true })
  const [applications, refunds, recent, day, dues, coming] = await Promise.all([
    number('admissions').eq('status', 'Inquiry'), number('online_payment_list').gt('to_refund', 0),
    getMoney({ from: monthsBack(MONTHS, now), to: now }), getMoney({ from: now, to: now }), getDues(), getComing(now),
  ])
  const error = applications.error ?? refunds.error
  if (error) throw new Error(`Reading the dashboard failed: ${error.message}`)
  const waiting: Task[] = []
  if (refunds.count) waiting.push({ text: `${count(refunds.count, 'online payment')} with money to give back`, href: '/fees/online', link: 'Open Online payments' })
  if (applications.count) waiting.push({ text: count(applications.count, 'new admission application'), href: '/admin/admissions?status=Inquiry', link: 'Open Admissions' })
  return (
    <Page now={now}>
      <Tiles tiles={[{ label: 'Taken today', value: money(day.months[0]?.fees ?? 0), note: count(day.receipts, 'receipt'), href: `/fees/collection?from=${now}&to=${now}` }, ...moneyTiles({ now, recent, day, dues })]} />
      <Waiting tasks={waiting} />
      <Part id="charts" title="Money at a glance">
        <ChartGrid>
          <ChartCard chart={moneyChart(recent.months)} href="/reports/money" more="Report" />
          <ChartCard chart={{ ...modesChart(recent.modes), note: MONTHS_NOTE }} href="/fees/collection" more="Collection" none="No fees were taken." />
          <ChartCard chart={duesChart(dues.classes)} href="/reports/dues" more="Report" none="Nobody owes any fees." />
          <ChartCard chart={{ ...agesChart(dues.ages), note: 'All unpaid bills today' }} href="/fees/reminders" more="Reminders" none="Nobody owes any fees." />
          <ChartCard chart={{ ...headsChart(recent.heads), note: MONTHS_NOTE }} none="No fees were taken." />
          <ChartCard chart={{ ...spendingChart(recent.categories), note: MONTHS_NOTE }} href="/fees/expenses" more="Expenses" none="No expenses were entered." />
        </ChartGrid>
      </Part>
      <ComingDays coming={coming} now={now} />
    </Page>
  )
}
