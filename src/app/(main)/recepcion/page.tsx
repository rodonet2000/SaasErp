import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Plus, ClipboardList } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import { getOrdenesDelDia } from '@/actions/ordenes'
import { OrdenList } from '@/features/recepcion/components/orden-list'

export default async function RecepcionPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'recepcion' && session.role !== 'direccion') redirect('/dashboard')

  const result = await getOrdenesDelDia()
  const ordenes = result.data ?? []

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <ClipboardList className="h-7 w-7 text-brand-500" />
            <h1 className="text-2xl font-bold text-gray-900">Órdenes del Día</h1>
          </div>
          <Link
            href="/recepcion/nueva-orden"
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" />
            Nueva Orden
          </Link>
        </div>
        <OrdenList ordenes={ordenes as unknown as Parameters<typeof OrdenList>[0]['ordenes']} />
      </div>
    </div>
  )
}
