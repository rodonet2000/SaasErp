import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

pool.query(`ALTER TABLE citas ADD COLUMN IF NOT EXISTS consideraciones text[]`).catch(() => {})

// GET /api/citas?fecha_inicio=YYYY-MM-DD&fecha_fin=YYYY-MM-DD&sucursal_id=
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const sp = req.nextUrl.searchParams
  const fechaInicio = sp.get('fecha_inicio')
  const fechaFin    = sp.get('fecha_fin') ?? fechaInicio
  const sucursalId  = sp.get('sucursal_id')

  const params: unknown[] = [session.tenantId, fechaInicio, fechaFin]
  let sucursalClause = ''
  if (sucursalId) {
    params.push(sucursalId)
    sucursalClause = `AND c.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query(
    `SELECT
       c.id, c.fecha::text AS fecha, c.hora_inicio, c.hora_fin, c.status, c.notas,
       c.paciente_nombre, c.paciente_telefono, c.paciente_id,
       c.estudio_nombre, c.estudio_id, c.estudios_json,
       c.descuento_porcentaje, c.sucursal_id, c.consideraciones,
       d.nombre   AS doctor_nombre,
       d.id       AS doctor_id,
       e.nombre   AS estudio_nombre_cat,
       cv.nombre  AS convenio_nombre,
       cv.id      AS convenio_id,
       s.nombre   AS sucursal_nombre
     FROM citas c
     JOIN doctores d   ON d.id = c.doctor_id
     LEFT JOIN estudios e   ON e.id = c.estudio_id
     LEFT JOIN convenios cv ON cv.id = c.convenio_id
     LEFT JOIN sucursales s ON s.id = c.sucursal_id
     WHERE c.tenant_id = $1
       AND c.fecha BETWEEN $2 AND $3
       AND c.status != 'cancelada'
       ${sucursalClause}
     ORDER BY c.fecha, c.hora_inicio`,
    params
  )
  return NextResponse.json(rows)
}

// POST /api/citas  — crear o actualizar
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const body = await req.json()
  const {
    id, sucursal_id, paciente_id, paciente_nombre, paciente_telefono,
    doctor_id, estudio_id, estudio_nombre, estudios_json, convenio_id, descuento_porcentaje,
    fecha, hora_inicio, hora_fin, notas, status, consideraciones,
  } = body

  if (!paciente_nombre?.trim()) return NextResponse.json({ error: 'Nombre del paciente requerido' }, { status: 400 })
  if (!doctor_id) return NextResponse.json({ error: 'Doctor requerido' }, { status: 400 })
  if (!fecha || !hora_inicio) return NextResponse.json({ error: 'Fecha y hora requeridas' }, { status: 400 })

  const estudiosVal = estudios_json ? JSON.stringify(estudios_json) : null

  if (id) {
    const { rows } = await pool.query(
      `UPDATE citas SET
         sucursal_id=$1, paciente_id=$2, paciente_nombre=$3, paciente_telefono=$4,
         doctor_id=$5, estudio_id=$6, estudio_nombre=$7, estudios_json=$8,
         convenio_id=$9, descuento_porcentaje=$10, fecha=$11, hora_inicio=$12,
         hora_fin=$13, notas=$14, status=COALESCE($15,'agendada'),
         consideraciones=$16, updated_at=now()
       WHERE id=$17 AND tenant_id=$18
       RETURNING *`,
      [
        sucursal_id ?? null, paciente_id ?? null, paciente_nombre.trim(), paciente_telefono ?? null,
        doctor_id, estudio_id ?? null, estudio_nombre ?? null, estudiosVal,
        convenio_id ?? null, descuento_porcentaje ?? null, fecha, hora_inicio,
        hora_fin ?? null, notas ?? null, status,
        consideraciones?.length ? consideraciones : null,
        id, session.tenantId,
      ]
    )
    return NextResponse.json(rows[0])
  }

  const { rows } = await pool.query(
    `INSERT INTO citas (
       tenant_id, sucursal_id, paciente_id, paciente_nombre, paciente_telefono,
       doctor_id, estudio_id, estudio_nombre, estudios_json, convenio_id,
       descuento_porcentaje, fecha, hora_inicio, hora_fin, notas, creado_por, consideraciones
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING *`,
    [
      session.tenantId, sucursal_id ?? null, paciente_id ?? null, paciente_nombre.trim(),
      paciente_telefono ?? null, doctor_id, estudio_id ?? null, estudio_nombre ?? null,
      estudiosVal, convenio_id ?? null, descuento_porcentaje ?? null, fecha, hora_inicio,
      hora_fin ?? null, notas ?? null, session.userId,
      consideraciones?.length ? consideraciones : null,
    ]
  )
  return NextResponse.json(rows[0])
}

// PATCH /api/citas  — mover cita (drag-and-drop)
export async function PATCH(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { id, fecha, hora_inicio, hora_fin } = await req.json()
  if (!id || !fecha || !hora_inicio) return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 })

  await pool.query(
    `UPDATE citas SET fecha=$1, hora_inicio=$2, hora_fin=$3, updated_at=now()
     WHERE id=$4 AND tenant_id=$5`,
    [fecha, hora_inicio, hora_fin ?? null, id, session.tenantId]
  )
  return NextResponse.json({ success: true })
}

// DELETE /api/citas?id=
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  await pool.query(
    `UPDATE citas SET status='cancelada', updated_at=now() WHERE id=$1 AND tenant_id=$2`,
    [id, session.tenantId]
  )
  return NextResponse.json({ success: true })
}
