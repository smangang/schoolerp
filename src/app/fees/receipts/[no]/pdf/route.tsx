import { renderToBuffer } from '@react-pdf/renderer'
import { receiptNo } from '@/lib/fees'
import { getSiteInfo } from '@/lib/site'
import { getReceipt } from '../../../data'
import { ReceiptPdf } from './receipt-pdf'

/** The middleware lets only the office in, and row-level security decides the rest. */
export async function GET(_: Request, { params }: { params: Promise<{ no: string }> }) {
  const [receipt, school] = await Promise.all([getReceipt((await params).no), getSiteInfo()])
  if (!receipt) return new Response('Not found', { status: 404 })
  const pdf = await renderToBuffer(<ReceiptPdf receipt={receipt} school={school} />)
  return new Response(new Uint8Array(pdf), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${receiptNo(receipt.receipt_no)}.pdf"`, 'cache-control': 'private, no-store' },
  })
}
