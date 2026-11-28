import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { CorteDeCaja } from '@/features/finanzas/components/corte-caja'
import type { Sucursal } from '@/shared/types/database'

export default async function CorteDeCajaPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{
    role: string; tenant_id: string; sucursal_id: string | null; full_name: string
  }>(
    'SELECT role, tenant_id, sucursal_id, full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile || profile.role === 'asesor') redirect('/dashboard')

  const isDireccion = profile.role === 'direccion'

  const sucursales: Sucursal[] = isDireccion
    ? (await pool.query<Sucursal>(
        `SELECT * FROM sucursales WHERE tenant_id=$1 AND is_active=true AND tipo='sucursal' ORDER BY nombre`,
        [profile.tenant_id]
      )).rows
    : []

  const defaultSucursalId = isDireccion
    ? sucursales?.[0]?.id ?? ''
    : profile.sucursal_id ?? ''

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Corte de Caja</h1>
        <p className="mt-1 text-sm text-gray-500">
          Control de sesión, ingresos por método de pago y cierre de caja diario
        </p>
      </div>

      <CorteDeCaja
        sucursales={sucursales}
        defaultSucursalId={defaultSucursalId}
        userFullName={profile.full_name}
      />
    </div>
  )
}
