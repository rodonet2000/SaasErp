import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import pool from '@/shared/lib/db/pool'
import { ReportesTabs } from '@/features/reportes/components/reportes-tabs'
import type { Sucursal } from '@/shared/types/database'

export default async function ReportesPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion' && session.role !== 'asesor') redirect('/dashboard')

  const effectiveSucursalId = await getEffectiveSucursalId(session)

  const { rows: sucursales } = await pool.query<Sucursal>(
    `SELECT id, nombre FROM sucursales
     WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal'
     ORDER BY nombre`,
    [session.tenantId]
  )

  // Asesor ve todas las sucursales sin filtro predeterminado
  const defaultSucursalId =
    session.role === 'asesor' ? '' : (effectiveSucursalId ?? sucursales[0]?.id ?? '')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reportes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Análisis de servicios, doctores por zona, fidelización y riesgo — exportables a Excel.
        </p>
      </div>

      <ReportesTabs
        sucursales={sucursales}
        defaultSucursalId={defaultSucursalId}
        userRole={session.role}
      />
    </div>
  )
}
