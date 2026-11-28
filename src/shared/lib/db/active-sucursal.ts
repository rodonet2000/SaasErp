import 'server-only'
import { cookies } from 'next/headers'
import pool from './pool'
import type { SessionPayload } from './auth'

export const ACTIVE_SUCURSAL_COOKIE = 'active_sucursal'

const SECURE = process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production'

/**
 * Retorna la sucursal efectiva para el usuario actual.
 * - direccion: puede tener cookie active_sucursal (validada contra su tenant)
 * - recepcion / asesor: siempre su sucursal_id del JWT
 */
export async function getEffectiveSucursalId(session: SessionPayload): Promise<string | null> {
  if (session.role !== 'direccion') return session.sucursalId

  const cookieStore = await cookies()
  const activeCookieId = cookieStore.get(ACTIVE_SUCURSAL_COOKIE)?.value
  if (!activeCookieId) return session.sucursalId

  // Validar que la sucursal pertenece al tenant del usuario
  const { rows } = await pool.query(
    `SELECT id FROM sucursales WHERE id = $1 AND tenant_id = $2 AND is_active = true`,
    [activeCookieId, session.tenantId]
  )
  return rows[0]?.id ?? session.sucursalId
}

export async function setActiveSucursalCookie(sucursalId: string) {
  const cookieStore = await cookies()
  cookieStore.set(ACTIVE_SUCURSAL_COOKIE, sucursalId, {
    httpOnly: true,
    secure: SECURE,
    sameSite: 'lax',
    path: '/',
    // Sin maxAge — se borra al cerrar el browser
  })
}

export async function clearActiveSucursalCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(ACTIVE_SUCURSAL_COOKIE)
}
