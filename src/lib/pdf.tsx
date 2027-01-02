import 'server-only'
import path from 'node:path'
import { Font, Image, renderToBuffer, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from './supabase/server'
import { NAME_FONTS } from './certificate-design'
import type { SiteInfo } from './site'

const font = (name: string) => path.join(process.cwd(), 'public', 'fonts', `anek-latin-${name}.ttf`)
Font.register({ family: 'Anek Latin', fonts: [{ src: font('regular') }, { src: font('bold'), fontWeight: 700 }] })
for (const { name, file } of Object.values(NAME_FONTS)) if (file) Font.register({ family: name, src: path.join(process.cwd(), 'public', 'fonts', `${file}.ttf`) })
// Names are never split over two lines with a hyphen.
Font.registerHyphenationCallback((word) => [word])

export const INK = '#14203f'
export const COBALT = '#1d3c8f'
export const RULE = '#8391b3'
export const RED = '#a8261d'

export interface PdfImage { data: Buffer; format: 'jpg' | 'png' }

/** A stored photo for a PDF, or null when it is missing or of a type PDFs cannot hold. */
export async function readImage(bucket: 'students' | 'school-assets' | 'signatures', file: string | null, client?: SupabaseClient): Promise<PdfImage | null> {
  const format = file?.split('.').pop()
  if (!file || (format !== 'jpg' && format !== 'png')) return null
  const { data, error } = await (client ?? await createClient()).storage.from(bucket).download(file)
  if (error) {
    console.error('Reading a photo for a PDF failed:', error.message)
    return null
  }
  return { data: Buffer.from(await data.arrayBuffer()), format }
}

const PHOTOS_AT_ONCE = 6

/** Adds each student's photo, a few at a time so that a whole section does not flood the file store. */
export async function readPhotos<T extends { photo_path: string | null }>(rows: T[]): Promise<(T & { photo: PdfImage | null })[]> {
  const done: (T & { photo: PdfImage | null })[] = []
  for (let i = 0; i < rows.length; i += PHOTOS_AT_ONCE) {
    done.push(...await Promise.all(rows.slice(i, i + PHOTOS_AT_ONCE).map(async (row) => ({ ...row, photo: await readImage('students', row.photo_path) }))))
  }
  return done
}

/** Opens in the browser, or is saved as a file straight away. */
export async function pdfResponse(document: Parameters<typeof renderToBuffer>[0], name: string, save = false) {
  return new Response(new Uint8Array(await renderToBuffer(document)), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `${save ? 'attachment' : 'inline'}; filename="${name.replace(/[^\w-]/g, '-')}.pdf"`, 'cache-control': 'private, no-store' },
  })
}

const s = StyleSheet.create({ head: { flexDirection: 'row', gap: 10, flexShrink: 1 }, school: { fontSize: 16, fontWeight: 700 } })

/** The school's logo, name and address, for the top of a page. */
export function SchoolHead({ school, logo }: { school: SiteInfo; logo: PdfImage | null }) {
  return (
    <View style={s.head}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
      {logo && <Image src={logo} style={{ width: 44, height: 44, objectFit: 'contain' }} />}
      <View style={{ flexShrink: 1 }}>
        <Text style={s.school}>{school.school_name}</Text>
        {school.contact_address && <Text>{school.contact_address.replace(/,?\s*\n\s*/g, ', ')}</Text>}
        {school.contact_phone && <Text>{school.contact_phone}</Text>}
      </View>
    </View>
  )
}
