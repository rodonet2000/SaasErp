import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

// POST /api/doctores — quick-create from order form / agenda (all roles except asesor)
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (session.role === 'asesor') return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const body = await req.json()

  // Formato completo (agenda): nombre(s), apellido paterno y apellido materno separados
  if ('nombres' in body || 'apellido_paterno' in body || 'apellido_materno' in body) {
    const nombres = String(body.nombres ?? '').trim()
    const apellidoPaterno = String(body.apellido_paterno ?? '').trim()
    const apellidoMaterno = String(body.apellido_materno ?? '').trim()

    if (!nombres || !apellidoPaterno || !apellidoMaterno) {
      return NextResponse.json(
        { error: 'Nombre, apellido paterno y apellido materno son requeridos' },
        { status: 400 }
      )
    }

    const nombreCompleto = `${nombres} ${apellidoPaterno} ${apellidoMaterno}`

    const { rows: existing } = await pool.query(
      `SELECT id, nombre FROM doctores
       WHERE tenant_id = $1 AND LOWER(nombre) = LOWER($2) AND is_active = true
       LIMIT 1`,
      [session.tenantId, nombreCompleto]
    )
    if (existing[0]) {
      return NextResponse.json({ error: 'duplicate', doctor: existing[0] }, { status: 409 })
    }

    const { rows } = await pool.query(
      `INSERT INTO doctores (tenant_id, nombres, apellido_paterno, apellido_materno, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, nombre`,
      [session.tenantId, nombres, apellidoPaterno, apellidoMaterno]
    )
    return NextResponse.json(rows[0], { status: 201 })
  }

  // Formato legacy (recepción): nombre completo en un solo campo
  const { nombre } = body
  const nombreTrim = (nombre ?? '').trim()
  if (!nombreTrim) return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 })

  // Check for existing doctor with same or very similar name
  const { rows: existing } = await pool.query(
    `SELECT id, nombre FROM doctores
     WHERE tenant_id = $1 AND LOWER(nombre) = LOWER($2) AND is_active = true
     LIMIT 1`,
    [session.tenantId, nombreTrim]
  )
  if (existing[0]) {
    return NextResponse.json(
      { error: 'duplicate', doctor: existing[0] },
      { status: 409 }
    )
  }

  // Create with full name in `nombres` field
  const { rows } = await pool.query(
    `INSERT INTO doctores (tenant_id, nombres, is_active)
     VALUES ($1, $2, true)
     RETURNING id, nombre`,
    [session.tenantId, nombreTrim]
  )
  return NextResponse.json(rows[0], { status: 201 })
}
