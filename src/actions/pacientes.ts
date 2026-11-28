'use server'

import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { logAudit } from '@/shared/lib/db/audit'
import { pacienteSchema } from '@/shared/lib/validations'

interface CreatePacienteInput {
  nombre: string
  edad?: number | null
  telefono?: string | null
  email?: string | null
}

export async function createPaciente(data: CreatePacienteInput) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado', id: null }

  const parsed = pacienteSchema.safeParse(data)
  if (!parsed.success) {
    return { error: parsed.error.errors[0].message, id: null }
  }

  const { rows } = await pool.query(
    `INSERT INTO pacientes (tenant_id, nombre, edad, telefono, email)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [session.tenantId, parsed.data.nombre.trim(), parsed.data.edad ?? null,
     parsed.data.telefono ?? null, parsed.data.email ?? null]
  )

  await logAudit({ action: 'create', resourceType: 'pacientes', resourceId: rows[0].id })

  return { error: null, id: rows[0].id }
}

export async function updatePaciente(
  id: string,
  data: { nombre: string; telefono?: string | null; email?: string | null; edad?: number | null; fecha_nacimiento?: string | null }
) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado' }
  if (!data.nombre?.trim()) return { error: 'El nombre es requerido' }

  const { rows: previousRows } = await pool.query(
    `SELECT nombre, telefono, email, edad, fecha_nacimiento::text AS fecha_nacimiento
     FROM pacientes WHERE id = $1 AND tenant_id = $2`,
    [id, session.tenantId]
  )
  const previousData = previousRows[0] ?? undefined

  await pool.query(
    `UPDATE pacientes
     SET nombre = $1, telefono = $2, email = $3, edad = $4, fecha_nacimiento = $5
     WHERE id = $6 AND tenant_id = $7`,
    [
      data.nombre.trim(),
      data.telefono || null,
      data.email || null,
      data.edad ?? null,
      data.fecha_nacimiento || null,
      id,
      session.tenantId,
    ]
  )

  await logAudit({
    action: 'update',
    resourceType: 'pacientes',
    resourceId: id,
    previousData,
    details: {
      nombre: data.nombre.trim(),
      telefono: data.telefono || null,
      email: data.email || null,
      edad: data.edad ?? null,
      fecha_nacimiento: data.fecha_nacimiento || null,
    },
  })

  return { ok: true }
}

export async function buscarPacientesAdmin(search: string) {
  const session = await getSession()
  if (!session) return []
  const { rows } = await pool.query(
    `SELECT id, nombre, edad, telefono, email,
            fecha_nacimiento::text AS fecha_nacimiento,
            created_at
     FROM pacientes
     WHERE tenant_id = $1
       AND nombre NOT LIKE '[ANONIMIZADO%'
       AND ($2 = '' OR nombre ILIKE $3)
     ORDER BY nombre
     LIMIT 100`,
    [session.tenantId, search.trim(), `%${search.trim()}%`]
  )

  // Una fila por búsqueda, no por fila de resultado — evitar ruido excesivo
  // en audit_trail.
  await logAudit({ action: 'read', resourceType: 'pacientes', details: { search: search.trim() } })

  return rows
}

export async function searchPacientes(term: string) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado', data: null }

  if (!term || term.length < 1) return { error: null, data: [] }

  const { rows } = await pool.query(
    `SELECT id, nombre, edad, telefono
     FROM pacientes
     WHERE tenant_id = $1 AND nombre ILIKE $2
     LIMIT 10`,
    [session.tenantId, `%${term}%`]
  )

  // Una fila por búsqueda, no por fila de resultado — evitar ruido excesivo
  // en audit_trail.
  await logAudit({ action: 'read', resourceType: 'pacientes', details: { search: term } })

  return { error: null, data: rows }
}
