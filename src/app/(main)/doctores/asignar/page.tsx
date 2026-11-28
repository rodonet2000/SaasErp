import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { AsignacionMasiva } from '@/features/crm-doctores/components/asignacion-masiva'

export default async function AsignarPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query<{ role: string }>(
    'SELECT role FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!profile) redirect('/login')
  if (profile.role !== 'direccion') redirect('/dashboard')

  return <AsignacionMasiva />
}
