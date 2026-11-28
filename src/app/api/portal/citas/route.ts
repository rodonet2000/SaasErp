import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

pool.query(`ALTER TABLE citas ADD COLUMN IF NOT EXISTS consideraciones text[]`).catch(() => {})

async function getPortalProfile(userId: string) {
  const { rows } = await pool.query<{ role: string; doctor_id: string; tenant_id: string }>(
    `SELECT p.role, p.doctor_id, d.tenant_id
     FROM profiles p
     JOIN doctores d ON d.id = p.doctor_id
     WHERE p.id = $1 AND p.role = 'doctor'`,
    [userId]
  )
  return rows[0] ?? null
}

// GET /api/portal/citas?fecha_inicio=&fecha_fin=&sucursal_id=
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getPortalProfile(session.userId)
  if (!profile) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const fechaInicio = searchParams.get('fecha_inicio')
  const fechaFin    = searchParams.get('fecha_fin') ?? fechaInicio
  const sucursalId  = searchParams.get('sucursal_id')

  if (fechaInicio) {
    // Vista de calendario: citas por rango de fecha
    const params: unknown[] = [profile.doctor_id, fechaInicio, fechaFin]
    let sucursalClause = ''
    if (sucursalId) {
      params.push(sucursalId)
      sucursalClause = `AND c.sucursal_id = $${params.length}`
    }

    const { rows } = await pool.query(
      `SELECT
         c.id,
         COALESCE(c.fecha::text, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date::text) AS fecha,
         COALESCE(c.hora_inicio::text, to_char(c.fecha_hora AT TIME ZONE 'America/Mexico_City', 'HH24:MI:SS')) AS hora_inicio,
         COALESCE(c.hora_fin::text,    to_char((c.fecha_hora AT TIME ZONE 'America/Mexico_City') + interval '30 min', 'HH24:MI:SS')) AS hora_fin,
         c.status,
         c.paciente_id,
         c.paciente_nombre,
         COALESCE(c.paciente_telefono, pac.telefono) AS paciente_telefono,
         pac.email            AS paciente_email,
         pac.edad             AS paciente_edad,
         pac.fecha_nacimiento::text AS paciente_fecha_nacimiento,
         d.nombre  AS doctor_nombre,
         d.id      AS doctor_id,
         COALESCE(c.estudio_nombre, c.tipo_estudio) AS estudio_nombre_cat,
         NULL::text  AS estudio_id,
         NULL        AS estudios_json,
         NULL::text  AS convenio_nombre,
         NULL::text  AS convenio_id,
         NULL::numeric AS descuento_porcentaje,
         s.nombre  AS sucursal_nombre,
         COALESCE(c.notas, c.notas_clinicas) AS notas,
         c.consideraciones
       FROM citas c
       JOIN doctores d   ON d.id = c.doctor_id
       LEFT JOIN sucursales s   ON s.id = c.sucursal_id
       LEFT JOIN pacientes pac  ON pac.id = c.paciente_id
       WHERE c.doctor_id = $1
         AND COALESCE(c.fecha, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date) BETWEEN $2::date AND $3::date
         AND c.status != 'cancelada'
         ${sucursalClause}
       ORDER BY COALESCE(c.fecha, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date),
                COALESCE(c.hora_inicio::text, to_char(c.fecha_hora, 'HH24:MI:SS'))`,
      params
    )
    return NextResponse.json(rows)
  }

  // Modo legacy: próximas citas (para el tracker / otras vistas)
  const statusParam = searchParams.get('status') ?? 'agendada,confirmada'
  const statuses = statusParam.split(',')

  const { rows } = await pool.query(
    `SELECT c.*, s.nombre AS sucursales_nombre
     FROM citas c
     LEFT JOIN sucursales s ON s.id = c.sucursal_id
     WHERE c.doctor_id = $1 AND c.status = ANY($2::text[])
     ORDER BY COALESCE(c.fecha, c.fecha_hora::date), COALESCE(c.hora_inicio, c.fecha_hora::time)
     LIMIT 20`,
    [profile.doctor_id, statuses]
  )
  return NextResponse.json({ citas: rows })
}

