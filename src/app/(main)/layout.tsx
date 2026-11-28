import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { ACTIVE_SUCURSAL_COOKIE } from '@/shared/lib/db/active-sucursal'
import { cookies } from 'next/headers'
import { AppShell } from '@/shared/components/layout/app-shell'
import { getEnabledHrefsForRole } from '@/actions/menu-permisos'
import type { UserRole } from '@/shared/types/database'

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/login')

  const effectiveSucursalId = await getEffectiveSucursalId(session)

  const { rows } = await pool.query(
    `SELECT p.full_name, p.role, p.sucursal_id,
            s.nombre AS sucursal_nombre
     FROM profiles p
     LEFT JOIN sucursales s ON s.id = p.sucursal_id
     WHERE p.id = $1`,
    [session.userId]
  )
  const profile = rows[0]
  if (!profile) redirect('/login')

  // Nombre de la sucursal activa (puede diferir del perfil si admin cambió)
  let activeSucursalNombre = profile.sucursal_nombre ?? 'Sin sucursal'
  if (effectiveSucursalId && effectiveSucursalId !== profile.sucursal_id) {
    const { rows: sr } = await pool.query(
      `SELECT nombre FROM sucursales WHERE id = $1`,
      [effectiveSucursalId]
    )
    if (sr[0]) activeSucursalNombre = sr[0].nombre
  }

  // Para el switcher: todas las sucursales activas del tenant (solo para direccion)
  let sucursales: { id: string; nombre: string }[] = []
  if (profile.role === 'direccion') {
    const { rows: sr } = await pool.query(
      `SELECT id, nombre FROM sucursales WHERE tenant_id = $1 AND is_active = true ORDER BY nombre`,
      [session.tenantId]
    )
    sucursales = sr
  }

  // Leer cookie para pasar el id activo al switcher
  const cookieStore = await cookies()
  const activeSucursalCookieId = cookieStore.get(ACTIVE_SUCURSAL_COOKIE)?.value ?? profile.sucursal_id ?? null

  // Permisos de menú por rol (null = usar defaults del sidebar)
  const enabledHrefs = await getEnabledHrefsForRole(session.tenantId, profile.role)

  return (
    <AppShell
      role={profile.role as UserRole}
      user={{
        full_name: profile.full_name,
        role: profile.role as UserRole,
        sucursal_nombre: activeSucursalNombre,
      }}
      sucursales={sucursales}
      activeSucursalId={activeSucursalCookieId}
      enabledHrefs={enabledHrefs}
    >
      {children}
    </AppShell>
  )
}
