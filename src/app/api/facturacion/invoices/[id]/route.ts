import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json(null, { status: 401 })

  const { id } = await params

  const { rows } = await pool.query(
    `SELECT id, receptor_id, forma_pago, metodo_pago, conceptos_json, status, error_message
     FROM invoices
     WHERE id = $1 AND tenant_id = $2 AND status = 'error'`,
    [id, session.tenantId]
  )

  if (!rows[0]) return NextResponse.json(null, { status: 404 })
  return NextResponse.json(rows[0])
}
