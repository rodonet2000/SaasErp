import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })
  if (!['direccion', 'administracion'].includes(session.role))
    return NextResponse.json([], { status: 403 })

  const { rows } = await pool.query(
    'SELECT * FROM proveedores WHERE tenant_id = $1 ORDER BY nombre',
    [session.tenantId]
  )
  return NextResponse.json(rows)
}
