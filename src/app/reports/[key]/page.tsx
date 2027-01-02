import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { showValue } from '@/lib/charts'
import { formatDate } from '@/lib/dates'
import { money } from '@/lib/fees'
import { address, one, readPage, slicePage, type Query } from '@/lib/paging'
import { asOfToday, daysOf, daysText, isReport, REPORTS, type Table } from '@/lib/reports'
import type { Cell, Kind } from '@/lib/xlsx'
import { getDays, getReport } from '../data'
import { Period } from '../period'

type Params = Promise<{ key: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { key } = await params
  return { title: isReport(key) ? REPORTS[key].title : 'Reports' }
}

const PAGE = 50
const show = (value: Cell, kind: Kind = 'text') => (value === null || value === undefined ? '' : kind === 'money' ? money(Number(value)).replace('₹-', '−₹') : kind === 'date' ? formatDate(String(value)) : typeof value === 'number' ? showValue(value, 'number') : value)

/** One table. The totals are of all its pages. */
function Rows({ table: { name, title = name, columns, rows }, id, asked, href }: { table: Table; id: string; asked: number; href: (page: number) => string }) {
  const { rows: here, page } = slicePage(rows, asked, PAGE)
  const right = (kind?: Kind) => (kind === 'money' || kind === 'number' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left')
  const total = (at: number) => rows.reduce((all, row) => all + (Number(row[at]) || 0) * 100, 0) / 100
  return (
    <section id={id} className="mt-8">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <div className="overflow-x-auto rounded-lg border bg-card" tabIndex={0} role="region" aria-label={title}>
        <table className="w-full">
          <thead><tr className="border-b">{columns.map(({ name, kind }) => <th key={name} scope="col" className={`px-4 py-2 ${right(kind)}`}>{name}</th>)}</tr></thead>
          <tbody>{here.map((row, i) => <tr key={i} className="border-b last:border-b-0">{columns.map(({ kind }, at) => <td key={at} className={`px-4 py-2 ${right(kind)}`}>{show(row[at], kind)}</td>)}</tr>)}</tbody>
          {rows.length > 1 && columns.some(({ total }) => total) && <tfoot><tr className="border-t font-bold">{columns.map((column, at) => <td key={at} className={`px-4 py-2 ${right(column.kind)}`}>{column.total ? show(Math.round(total(at) * 100) / 100, column.kind) : at ? '' : 'Total'}</td>)}</tr></tfoot>}
        </table>
      </div>
      <Pager label={`Pages of ${title}`} page={page} size={PAGE} total={rows.length} href={href} />
    </section>
  )
}

export default async function ReportPage({ params, searchParams }: { params: Params; searchParams: Promise<Query> }) {
  const [{ key }, query] = await Promise.all([params, searchParams])
  if (!isReport(key)) notFound()
  const asked = await getDays((name) => query[name])
  // Wrong days in the address do not matter where no days are chosen.
  const { from, to, problem, year } = asked.problem && asOfToday(key) ? await getDays(() => undefined) : asked
  const report = problem ? null : await getReport(key, { from, to })
  const files = `from=${from}&to=${to}&r=${key}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <p className="mb-2 print:hidden"><Link href={`/reports?from=${from}&to=${to}`} className="text-primary underline underline-offset-4">All reports</Link></p>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-bold">{REPORTS[key].title}</h1><p className="text-muted-foreground">{problem ? '' : daysText(daysOf([key], { from, to }))}</p></div>
        {report && !report.empty && <div className="flex flex-wrap gap-3 print:hidden"><a href={`/reports/pdf?${files}`} download className={buttonVariants()}>Save as PDF</a><a href={`/reports/excel?${files}`} download className={buttonVariants({ variant: 'outline' })}>Save as Excel</a></div>}
      </div>
      {!asOfToday(key) && <Period path={`/reports/${key}`} days={{ from, to }} year={year} problem={problem} />}
      {report?.empty ? <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{report.empty}</p> : report && (
        <>
          <Tiles tiles={report.figures.map(({ label, value, unit, note }) => ({ label, value: value === null ? '–' : showValue(value, unit), note }))} />
          <div className="mt-4"><ChartGrid>{report.charts.map((chart) => <ChartCard key={`${chart.title}${chart.note}`} chart={chart} none="Nothing in these days." />)}</ChartGrid></div>
          {report.tables.filter(({ rows }) => rows.length).map((table, i) => {
            const id = `table${i + 1}`, days = { from: one(query, 'from'), to: one(query, 'to') }
            return <Rows key={table.name} table={table} id={id} asked={readPage(query, id)} href={(page) => `${address(`/reports/${key}`, { ...days, [id]: page }, id)}#${id}`} />
          })}
        </>
      )}
    </main>
  )
}
