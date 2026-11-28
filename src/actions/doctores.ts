'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { logAudit } from '@/shared/lib/db/audit'
import { doctorSchema } from '@/shared/lib/validations'
import type { DoctorFilters } from '@/shared/types/database'

async function getUserContext() {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

/** Busca un doctor activo con el mismo nombre completo (case-insensitive). */
async function findDuplicateDoctor(
  tenantId: string,
  nombres: string,
  apellidoPaterno: string,
  apellidoMaterno: string,
  excludeId?: string
) {
  const nombreCompleto = `${nombres} ${apellidoPaterno} ${apellidoMaterno}`.trim()
  const params: unknown[] = [tenantId, nombreCompleto]
  let excludeClause = ''
  if (excludeId) {
    params.push(excludeId)
    excludeClause = `AND id != $${params.length}`
  }
  const { rows } = await pool.query<{ id: string; nombre: string }>(
    `SELECT id, nombre FROM doctores
     WHERE tenant_id=$1 AND is_active=true AND LOWER(nombre) = LOWER($2) ${excludeClause}
     LIMIT 1`,
    params
  )
  return rows[0] ?? null
}

export async function createDoctor(formData: FormData) {
  const session = await getUserContext()
  if (session.role === 'recepcion') return { error: 'No autorizado' }

  // Asesor y Coordinador se auto-asignan como responsables del doctor que crean
  const asesorId = (session.role === 'asesor' || session.role === 'coordinador')
    ? session.userId
    : (formData.get('asesor_id') || null)

  const parsed = doctorSchema.safeParse({
    nombres: formData.get('nombres'),
    apellido_paterno: formData.get('apellido_paterno'),
    apellido_materno: formData.get('apellido_materno') || '',
    especialidad_id: formData.get('especialidad_id') || null,
    telefono: formData.get('telefono') || null,
    email: formData.get('email') || null,
    direccion: formData.get('direccion') || null,
    colonia: formData.get('colonia') || null,
    codigo_postal: formData.get('codigo_postal') || null,
    ciudad: formData.get('ciudad') || null,
    zona_id: formData.get('zona_id') || null,
    asesor_id: asesorId,
    notas: formData.get('notas') || null,
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const duplicado = await findDuplicateDoctor(
    session.tenantId, parsed.data.nombres, parsed.data.apellido_paterno, parsed.data.apellido_materno
  )
  if (duplicado) return { error: `Ya existe un doctor con ese nombre: ${duplicado.nombre}` }

  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO doctores (tenant_id, nombres, apellido_paterno, apellido_materno,
       especialidad_id, telefono, email, direccion, colonia, codigo_postal,
       ciudad, zona_id, asesor_id, notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id`,
    [session.tenantId, parsed.data.nombres, parsed.data.apellido_paterno,
     parsed.data.apellido_materno, parsed.data.especialidad_id, parsed.data.telefono,
     parsed.data.email, parsed.data.direccion, parsed.data.colonia, parsed.data.codigo_postal,
     parsed.data.ciudad, parsed.data.zona_id, parsed.data.asesor_id, parsed.data.notas]
  )

  await logAudit({ action: 'create', resourceType: 'doctores', resourceId: rows[0].id })

  return { success: true }
}

export async function updateDoctor(id: string, formData: FormData) {
  const session = await getUserContext()
  if (session.role === 'recepcion') return { error: 'No autorizado' }

  const parsed = doctorSchema.safeParse({
    nombres: formData.get('nombres'),
    apellido_paterno: formData.get('apellido_paterno'),
    apellido_materno: formData.get('apellido_materno') || '',
    especialidad_id: formData.get('especialidad_id') || null,
    telefono: formData.get('telefono') || null,
    email: formData.get('email') || null,
    direccion: formData.get('direccion') || null,
    colonia: formData.get('colonia') || null,
    codigo_postal: formData.get('codigo_postal') || null,
    ciudad: formData.get('ciudad') || null,
    zona_id: formData.get('zona_id') || null,
    asesor_id: formData.get('asesor_id') || null,
    notas: formData.get('notas') || null,
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const duplicado = await findDuplicateDoctor(
    session.tenantId, parsed.data.nombres, parsed.data.apellido_paterno, parsed.data.apellido_materno, id
  )
  if (duplicado) return { error: `Ya existe un doctor con ese nombre: ${duplicado.nombre}` }

  // Barato de obtener (un SELECT por id ya indexado) — se hace antes del
  // UPDATE para tener previousData real en el audit_trail.
  const { rows: previousRows } = await pool.query(
    `SELECT nombres, apellido_paterno, apellido_materno, especialidad_id,
            telefono, email, direccion, colonia, codigo_postal, ciudad,
            zona_id, asesor_id, notas
     FROM doctores WHERE id = $1`,
    [id]
  )
  const previousData = previousRows[0] ?? undefined

  await pool.query(
    `UPDATE doctores SET nombres=$1, apellido_paterno=$2, apellido_materno=$3,
       especialidad_id=$4, telefono=$5, email=$6, direccion=$7, colonia=$8,
       codigo_postal=$9, ciudad=$10, zona_id=$11, asesor_id=$12, notas=$13
     WHERE id=$14`,
    [parsed.data.nombres, parsed.data.apellido_paterno, parsed.data.apellido_materno,
     parsed.data.especialidad_id, parsed.data.telefono, parsed.data.email,
     parsed.data.direccion, parsed.data.colonia, parsed.data.codigo_postal,
     parsed.data.ciudad, parsed.data.zona_id, parsed.data.asesor_id, parsed.data.notas, id]
  )

  await logAudit({
    action: 'update',
    resourceType: 'doctores',
    resourceId: id,
    previousData,
    details: { ...parsed.data },
  })

  return { success: true }
}

export async function getDoctoresConMetricas(filters: DoctorFilters) {
  const session = await getUserContext()

  // is_active = true siempre: oculta doctores desactivados (ej. unificados)
  const conditions: string[] = ['tenant_id = $1', 'is_active = true']
  const params: unknown[] = [session.tenantId]

  const addParam = (val: unknown) => { params.push(val); return `$${params.length}` }
  if (filters.status) conditions.push(`estatus = ${addParam(filters.status)}`)
  if (filters.nivel) conditions.push(`nivel_fidelizacion = ${addParam(filters.nivel)}`)
  if (filters.zona) conditions.push(`zona_id = ${addParam(filters.zona)}`)
  if (filters.colonia) conditions.push(`colonia ILIKE ${addParam(`%${filters.colonia}%`)}`)
  if (filters.especialidad) conditions.push(`especialidad_id = ${addParam(filters.especialidad)}`)
  if (filters.asesor_id) conditions.push(`asesor_id = ${addParam(filters.asesor_id)}`)
  if (filters.tendencia) conditions.push(`tendencia = ${addParam(filters.tendencia)}`)
  if (filters.search) {
    const term = addParam(`%${filters.search}%`)
    const searchDigits = filters.search.replace(/\D/g, '')
    if (searchDigits.length >= 3) {
      const digitsTerm = addParam(searchDigits)
      conditions.push(`(nombre ILIKE ${term} OR regexp_replace(telefono, '\\D', '', 'g') LIKE '%' || ${digitsTerm} || '%')`)
    } else {
      conditions.push(`nombre ILIKE ${term}`)
    }
  }

  const where = conditions.join(' AND ')
  const sortBy = filters.sort_by ?? 'nombre'
  const sortDir = filters.sort_dir === 'asc' ? 'ASC' : 'DESC'
  const page = filters.page ?? 1
  const perPage = filters.per_page ?? 25
  const offset = (page - 1) * perPage

  const countResult = await pool.query(`SELECT COUNT(*) FROM view_doctores_metricas WHERE ${where}`, params)
  const count = Number(countResult.rows[0].count)

  params.push(perPage, offset)
  const { rows } = await pool.query(
    `SELECT * FROM view_doctores_metricas WHERE ${where}
     ORDER BY ${sortBy} ${sortDir}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  )

  return { data: rows, count }
}

export async function getDoctorWithMetrics(id: string) {
  await getUserContext()
  const { rows } = await pool.query(
    `SELECT * FROM view_doctores_metricas WHERE id=$1`,
    [id]
  )
  return rows[0] ?? null
}

export async function asignarCarteraMasiva(doctorIds: string[], asesorId: string) {
  const session = await getUserContext()
  if (session.role !== 'direccion') return { error: 'Solo Direccion puede asignar cartera' }

  await pool.query(
    `UPDATE doctores SET asesor_id=$1 WHERE id = ANY($2::uuid[])`,
    [asesorId, doctorIds]
  )
  return { success: true, count: doctorIds.length }
}

export async function getDoctoresEnRiesgo() {
  const session = await getUserContext()

  const params: unknown[] = []
  let asesorClause = ''
  if (session.role === 'asesor') {
    params.push(session.userId)
    asesorClause = `AND asesor_id = $1`
  }

  const { rows } = await pool.query(
    `SELECT * FROM view_doctores_metricas
     WHERE nivel_fidelizacion IN ('platino','oro')
       AND estatus IN ('inactivo','critico')
       ${asesorClause}
     ORDER BY nivel_fidelizacion`,
    params
  )
  return rows
}

export async function getEspecialidades() {
  const session = await getUserContext()
  // DISTINCT ON (nombre) devuelve una sola fila por nombre, eliminando duplicados
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (LOWER(nombre)) id, nombre
     FROM especialidades WHERE tenant_id=$1
     ORDER BY LOWER(nombre), nombre`,
    [session.tenantId]
  )
  return rows
}

export async function getZonas() {
  const session = await getUserContext()
  const { rows } = await pool.query(
    `SELECT id, nombre FROM zonas_geograficas WHERE tenant_id=$1 ORDER BY nombre`,
    [session.tenantId]
  )
  return rows
}

export async function getAsesores() {
  const session = await getUserContext()
  const { rows } = await pool.query(
    `SELECT id, full_name FROM profiles WHERE tenant_id=$1 AND role='asesor' AND is_active=true ORDER BY full_name`,
    [session.tenantId]
  )
  return rows
}

export async function getRecentOrders(doctorId: string) {
  await getUserContext()
  const { rows } = await pool.query(
    `SELECT o.id, o.fecha, o.total, o.estado,
            json_build_object('nombre', p.nombre) AS pacientes
     FROM ordenes o
     JOIN pacientes p ON p.id = o.paciente_id
     WHERE o.doctor_id = $1
     ORDER BY o.fecha DESC
     LIMIT 10`,
    [doctorId]
  )
  return rows
}

// ─────────────────────────────────────────────────────────
// Información Comercial
// ─────────────────────────────────────────────────────────
export async function getInfoComercial(doctorId: string) {
  const session = await getUserContext()
  if (session.role === 'recepcion') return null
  const { rows } = await pool.query(
    `SELECT * FROM doctor_info_comercial WHERE doctor_id = $1 LIMIT 1`,
    [doctorId]
  )
  return rows[0] ?? null
}

export async function saveInfoComercial(doctorId: string, data: Record<string, unknown>) {
  const session = await getUserContext()
  if (session.role === 'recepcion') return { error: 'No autorizado' }

  const fields = [
    'nombre_consultorio', 'direccion_consultorio', 'horario_atencion',
    'whatsapp', 'facebook', 'instagram',
    'potencial_mensual', 'observaciones',
    'fecha_ultimo_contacto', 'proxima_visita', 'resultado_visita',
  ]

  await pool.query(
    `INSERT INTO doctor_info_comercial
       (tenant_id, doctor_id, created_by, ${fields.join(', ')})
     VALUES
       ($1, $2, $3, ${fields.map((_, i) => `$${i + 4}`).join(', ')})
     ON CONFLICT (doctor_id) DO UPDATE SET
       ${fields.map((f, i) => `${f} = $${i + 4}`).join(', ')},
       updated_at = now()`,
    [
      session.tenantId,
      doctorId,
      session.userId,
      ...fields.map(f => data[f] ?? null),
    ]
  )
  return { ok: true }
}
