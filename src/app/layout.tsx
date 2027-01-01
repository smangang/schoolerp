import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { themeCss } from '@/lib/theme'
import { getMode, getSchoolColors } from '@/lib/theme-data'
import './globals.css'

const anek = localFont({
  src: '../../public/fonts/anek-latin.woff2',
  variable: '--font-anek',
  weight: '100 800',
  declarations: [{ prop: 'font-stretch', value: '75% 125%' }],
})

export const metadata: Metadata = { title: 'School ERP' }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [mode, { palette }] = await Promise.all([getMode(), getSchoolColors()])
  return (
    <html lang="en" className={anek.variable} data-mode={mode}>
      <head><style dangerouslySetInnerHTML={{ __html: themeCss(palette) }} /></head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
