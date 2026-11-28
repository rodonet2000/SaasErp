import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { PortalSidebar } from '@/features/portal-doctor/components/portal-sidebar'
import type { TierMembresia } from '@/shared/types/portal.types'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/portal-login')
  if (session.role !== 'doctor') redirect('/portal-login')

  const { rows: profileRows } = await pool.query(
    `SELECT role, is_active, doctor_id, full_name FROM profiles WHERE id = $1`,
    [session.userId]
  )
  const profile = profileRows[0]
  if (!profile || profile.role !== 'doctor' || !profile.is_active) redirect('/portal-login')

  const { rows: memRows } = await pool.query(
    `SELECT tier, status, fecha_vence FROM doctor_membresias WHERE doctor_id = $1 LIMIT 1`,
    [profile.doctor_id]
  )
  const membresia = memRows[0]
  if (!membresia || membresia.status !== 'activa') redirect('/portal-login')
  if (membresia.fecha_vence && new Date(membresia.fecha_vence) < new Date()) redirect('/portal-login')

  return (
    <div className="flex h-screen bg-gray-50">
      <PortalSidebar
        tier={membresia.tier as TierMembresia}
        doctorNombre={profile.full_name}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 lg:hidden">
          <label htmlFor="portal-mobile-sidebar" className="cursor-pointer p-2 rounded-lg hover:bg-gray-100">
            <svg className="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </label>
          <span className="text-sm font-semibold text-gray-800">Portal</span>
          <div className="w-9" />
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
