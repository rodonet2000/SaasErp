import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { ConveniosAdmin } from '@/features/admin/components/convenios-admin'

export default async function ConveniosPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null
  if (!profile || profile.role !== 'direccion') redirect('/dashboard')

  const { rows } = await pool.query(
    `SELECT id, nombre, descuento_porcentaje
     FROM convenios
     WHERE tenant_id = $1 AND is_active = true
     ORDER BY nombre ASC`,
    [profile.tenant_id]
  )

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Convenios</h1>
          <p className="mt-1 text-sm text-gray-500">
            Define los convenios de descuento que se pueden aplicar al cobrar una orden de servicio.
          </p>
        </div>
        <ConveniosAdmin initial={rows} />
      </div>
    </div>
  )
}
