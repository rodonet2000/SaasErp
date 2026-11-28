import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json(null, { status: 401 })

  const emisorId = req.nextUrl.searchParams.get('emisorId')
  if (!emisorId) return NextResponse.json({ error: 'emisorId es requerido' }, { status: 400 })

  const { rows } = await pool.query(
    `SELECT c.no_certificado, c.valid_from, c.valid_to, c.is_active
     FROM csd_credentials c
     JOIN emisores_fiscales e ON e.id = c.emisor_fiscal_id
     WHERE c.emisor_fiscal_id = $1 AND e.tenant_id = $2 AND c.is_active = true
     LIMIT 1`,
    [emisorId, session.tenantId]
  )

  return NextResponse.json(rows[0] ?? null)
}
