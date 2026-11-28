'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { zonaSchema, especialidadSchema } from '@/shared/lib/validations'
import type { ZonaGeografica, Especialidad, Profile } from '@/shared/types/database'

async function requireDireccion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'No autorizado' }
  return session
}

// ══════════════════════════════════════════════════════════
// ZONAS GEOGRÁFICAS
// ══════════════════════════════════════════════════════════

export async function getZonas(): Promise<ZonaGeografica[]> {
  const session = await getSession()
  if (!session) redirect('/login')
  const { rows } = await pool.query<ZonaGeografica>(
    `SELECT id, tenant_id, nombre, descripcion, is_active
     FROM zonas_geograficas WHERE tenant_id = $1 ORDER BY nombre`,
    [session.tenantId]
  )
  return rows
}

export async function createZona(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = zonaSchema.safeParse({
    nombre:      formData.get('nombre'),
    descripcion: formData.get('descripcion') || null,
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `INSERT INTO zonas_geograficas (tenant_id, nombre, descripcion)
     VALUES ($1, $2, $3)`,
    [auth.tenantId, parsed.data.nombre, parsed.data.descripcion]
  )
  return { success: true }
}

export async function updateZona(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = zonaSchema.safeParse({
    nombre:      formData.get('nombre'),
    descripcion: formData.get('descripcion') || null,
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `UPDATE zonas_geograficas SET nombre=$1, descripcion=$2
     WHERE id=$3 AND tenant_id=$4`,
    [parsed.data.nombre, parsed.data.descripcion, id, auth.tenantId]
  )
  return { success: true }
}

export async function toggleZona(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  await pool.query(
    `UPDATE zonas_geograficas SET is_active = NOT is_active
     WHERE id=$1 AND tenant_id=$2`,
    [id, auth.tenantId]
  )
  return { success: true }
}

// ══════════════════════════════════════════════════════════
// ESPECIALIDADES
// ══════════════════════════════════════════════════════════

export async function getEspecialidadesAdmin(): Promise<Especialidad[]> {
  const session = await getSession()
  if (!session) redirect('/login')
  const { rows } = await pool.query<Especialidad>(
    `SELECT id, tenant_id, nombre, is_active
     FROM especialidades WHERE tenant_id = $1 ORDER BY nombre`,
    [session.tenantId]
  )
  return rows
}

export async function createEspecialidad(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = especialidadSchema.safeParse({ nombre: formData.get('nombre') })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `INSERT INTO especialidades (tenant_id, nombre) VALUES ($1, $2)`,
    [auth.tenantId, parsed.data.nombre]
  )
  return { success: true }
}

export async function updateEspecialidad(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = especialidadSchema.safeParse({ nombre: formData.get('nombre') })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `UPDATE especialidades SET nombre=$1 WHERE id=$2 AND tenant_id=$3`,
    [parsed.data.nombre, id, auth.tenantId]
  )
  return { success: true }
}

export async function toggleEspecialidad(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  await pool.query(
    `UPDATE especialidades SET is_active = NOT is_active WHERE id=$1 AND tenant_id=$2`,
    [id, auth.tenantId]
  )
  return { success: true }
}

// ══════════════════════════════════════════════════════════
// ASESORES (profiles con role='asesor')
// ══════════════════════════════════════════════════════════

export type AsesorProfile = Pick<Profile, 'id' | 'full_name' | 'is_active' | 'sucursal_id'> & {
  sucursal_nombre: string | null
}

export async function getAsesoresAdmin(): Promise<AsesorProfile[]> {
  const session = await getSession()
  if (!session) redirect('/login')
  const { rows } = await pool.query<AsesorProfile>(
    `SELECT p.id, p.full_name, p.is_active, p.sucursal_id,
            s.nombre AS sucursal_nombre
     FROM profiles p
     LEFT JOIN sucursales s ON s.id = p.sucursal_id
     WHERE p.tenant_id = $1 AND p.role = 'asesor'
     ORDER BY p.full_name`,
    [session.tenantId]
  )
  return rows
}

export async function toggleAsesor(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  await pool.query(
    `UPDATE profiles SET is_active = NOT is_active WHERE id=$1 AND tenant_id=$2`,
    [id, auth.tenantId]
  )
  return { success: true }
}
