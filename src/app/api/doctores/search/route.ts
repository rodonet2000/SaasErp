import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const q = request.nextUrl.searchParams.get('q') ?? ''
  const qDigits = q.replace(/\D/g, '')
  const matchTelefono = qDigits.length >= 3

  const { rows } = await pool.query(
    `SELECT d.id, d.nombre, d.telefono, COALESCE(e.nombre, '') AS especialidad_nombre
     FROM doctores d
     LEFT JOIN especialidades e ON e.id = d.especialidad_id
     WHERE d.tenant_id = $1
       AND d.is_active = true
       AND ($2 = '' OR d.nombre ILIKE $3 OR ($4 AND regexp_replace(d.telefono, '\\D', '', 'g') LIKE '%' || $5 || '%'))
     ORDER BY d.nombre
     LIMIT 20`,
    [session.tenantId, q, `%${q}%`, matchTelefono, qDigits]
  )

  return NextResponse.json(rows)
}
