import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const { rows } = await pool.query(
    `SELECT id, nombre, descuento_porcentaje
     FROM convenios
     WHERE tenant_id = $1 AND is_active = true
     ORDER BY nombre ASC`,
    [session.tenantId]
  )
  return NextResponse.json(rows)
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { id, nombre, descuento_porcentaje } = await req.json()

  if (!nombre?.trim())
    return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 })

  const pct = Number(descuento_porcentaje ?? 0)
  if (isNaN(pct) || pct < 0 || pct > 100)
    return NextResponse.json({ error: 'Porcentaje inválido (0–100)' }, { status: 400 })

  if (id) {
    const { rows } = await pool.query(
      `UPDATE convenios
         SET nombre = $1, descuento_porcentaje = $2
       WHERE id = $3 AND tenant_id = $4
       RETURNING *`,
      [nombre.trim(), pct, id, session.tenantId]
    )
    return NextResponse.json(rows[0])
  }

  const { rows } = await pool.query(
    `INSERT INTO convenios (tenant_id, nombre, descuento_porcentaje)
     VALUES ($1, $2, $3) RETURNING *`,
    [session.tenantId, nombre.trim(), pct]
  )
  return NextResponse.json(rows[0])
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  await pool.query(
    'UPDATE convenios SET is_active = false WHERE id = $1 AND tenant_id = $2',
    [id, session.tenantId]
  )
  return NextResponse.json({ success: true })
}
