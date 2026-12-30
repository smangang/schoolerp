import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'

const anek = localFont({
  src: '../../public/fonts/anek-latin.woff2',
  variable: '--font-anek',
  weight: '100 800',
  declarations: [{ prop: 'font-stretch', value: '75% 125%' }],
})

export const metadata: Metadata = { title: 'School ERP' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
