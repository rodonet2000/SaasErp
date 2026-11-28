import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import pool from '@/shared/lib/db/pool'

/**
 * Autentica requests de sistemas externos (bots/integraciones) via header `x-api-key`.
 * Resuelve el tenant unico del proyecto (single-tenant en produccion).
 */
export async function authenticateWebhook(req: NextRequest): Promise<{ tenantId: string } | NextResponse> {
  const provided = req.headers.get('x-api-key') ?? ''
  const expected = process.env.AGENDA_API_KEY ?? ''

  if (!expected) {
    return NextResponse.json({ error: 'Endpoint no configurado' }, { status: 503 })
  }
  if (!provided || !timingSafeEqualStr(provided, expected)) {
    return NextResponse.json({ error: 'API key invalida' }, { status: 401 })
  }

  const { rows } = await pool.query<{ id: string }>('SELECT id FROM tenants LIMIT 1')
  if (!rows[0]) {
    return NextResponse.json({ error: 'Tenant no configurado' }, { status: 500 })
  }
  return { tenantId: rows[0].id }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}
