'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { estudioSchema } from '@/shared/lib/validations'

const CATEGORIAS_VALIDAS = ['tomo', 'escaneo', 'guia', 'modelo_3d'] as const

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function parseCategoria(value: FormDataEntryValue | null): 'tomo' | 'escaneo' | 'guia' | 'modelo_3d' | null {
  return CATEGORIAS_VALIDAS.includes(value as typeof CATEGORIAS_VALIDAS[number])
    ? (value as typeof CATEGORIAS_VALIDAS[number])
    : null
}

function parseSucursalIds(formData: FormData): string[] {
  return formData.getAll('sucursal_ids')
    .map(v => String(v))
    .filter(v => UUID_REGEX.test(v))
}

// Reemplaza la disponibilidad por sucursal de un estudio. Sin ids => disponible en todas.
async function guardarDisponibilidad(estudioId: string, tenantId: string, sucursalIds: string[]) {
  await pool.query('DELETE FROM estudio_sucursales WHERE estudio_id = $1', [estudioId])
  if (sucursalIds.length === 0) return

  const { rows: validas } = await pool.query<{ id: string }>(
    `SELECT id FROM sucursales WHERE id = ANY($1::uuid[]) AND tenant_id = $2`,
    [sucursalIds, tenantId]
  )
  if (validas.length === 0) return

  const values = validas.map((_, i) => `($1, $${i + 2})`).join(', ')
  await pool.query(
    `INSERT INTO estudio_sucursales (estudio_id, sucursal_id) VALUES ${values} ON CONFLICT DO NOTHING`,
    [estudioId, ...validas.map(v => v.id)]
  )
}

async function requireGestion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!['direccion', 'administracion', 'recepcion'].includes(session.role)) {
    return { error: 'No tienes permiso para gestionar el catálogo de estudios' }
  }
  return { session }
}

export async function createEstudio(formData: FormData) {
  const auth = await requireGestion()
  if ('error' in auth) return auth

  const parsed = estudioSchema.safeParse({
    nombre:           formData.get('nombre'),
    descripcion:      formData.get('descripcion'),
    precio:           formData.get('precio'),
    clave_sat:        formData.get('clave_sat'),
    clave_unidad_sat: formData.get('clave_unidad_sat'),
    iva_tasa:         formData.get('iva_tasa'),
    objeto_imp:       formData.get('objeto_imp'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const categoria = parseCategoria(formData.get('categoria'))
  const sucursalIds = parseSucursalIds(formData)

  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO estudios (tenant_id, nombre, descripcion, precio, clave_sat, clave_unidad_sat, iva_tasa, objeto_imp, categoria)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id`,
    [auth.session.tenantId, parsed.data.nombre, parsed.data.descripcion ?? null,
     parsed.data.precio, parsed.data.clave_sat ?? null, parsed.data.clave_unidad_sat ?? null,
     parsed.data.iva_tasa ?? 0.16, parsed.data.objeto_imp ?? '02', categoria]
  )
  await guardarDisponibilidad(rows[0].id, auth.session.tenantId, sucursalIds)
  return { success: true }
}

export async function updateEstudio(id: string, formData: FormData) {
  const auth = await requireGestion()
  if ('error' in auth) return auth

  const parsed = estudioSchema.safeParse({
    nombre:           formData.get('nombre'),
    descripcion:      formData.get('descripcion'),
    precio:           formData.get('precio'),
    clave_sat:        formData.get('clave_sat'),
    clave_unidad_sat: formData.get('clave_unidad_sat'),
    iva_tasa:         formData.get('iva_tasa'),
    objeto_imp:       formData.get('objeto_imp'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const categoria = parseCategoria(formData.get('categoria'))
  const sucursalIds = parseSucursalIds(formData)

  await pool.query(
    `UPDATE estudios SET nombre=$1, descripcion=$2, precio=$3, clave_sat=$4,
       clave_unidad_sat=$5, iva_tasa=$6, objeto_imp=$7, categoria=$8
     WHERE id=$9`,
    [parsed.data.nombre, parsed.data.descripcion ?? null, parsed.data.precio,
     parsed.data.clave_sat ?? null, parsed.data.clave_unidad_sat ?? null,
     parsed.data.iva_tasa ?? 0.16, parsed.data.objeto_imp ?? '02', categoria, id]
  )
  await guardarDisponibilidad(id, auth.session.tenantId, sucursalIds)
  return { success: true }
}

export async function toggleEstudio(id: string) {
  const auth = await requireGestion()
  if ('error' in auth) return auth

  const { rows } = await pool.query(
    `UPDATE estudios SET is_active = NOT is_active WHERE id=$1 RETURNING is_active`,
    [id]
  )
  if (!rows[0]) return { error: 'Estudio no encontrado' }
  return { success: true }
}