// POST /api/portal/citas  — crear cita desde el portal
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getPortalProfile(session.userId)
  if (!profile) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const body = await request.json()
  const {
    sucursal_id, paciente_nombre, paciente_telefono, paciente_email,
    paciente_edad, paciente_fecha_nacimiento,
    estudio_id, estudio_nombre, estudios_json, fecha, hora_inicio, hora_fin, notas, consideraciones,
  } = body

  if (!paciente_nombre?.trim()) return NextResponse.json({ error: 'Nombre del paciente requerido' }, { status: 400 })
  if (!fecha || !hora_inicio)    return NextResponse.json({ error: 'Fecha y hora requeridas' }, { status: 400 })

  // Estudio(s) del catálogo: acepta un único estudio_id (legacy) o un arreglo
  // estudios_json = [{id, nombre}] cuando el portal permite selección múltiple.
  // Se validan contra el catálogo del tenant para no guardar ids ajenos/inactivos.
  let estudioIdVal: string | null = null
  let estudioNombreVal: string | null = estudio_nombre ?? null
  let estudiosJsonVal: string | null = null

  const idsSolicitados: string[] = Array.isArray(estudios_json)
    ? estudios_json.map((e: { id?: string }) => e?.id).filter((id: unknown): id is string => typeof id === 'string')
    : estudio_id
      ? [estudio_id]
      : []

  if (idsSolicitados.length > 0) {
    const { rows: catalogo } = await pool.query<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM estudios WHERE id = ANY($1::uuid[]) AND tenant_id = $2 AND is_active = true`,
      [idsSolicitados, profile.tenant_id]
    )
    if (catalogo.length > 0) {
      const seleccionados = catalogo.map(c => ({ id: c.id, nombre: c.nombre }))
      estudiosJsonVal = JSON.stringify(seleccionados)
      estudioNombreVal = estudio_nombre ?? seleccionados.map(c => c.nombre).join(' + ')
      if (seleccionados.length === 1) estudioIdVal = seleccionados[0].id
    }
  }

  // Upsert paciente y obtener su ID
  let pacienteId: string | null = null
  const { rows: existing } = await pool.query<{ id: string }>(
    `SELECT id FROM pacientes WHERE tenant_id = $1 AND LOWER(nombre) = LOWER($2) LIMIT 1`,
    [profile.tenant_id, paciente_nombre.trim()]
  )
  if (existing[0]) {
    await pool.query(
      `UPDATE pacientes SET
         telefono         = COALESCE($1, telefono),
         email            = COALESCE($2, email),
         edad             = COALESCE($3, edad),
         fecha_nacimiento = COALESCE($4, fecha_nacimiento)
       WHERE id = $5`,
      [paciente_telefono ?? null, paciente_email ?? null,
       paciente_edad ?? null, paciente_fecha_nacimiento ?? null, existing[0].id]
    )
    pacienteId = existing[0].id
  } else {
    const { rows: newPac } = await pool.query<{ id: string }>(
      `INSERT INTO pacientes (tenant_id, nombre, telefono, email, edad, fecha_nacimiento)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [profile.tenant_id, paciente_nombre.trim(), paciente_telefono ?? null,
       paciente_email ?? null, paciente_edad ?? null, paciente_fecha_nacimiento ?? null]
    )
    pacienteId = newPac[0]?.id ?? null
  }

  const { rows } = await pool.query(
    `INSERT INTO citas (
       tenant_id, sucursal_id, doctor_id, paciente_id, paciente_nombre, paciente_telefono,
       estudio_id, estudio_nombre, estudios_json, fecha, hora_inicio, hora_fin, notas, creado_por, consideraciones
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING id, fecha::text AS fecha, hora_inicio, hora_fin, status`,
    [
      profile.tenant_id, sucursal_id ?? null,
      profile.doctor_id, pacienteId,
      paciente_nombre.trim(), paciente_telefono ?? null,
      estudioIdVal, estudioNombreVal, estudiosJsonVal, fecha, hora_inicio,
      hora_fin ?? null, notas ?? null, session.userId,
      consideraciones?.length ? consideraciones : null,
    ]
  )
  return NextResponse.json(rows[0])
}

