import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { ReporteVentas } from '@/features/reportes/components/reporte-ventas'
import type { Sucursal } from '@/shared/types/database'

export default async function ReporteVentasPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role === 'asesor') redirect('/dashboard')

  const { rows: profileRows } = await pool.query<{
    role: string; tenant_id: string; sucursal_id: string | null; full_name: string
  }>(
    'SELECT role, tenant_id, sucursal_id, full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0]
  if (!profile) redirect('/dashboard')

  const isDireccion = profile.role === 'direccion'

  const sucursales: Sucursal[] = isDireccion
    ? (await pool.query<Sucursal>(
        `SELECT id, nombre FROM sucursales WHERE tenant_id=$1 AND is_active=true AND tipo='sucursal' ORDER BY nombre`,
        [profile.tenant_id]
      )).rows
    : []

  let defaultSucursalId = profile.sucursal_id ?? ''
  let sucursalNombre = ''

  if (!isDireccion && profile.sucursal_id) {
    const { rows } = await pool.query<{ nombre: string }>(
      `SELECT nombre FROM sucursales WHERE id=$1`, [profile.sucursal_id]
    )
    sucursalNombre = rows[0]?.nombre ?? ''
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Reporte de Ventas</h1>
        <p className="mt-1 text-sm text-gray-500">
          Detalle de órdenes por período agrupadas por forma de pago
        </p>
      </div>

      <ReporteVentas
        sucursales={sucursales}
        defaultSucursalId={defaultSucursalId}
        sucursalNombre={sucursalNombre}
        isDireccion={isDireccion}
      />
    </div>
  )
}
