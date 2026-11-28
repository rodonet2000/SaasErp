import { APP_NAME, APP_TAGLINE } from '@/shared/lib/constants'
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen">
      {/* Left panel — brand */}
      <div className="hidden w-2/5 bg-gradient-to-b from-brand-600 to-brand-900 lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-12">
        <h1 className="text-4xl font-bold text-white">{APP_NAME}</h1>
        {APP_TAGLINE && (
          <p className="mt-4 text-center text-lg text-brand-200">{APP_TAGLINE}</p>
        )}
      </div>

      {/* Right panel — form */}
      <div className="flex w-full flex-1 items-center justify-center bg-white px-6 py-12 lg:w-3/5">
        {children}
      </div>
    </div>
  )
}