// PATCH /api/portal/citas  — mover cita (drag-drop) o actualizar datos
export async function PATCH(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getPortalProfile(session.userId)
  if (!profile) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const body = await request.json()
  const {
    id, fecha, hora_inicio, hora_fin,
    paciente_nombre, paciente_telefono, paciente_email, paciente_edad, paciente_fecha_nacimiento,
    estudio_nombre, notas, status, consideraciones,
  } = body

  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  // Verificar pertenencia y obtener paciente_id actual
  const { rows: own } = await pool.query<{ id: string; paciente_id: string | null }>(
    'SELECT id, paciente_id FROM citas WHERE id = $1 AND doctor_id = $2',
    [id, profile.doctor_id]
  )
  if (!own[0]) return NextResponse.json({ error: 'Cita no encontrada' }, { status: 404 })

  // Actualizar datos del paciente si vienen en el body
  let newPacienteId: string | null = own[0].paciente_id
  if (paciente_nombre?.trim()) {
    if (own[0].paciente_id) {
      // Actualizar paciente existente
      await pool.query(
        `UPDATE pacientes SET
           nombre           = $1,
           telefono         = COALESCE($2, telefono),
           email            = COALESCE($3, email),
           edad             = COALESCE($4, edad),
           fecha_nacimiento = COALESCE($5, fecha_nacimiento)
         WHERE id = $6`,
        [paciente_nombre.trim(), paciente_telefono ?? null, paciente_email ?? null,
         paciente_edad ?? null, paciente_fecha_nacimiento ?? null, own[0].paciente_id]
      )
    } else {
      // Upsert paciente
      const { rows: existing } = await pool.query<{ id: string }>(
        `SELECT id FROM pacientes WHERE tenant_id = $1 AND LOWER(nombre) = LOWER($2) LIMIT 1`,
        [profile.tenant_id, paciente_nombre.trim()]
      )
      if (existing[0]) {
        await pool.query(
          `UPDATE pacientes SET
             telefono         = COALESCE($1, telefono),
             email            = COALESCE($2, email),
             edad             = COALESCE($3, edad),
             fecha_nacimiento = COALESCE($4, fecha_nacimiento)
           WHERE id = $5`,
          [paciente_telefono ?? null, paciente_email ?? null,
           paciente_edad ?? null, paciente_fecha_nacimiento ?? null, existing[0].id]
        )
        newPacienteId = existing[0].id
      } else {
        const { rows: newPac } = await pool.query<{ id: string }>(
          `INSERT INTO pacientes (tenant_id, nombre, telefono, email, edad, fecha_nacimiento)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [profile.tenant_id, paciente_nombre.trim(), paciente_telefono ?? null,
           paciente_email ?? null, paciente_edad ?? null, paciente_fecha_nacimiento ?? null]
        )
        newPacienteId = newPac[0]?.id ?? null
      }
    }
  }

  await pool.query(
    `UPDATE citas SET
       fecha             = COALESCE($1, fecha),
       hora_inicio       = COALESCE($2, hora_inicio),
       hora_fin          = COALESCE($3, hora_fin),
       paciente_id       = COALESCE($4, paciente_id),
       paciente_nombre   = COALESCE($5, paciente_nombre),
       paciente_telefono = COALESCE($6, paciente_telefono),
       estudio_nombre    = COALESCE($7, estudio_nombre),
       notas             = COALESCE($8, notas),
       status            = COALESCE($9, status),
       consideraciones   = CASE WHEN $10::text[] IS NOT NULL THEN $10::text[] ELSE consideraciones END,
       updated_at        = now()
     WHERE id = $11`,
    [fecha ?? null, hora_inicio ?? null, hora_fin ?? null,
     newPacienteId ?? null,
     paciente_nombre ?? null, paciente_telefono ?? null,
     estudio_nombre ?? null, notas ?? null, status ?? null,
     consideraciones?.length ? consideraciones : null, id]
  )
  return NextResponse.json({ success: true })
}

// DELETE /api/portal/citas?id=
export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getPortalProfile(session.userId)
  if (!profile) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  const { rows: own } = await pool.query<{ id: string }>(
    'SELECT id FROM citas WHERE id = $1 AND doctor_id = $2',
    [id, profile.doctor_id]
  )
  if (!own[0]) return NextResponse.json({ error: 'Cita no encontrada' }, { status: 404 })

  await pool.query(
    `UPDATE citas SET status = 'cancelada', updated_at = now() WHERE id = $1`,
    [id]
  )
  return NextResponse.json({ success: true })
}
