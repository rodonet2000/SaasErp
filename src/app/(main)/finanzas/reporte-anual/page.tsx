import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { ReporteAnual } from '@/features/finanzas/components/reporte-anual'
import type { Sucursal } from '@/shared/types/database'

export default async function ReporteAnualPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile || profile.role !== 'direccion') {
    redirect('/dashboard')
  }

  const { rows: sucursales } = await pool.query<Sucursal>(
    `SELECT * FROM sucursales
     WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal'
     ORDER BY nombre`,
    [profile.tenant_id]
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Reporte Anual</h1>
        <p className="mt-1 text-sm text-gray-500">
          Ingresos mensuales vs metas por sucursal
        </p>
      </div>

      <ReporteAnual
        sucursales={sucursales ?? []}
        defaultSucursalId={sucursales?.[0]?.id}
        isDireccion
      />
    </div>
  )
}
