import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const status = request.nextUrl.searchParams.get('status')

  // Determinar filtro de sucursal según rol
  // recepcion: siempre su sucursal fija
  // direccion: todas (sin restricción)
  const filterSucursal = session.role === 'recepcion'
    ? session.sucursalId
    : null

  const params: unknown[] = [session.tenantId]
  let statusClause  = ''
  let sucursalClause = ''

  if (status && status !== 'all') {
    params.push(status)
    statusClause = `AND i.status = $${params.length}`
  }

  if (filterSucursal) {
    params.push(filterSucursal)
    // Filtrar por series de factura configuradas para esta sucursal
    // Cubre stamped, cancelled y error (independiente de si hay orden vinculada)
    sucursalClause = `AND i.serie IN (
      SELECT sf.serie FROM series_folios sf
      WHERE sf.tenant_id = $1 AND sf.sucursal_id = $${params.length} AND sf.tipo = 'factura'
    )`
  }

  const { rows } = await pool.query(
    `SELECT i.id, i.serie, i.folio, i.uuid_fiscal, i.subtotal,
            i.total_impuestos AS iva, i.total,
            i.status, i.created_at,
            json_build_object('rfc', r.rfc, 'razon_social', r.razon_social) AS receptor_fiscal
     FROM invoices i
     LEFT JOIN receptores_fiscal r ON r.id = i.receptor_id
     WHERE i.tenant_id = $1 ${statusClause} ${sucursalClause}
     ORDER BY i.created_at DESC`,
    params
  )

  return NextResponse.json(rows)
}
