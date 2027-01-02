import { today } from '@/lib/dates'
import { readDays } from '@/lib/day-range'
import { MODE_LABEL, receiptNo } from '@/lib/fees'
import { refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { getCollection, pickReceipts, readReceiptFilters } from '../data'

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return refused
  const params = new URL(request.url).searchParams
  const { from, to, problem } = readDays((key) => params.get(key), today())
  if (problem) return new Response(problem, { status: 400 })
  const { receipts: all, fees } = await getCollection(from, to)
  const filters = readReceiptFilters(Object.fromEntries(params)), receipts = pickReceipts(all, filters)
  return xlsxResponse(`Fee collection ${from === to ? from : `${from} to ${to}`}`, [{
    name: 'Receipts',
    columns: [
      { name: 'Receipt', width: 11 }, { name: 'When', kind: 'time' }, { name: 'Name', width: 30 }, { name: 'Class', width: 14 }, { name: 'Paid by', width: 15 }, { name: 'Reference', width: 24 }, { name: 'Taken by', width: 22 },
      { name: 'Amount (₹)', kind: 'money', total: true }, { name: 'Cancelled (₹)', kind: 'money', total: true },
    ],
    rows: receipts.map((row) => [receiptNo(row.receipt_no), row.paid_at, row.student, row.class_name, MODE_LABEL[row.mode], row.reference, row.collected_by ?? 'The portal', row.cancelled ? null : row.total, row.cancelled ? row.total : null]),
  }, ...(filters.q || filters.mode ? [] : [{
    // Of everything taken, so it would not agree with a part of the receipts.
    name: 'What it was for',
    columns: [{ name: 'Fee', width: 30 }, { name: 'Amount (₹)', kind: 'money' as const, total: true }],
    rows: fees.map(({ title, total }) => [title, total]),
  }])])
}
