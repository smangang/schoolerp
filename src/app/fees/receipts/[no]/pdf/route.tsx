import { receiptNo } from '@/lib/fees'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { getReceipt } from '../../../data'
import { ReceiptPdf } from './receipt-pdf'

/** The middleware lets only the office in, and row-level security decides the rest. */
export async function GET(_: Request, { params }: { params: Promise<{ no: string }> }) {
  const [receipt, school] = await Promise.all([getReceipt((await params).no), getSiteInfo()])
  if (!receipt) return new Response('Not found', { status: 404 })
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<ReceiptPdf receipt={receipt} school={school} logo={logo} />, receiptNo(receipt.receipt_no))
}
