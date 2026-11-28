'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { signToken, hashPassword, verifyPassword } from '@/shared/lib/db/auth'
import { setSessionCookie, clearSessionCookie, getSession } from '@/shared/lib/db/session'
import { runWithTenant } from '@/shared/lib/db/session-context'
import { logAudit } from '@/shared/lib/db/audit'
import { loginSchema, signupSchema } from '@/shared/lib/validations'

export async function login(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.errors[0].message }
  }

  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.password_hash,
            p.role, p.tenant_id, p.sucursal_id, p.is_active
     FROM users u
     JOIN profiles p ON p.id = u.id
     WHERE u.email = $1
     LIMIT 1`,
    [parsed.data.email.toLowerCase()]
  )

  const user = rows[0]
  if (!user) {
    // Usuario no encontrado por email: no hay tenant que resolver, así que no
    // hay forma de envolver con runWithTenant() para loguear failed_login.
    // Se omite intencionalmente (no hay `audit_trail` sin tenant_id NOT NULL).
    return { error: 'Credenciales inválidas' }
  }

  if (!user.is_active) {
    await runWithTenant(
      { tenantId: user.tenant_id, role: user.role, userId: user.id },
      () => logAudit({ action: 'failed_login', resourceType: 'users', resourceId: user.id })
    )
    return { error: 'Cuenta desactivada' }
  }

  const valid = await verifyPassword(parsed.data.password, user.password_hash)
  if (!valid) {
    await runWithTenant(
      { tenantId: user.tenant_id, role: user.role, userId: user.id },
      () => logAudit({ action: 'failed_login', resourceType: 'users', resourceId: user.id })
    )
    return { error: 'Credenciales inválidas' }
  }

  const token = await signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    tenantId: user.tenant_id,
    sucursalId: user.sucursal_id,
  })

  await setSessionCookie(token)

  // Contexto de tenant todavía no existe en este punto de la request (recién
  // se está autenticando) — se envuelve explícitamente con runWithTenant()
  // (ver PRP-011 Fase 4, session-context.ts).
  await runWithTenant(
    { tenantId: user.tenant_id, role: user.role, userId: user.id },
    () => logAudit({ action: 'login', resourceType: 'users', resourceId: user.id })
  )

  redirect('/dashboard')
}

export async function signup(_formData: FormData) {
  // Registro público deshabilitado — los usuarios se crean desde Administración > Usuarios
  return { error: 'El registro público no está disponible.' }
}

export async function signout() {
  // getSession() ANTES de clearSessionCookie() para tener tenantId/userId/role
  // disponibles (poblados en el AsyncLocalStorage) y poder loguear el logout
  // de la sesión que se está cerrando.
  const session = await getSession()
  if (session) {
    await logAudit({ action: 'logout', resourceType: 'users', resourceId: session.userId })
  }

  await clearSessionCookie()
  redirect('/login')
}
