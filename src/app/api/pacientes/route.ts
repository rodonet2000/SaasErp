import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

// GET /api/pacientes?q= — búsqueda por nombre
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const q = req.nextUrl.searchParams.get('q') ?? ''
  const { rows } = await pool.query(
    `SELECT id, nombre, telefono, email, edad, fecha_nacimiento
     FROM pacientes
     WHERE tenant_id = $1
       AND (nombre ILIKE $2 OR telefono ILIKE $2)
     ORDER BY nombre
     LIMIT 20`,
    [session.tenantId, `%${q}%`]
  )
  return NextResponse.json(rows)
}

// POST /api/pacientes — crear o actualizar (upsert por nombre exacto)
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { nombre, telefono, edad, email, fecha_nacimiento } = await req.json()
  if (!nombre?.trim()) return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 })

  // Buscar si ya existe con ese nombre exacto
  const { rows: existing } = await pool.query(
    `SELECT id FROM pacientes WHERE tenant_id = $1 AND LOWER(nombre) = LOWER($2) LIMIT 1`,
    [session.tenantId, nombre.trim()]
  )

  if (existing[0]) {
    const { rows } = await pool.query(
      `UPDATE pacientes SET
         telefono         = COALESCE($1, telefono),
         edad             = COALESCE($2, edad),
         email            = COALESCE($3, email),
         fecha_nacimiento = COALESCE($4, fecha_nacimiento)
       WHERE id = $5
       RETURNING id, nombre, telefono, edad, fecha_nacimiento`,
      [telefono ?? null, edad ?? null, email ?? null, fecha_nacimiento ?? null, existing[0].id]
    )
    return NextResponse.json(rows[0])
  }

  const { rows } = await pool.query(
    `INSERT INTO pacientes (tenant_id, nombre, telefono, edad, email, fecha_nacimiento)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, nombre, telefono, edad, fecha_nacimiento`,
    [session.tenantId, nombre.trim(), telefono ?? null, edad ?? null, email ?? null, fecha_nacimiento ?? null]
  )
  return NextResponse.json(rows[0])
}
