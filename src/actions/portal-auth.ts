'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import pool from '@/shared/lib/db/pool'
import { signToken, verifyPassword } from '@/shared/lib/db/auth'
import { setSessionCookie, clearSessionCookie } from '@/shared/lib/db/session'

const loginSchema = z.object({
  email: z.string().email('Correo inválido'),
  password: z.string().min(6, 'Contraseña mínimo 6 caracteres'),
})

export async function portalLogin(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.errors[0].message }
  }

  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.password_hash,
            p.role, p.tenant_id, p.sucursal_id, p.is_active, p.doctor_id
     FROM users u
     JOIN profiles p ON p.id = u.id
     WHERE u.email = $1
     LIMIT 1`,
    [parsed.data.email.toLowerCase()]
  )

  const user = rows[0]
  if (!user) return { error: 'Credenciales inválidas. Verifica tu correo y contraseña.' }

  const valid = await verifyPassword(parsed.data.password, user.password_hash)
  if (!valid) return { error: 'Credenciales inválidas. Verifica tu correo y contraseña.' }

  if (user.role !== 'doctor') {
    return { error: 'Esta cuenta no tiene acceso al portal de doctores.' }
  }
  if (!user.is_active) {
    return { error: 'Tu cuenta está desactivada. Contacta a la clínica.' }
  }

  // Verificar membresía activa
  const { rows: memRows } = await pool.query(
    `SELECT status, fecha_vence, tier
     FROM doctor_membresias
     WHERE doctor_id = $1
     LIMIT 1`,
    [user.doctor_id]
  )
  const membresia = memRows[0]
  if (!membresia || membresia.status !== 'activa') {
    return { error: 'No tienes una membresía activa. Contacta a la clínica para activar tu acceso.' }
  }
  if (membresia.fecha_vence && new Date(membresia.fecha_vence) < new Date()) {
    return { error: 'Tu membresía ha vencido. Renuévala para continuar accediendo.' }
  }

  const token = await signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    tenantId: user.tenant_id,
    sucursalId: user.sucursal_id,
  })

  await setSessionCookie(token)
  redirect('/portal')
}

export async function portalSignOut() {
  await clearSessionCookie()
  redirect('/portal-login')
}
