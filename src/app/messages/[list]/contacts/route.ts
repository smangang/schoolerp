import { today } from '@/lib/dates'
import { getSchoolName } from '@/lib/session'
import { contacts, vcards } from '@/lib/whatsapp-lists'
import { refuseFile } from '@/lib/xlsx-response'
import { readList } from '../../data'

export async function GET(_: Request, { params }: { params: Promise<{ list: string }> }) {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return refused
  const [found, school] = await Promise.all([readList((await params).list), getSchoolName()])
  const list = found && contacts(found.people)
  if (!list?.length) return new Response('There are no contacts on this list.', { status: 404 })
  const file = `${found!.name.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim()} ${today()}.vcf`
  return new Response(vcards(list, school), {
    headers: {
      'content-type': 'text/vcard; charset=utf-8', 'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="${file.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file)}`,
    },
  })
}
