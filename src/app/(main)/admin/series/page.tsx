import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { getSeriesAdmin } from '@/actions/series-folios'
import { SeriesTable } from '@/features/series-folios/components/series-table'
import pool from '@/shared/lib/db/pool'

export default async function AdminSeriesPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const [series, sucursalesRes] = await Promise.all([
    getSeriesAdmin(),
    pool.query(
      'SELECT id, nombre FROM sucursales WHERE tenant_id = $1 AND is_active = true ORDER BY nombre',
      [session.tenantId]
    ),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Catálogo de Series</h1>
        <p className="mt-1 text-sm text-gray-500">
          Gestiona las series de tickets y facturas por sucursal. El folio se asigna automáticamente al crear una orden o factura.
        </p>
      </div>
      <SeriesTable
        series={series}
        sucursales={sucursalesRes.rows as { id: string; nombre: string }[]}
      />
    </div>
  )
}
