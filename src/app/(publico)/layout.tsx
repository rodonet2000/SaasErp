import Image from 'next/image'
import { APP_NAME, APP_LEGAL_NAME, APP_LOGO } from '@/shared/lib/constants'

export default function PublicoLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-gray-100">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-6 py-4">
          <Image src={APP_LOGO} alt={APP_NAME} width={40} height={40} className="h-10 w-10" />
          <div>
            <p className="text-sm font-bold text-gray-900">{APP_LEGAL_NAME}</p>
            <p className="text-xs text-gray-500">Portal de Facturación</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {children}
      </main>
    </div>
  )
}
