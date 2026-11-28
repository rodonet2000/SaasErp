import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const sucursalId = session.role === 'recepcion'
    ? session.sucursalId
    : await getEffectiveSucursalId(session)

  if (!sucursalId) return NextResponse.json([])

  const { rows } = await pool.query<{
    serie: string
    is_default: boolean
    ultimo_folio: number
  }>(
    `SELECT serie, is_default, ultimo_folio
     FROM series_folios
     WHERE tenant_id   = $1
       AND sucursal_id = $2
       AND tipo        = 'ticket'
       AND is_active   = true
     ORDER BY is_default DESC, serie ASC`,
    [session.tenantId, sucursalId]
  )

  return NextResponse.json(rows)
}
