import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { OrdenForm } from '@/features/recepcion/components/orden-form'

export default async function NuevaOrdenPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'recepcion' && session.role !== 'direccion') redirect('/dashboard')

  // null => dirección viendo "todas las sucursales" (sin cookie activa): no filtrar estudios
  const sucursalId = await getEffectiveSucursalId(session)

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <Link
            href="/recepcion"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a órdenes
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Nueva Orden</h1>
          <p className="mt-1 text-sm text-gray-500">
            Complete los datos para registrar una nueva orden de estudios
          </p>
        </div>
        <OrdenForm sucursalId={sucursalId} />
      </div>
    </div>
  )
}
