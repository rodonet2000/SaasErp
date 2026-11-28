import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { DoctoresListView } from '@/features/crm-doctores/components/doctores-list-view'

export default async function DoctoresPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query<{ role: string }>(
    'SELECT role FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!profile) redirect('/login')
  // recepcion y administracion pueden ver y editar doctores

  return <DoctoresListView userRole={profile.role} />
}
