import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { TotalesDia } from '@/features/reportes/components/totales-dia'

interface SucursalOption {
  id: string
  nombre: string
}

export default async function TotalesDiaPage() {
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

  const { rows: sucursales } = await pool.query<SucursalOption>(
    `SELECT id, nombre FROM sucursales
     WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal'
     ORDER BY nombre`,
    [profile.tenant_id]
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Totales por Día</h1>
        <p className="mt-1 text-sm text-gray-500">
          Resumen diario de ventas y estudios del mes
        </p>
      </div>

      <TotalesDia sucursales={sucursales ?? []} />
    </div>
  )
}
