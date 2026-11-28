import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { ReporteVentasDoctor } from '@/features/reportes/components/reporte-ventas-doctor'
import type { Sucursal } from '@/shared/types/database'

export default async function ReporteVentasDoctorPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion' && session.role !== 'asesor' && session.role !== 'coordinador') redirect('/dashboard')

  const { rows: sucursales } = await pool.query<Sucursal>(
    `SELECT id, nombre FROM sucursales
     WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal' ORDER BY nombre`,
    [session.tenantId]
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reporte de Ventas por Doctor</h1>
        <p className="mt-1 text-sm text-gray-500">
          Detalle de servicios realizados por doctor en el período. Exportable a Excel.
        </p>
      </div>
      <ReporteVentasDoctor sucursales={sucursales} userRole={session.role} />
    </div>
  )
}
