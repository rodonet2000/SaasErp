'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { hashPassword } from '@/shared/lib/db/auth'
import { sucursalSchema, usuarioSchema } from '@/shared/lib/validations'

async function requireDireccion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'No autorizado' }
  return { session }
}

async function requireGestion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!['direccion', 'administracion', 'coordinador'].includes(session.role))
    return { error: 'No autorizado' }
  return { session }
}

export async function createSucursal(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = sucursalSchema.safeParse({
    nombre: formData.get('nombre'),
    direccion: formData.get('direccion'),
    telefono: formData.get('telefono'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const tipo = formData.get('tipo') === 'almacen_interno' ? 'almacen_interno' : 'sucursal'
  const emisorFiscalId = (formData.get('emisor_fiscal_id') as string) || null

  await pool.query(
    `INSERT INTO sucursales (tenant_id, nombre, direccion, telefono, tipo, emisor_fiscal_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [auth.session.tenantId, parsed.data.nombre, parsed.data.direccion ?? null, parsed.data.telefono ?? null, tipo, emisorFiscalId]
  )
  return { success: true }
}

export async function updateSucursal(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = sucursalSchema.safeParse({
    nombre: formData.get('nombre'),
    direccion: formData.get('direccion'),
    telefono: formData.get('telefono'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const tipo = formData.get('tipo') === 'almacen_interno' ? 'almacen_interno' : 'sucursal'
  const emisorFiscalId = (formData.get('emisor_fiscal_id') as string) || null

  await pool.query(
    `UPDATE sucursales SET nombre=$1, direccion=$2, telefono=$3, tipo=$4, emisor_fiscal_id=$5 WHERE id=$6`,
    [parsed.data.nombre, parsed.data.direccion ?? null, parsed.data.telefono ?? null, tipo, emisorFiscalId, id]
  )
  return { success: true }
}

export async function toggleSucursal(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const { rows } = await pool.query(
    `UPDATE sucursales SET is_active = NOT is_active WHERE id=$1 RETURNING is_active`,
    [id]
  )
  if (!rows[0]) return { error: 'Sucursal no encontrada' }
  return { success: true }
}

export async function createUsuario(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = usuarioSchema.safeParse({
    full_name: formData.get('full_name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
    sucursal_id: formData.get('sucursal_id'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const passwordHash = await hashPassword(parsed.data.password)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)
    const { rows } = await client.query(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id`,
      [parsed.data.email.toLowerCase(), passwordHash]
    )
    const userId = rows[0].id
    await client.query(
      `INSERT INTO profiles (id, tenant_id, sucursal_id, full_name, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, auth.session.tenantId, parsed.data.sucursal_id, parsed.data.full_name, parsed.data.role]
    )
    await client.query('COMMIT')
  } catch {
    await client.query('ROLLBACK')
    return { error: 'Error al crear el usuario' }
  } finally {
    client.release()
  }
  return { success: true }
}

export async function updateUsuario(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const full_name  = (formData.get('full_name') as string)?.trim()
  const role       = formData.get('role') as string
  const sucursal_id = formData.get('sucursal_id') as string
  const password   = (formData.get('password') as string)?.trim()

  if (!full_name || full_name.length < 2) return { error: 'Nombre requerido (mínimo 2 caracteres)' }
  if (!role) return { error: 'Rol requerido' }
  if (!sucursal_id) return { error: 'Sucursal requerida' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    await client.query(
      `UPDATE profiles SET full_name=$1, role=$2, sucursal_id=$3 WHERE id=$4 AND tenant_id=$5`,
      [full_name, role, sucursal_id, id, auth.session.tenantId]
    )

    // Actualizar contraseña solo si se proporcionó una nueva
    if (password && password.length >= 6) {
      const passwordHash = await hashPassword(password)
      await client.query(
        `UPDATE users SET password_hash=$1 WHERE id=$2`,
        [passwordHash, id]
      )
    }

    await client.query('COMMIT')
  } catch {
    await client.query('ROLLBACK')
    return { error: 'Error al actualizar el usuario' }
  } finally {
    client.release()
  }
  return { success: true }
}

export async function toggleUsuario(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const { rows } = await pool.query(
    `UPDATE profiles SET is_active = NOT is_active WHERE id=$1 RETURNING is_active`,
    [id]
  )
  if (!rows[0]) return { error: 'Usuario no encontrado' }
  return { success: true }
}

// ── Portal Doctor: crear/resetear cuenta de acceso ────────────────────────────

export async function createDoctorAccount(data: {
  doctor_id: string
  email: string
  password: string
  full_name: string
}) {
  const auth = await requireGestion()
  if ('error' in auth) return auth

  if (!data.email?.includes('@')) return { error: 'Correo inválido' }
  if (!data.password || data.password.length < 6) return { error: 'Contraseña mínimo 6 caracteres' }
  if (!data.full_name?.trim()) return { error: 'Nombre requerido' }
  if (!data.doctor_id) return { error: 'Doctor ID requerido' }

  // Verificar que el doctor pertenece al tenant
  const { rows: docRows } = await pool.query(
    'SELECT id, nombre FROM doctores WHERE id = $1 AND tenant_id = $2',
    [data.doctor_id, auth.session.tenantId]
  )
  if (!docRows[0]) return { error: 'Doctor no encontrado' }

  const passwordHash = await hashPassword(data.password)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // Verificar si ya existe una cuenta vinculada a este doctor
    const { rows: existing } = await client.query(
      "SELECT p.id FROM profiles p WHERE p.doctor_id = $1 AND p.role = 'doctor'",
      [data.doctor_id]
    )
    if (existing[0]) {
      // Ya existe — solo actualizar email/contraseña/nombre
      await client.query(
        'UPDATE profiles SET full_name=$1, is_active=true WHERE id=$2',
        [data.full_name.trim(), existing[0].id]
      )
      await client.query(
        'UPDATE users SET email=$1, password_hash=$2 WHERE id=$3',
        [data.email.toLowerCase(), passwordHash, existing[0].id]
      )
    } else {
      // Verificar email único
      const { rows: emailCheck } = await client.query(
        'SELECT id FROM users WHERE email=$1',
        [data.email.toLowerCase()]
      )
      if (emailCheck[0]) {
        await client.query('ROLLBACK')
        return { error: 'Este correo ya está en uso' }
      }

      const { rows } = await client.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
        [data.email.toLowerCase(), passwordHash]
      )
      const userId = rows[0].id
      await client.query(
        `INSERT INTO profiles (id, tenant_id, full_name, role, doctor_id, is_active)
         VALUES ($1, $2, $3, 'doctor', $4, true)`,
        [userId, auth.session.tenantId, data.full_name.trim(), data.doctor_id]
      )
    }

    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    const msg = err instanceof Error ? err.message : ''
    if (msg.includes('unique') || msg.includes('duplicate')) return { error: 'Este correo ya está registrado' }
    return { error: 'Error al crear la cuenta' }
  } finally {
    client.release()
  }
  return { success: true }
}

export async function getDoctorPortalAccount(doctor_id: string) {
  const auth = await requireGestion()
  if ('error' in auth) return null

  const { rows } = await pool.query(
    `SELECT p.id, u.email, p.is_active, p.full_name
     FROM profiles p
     JOIN users u ON u.id = p.id
     WHERE p.doctor_id = $1 AND p.role = 'doctor' AND p.tenant_id = $2`,
    [doctor_id, auth.session.tenantId]
  )
  return rows[0] ?? null
}
