import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import { EmisorForm } from '@/features/admin/components/emisor-form'

export default async function NuevoEmisorPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/emisores" className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <ArrowLeft className="h-4 w-4" /> Volver a emisores
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Nuevo Emisor Fiscal</h1>
        <p className="mt-1 text-sm text-gray-500">
          Después de crearlo podrás subir su CSD, configurar su paquete de timbres y asignarlo a una sucursal.
        </p>
      </div>

      <EmisorForm />
    </div>
  )
}
