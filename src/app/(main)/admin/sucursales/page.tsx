import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { SucursalTable } from '@/features/admin/components/sucursal-table'
import { listEmisores } from '@/actions/emisores'
import type { Sucursal } from '@/shared/types/database'

export default async function SucursalesPage() {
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

  const [{ rows: sucursales }, emisores] = await Promise.all([
    pool.query<Sucursal>(
      'SELECT * FROM sucursales WHERE tenant_id = $1 ORDER BY nombre',
      [profile.tenant_id]
    ),
    listEmisores(),
  ])

  return (
    <div className="min-h-screen p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Sucursales</h1>
        <p className="mt-1 text-sm text-gray-500">
          Administra las sucursales de tu organización
        </p>
      </div>

      <SucursalTable sucursales={sucursales ?? []} emisores={emisores} />
    </div>
  )
}
