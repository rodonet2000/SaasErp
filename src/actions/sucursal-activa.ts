'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { setActiveSucursalCookie, clearActiveSucursalCookie } from '@/shared/lib/db/active-sucursal'

export async function cambiarSucursalActiva(sucursalId: string) {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'Solo el administrador puede cambiar de sucursal' }

  // Validar que pertenece al tenant
  const { rows } = await pool.query(
    `SELECT id, nombre FROM sucursales WHERE id = $1 AND tenant_id = $2 AND is_active = true`,
    [sucursalId, session.tenantId]
  )
  if (!rows[0]) return { error: 'Sucursal no encontrada o inactiva' }

  await setActiveSucursalCookie(sucursalId)
  return { success: true, nombre: rows[0].nombre }
}

export async function limpiarSucursalActiva() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'No autorizado' }

  await clearActiveSucursalCookie()
  return { success: true }
}

export async function getSucursalesDelTenant() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query(
    `SELECT id, nombre FROM sucursales WHERE tenant_id = $1 AND is_active = true ORDER BY nombre`,
    [session.tenantId]
  )
  return rows as { id: string; nombre: string }[]
}
