import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { getDoctorWithMetrics } from '@/actions/doctores'
import { DoctorProfile } from '@/features/crm-doctores/components/doctor-profile'
import type { DoctorConMetricas } from '@/shared/types/database'

interface DoctorDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function DoctorDetailPage({ params }: DoctorDetailPageProps) {
  const { id } = await params
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query<{ role: string }>(
    'SELECT role FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!profile) redirect('/login')
  if (profile.role === 'recepcion') redirect('/dashboard')

  const doctor = await getDoctorWithMetrics(id)
  if (!doctor) redirect('/doctores')

  return (
    <DoctorProfile
      doctor={doctor as DoctorConMetricas}
      userRole={profile.role}
    />
  )
}
