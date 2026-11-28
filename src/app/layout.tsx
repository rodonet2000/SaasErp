import type { Metadata } from 'next'
import './globals.css'
import { APP_NAME, APP_TAGLINE } from '@/shared/lib/constants'

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE || APP_NAME,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  )
}
