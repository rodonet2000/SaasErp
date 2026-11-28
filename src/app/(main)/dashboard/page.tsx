import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { DashboardDireccion } from '@/features/dashboard/components/dashboard-direccion'
import { DashboardAsesor } from '@/features/dashboard/components/dashboard-asesor'
import { DashboardRecepcion } from '@/features/dashboard/components/dashboard-recepcion'
import type { Profile, Sucursal, UserRole } from '@/shared/types/database'

export default async function DashboardPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const [profileRes, sucursalesRes] = await Promise.all([
    pool.query(
      `SELECT id, tenant_id, sucursal_id, full_name, role, is_active, created_at
       FROM profiles WHERE id = $1`,
      [session.userId]
    ),
    pool.query<Sucursal>(
      `SELECT id, nombre FROM sucursales WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal' ORDER BY nombre`,
      [session.tenantId]
    ),
  ])

  const profile = profileRes.rows[0]
  if (!profile) redirect('/login')

  const typedProfile: Profile = {
    id: profile.id,
    tenant_id: profile.tenant_id,
    sucursal_id: profile.sucursal_id,
    full_name: profile.full_name,
    role: profile.role as UserRole,
    is_active: profile.is_active,
    created_at: profile.created_at,
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          Bienvenido, {typedProfile.full_name}
        </p>
      </div>

      {typedProfile.role === 'direccion' && (
        <DashboardDireccion profile={typedProfile} sucursales={sucursalesRes.rows} />
      )}
      {(typedProfile.role === 'asesor' || typedProfile.role === 'coordinador') && (
        <DashboardAsesor profile={typedProfile} />
      )}
      {typedProfile.role === 'recepcion' && (
        <DashboardRecepcion profile={typedProfile} />
      )}
    </div>
  )
}
