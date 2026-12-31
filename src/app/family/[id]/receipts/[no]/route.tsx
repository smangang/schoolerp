import { getReceipt } from '@/app/fees/data'
import { ReceiptPdf } from '@/app/fees/receipts/[no]/pdf/receipt-pdf'
import { receiptNo } from '@/lib/fees'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSession } from '@/lib/session'
import { getSiteInfo } from '@/lib/site'

/** The parent's copy of a receipt. Row-level security returns only receipts of their own children. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; no: string }> }) {
  const { id, no } = await params
  if ((await getSession())?.role !== 'parent') return new Response('Not found', { status: 404 })
  const [receipt, school] = await Promise.all([getReceipt(no), getSiteInfo()])
  if (receipt?.students.id !== id) return new Response('Not found', { status: 404 })
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<ReceiptPdf receipt={receipt} school={school} logo={logo} parentOnly />, receiptNo(receipt.receipt_no))
}
