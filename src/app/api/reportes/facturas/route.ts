import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

const RFC_GLOBAL = 'XAXX010101000'
// invoices.fecha es timestamptz y la sesión de Postgres corre en UTC; las facturas
// timbradas después de las 18:00 hora Monterrey caen en el día siguiente si se
// castea con ::date directo, por eso el corte se compara en hora local
const TZ_MX = 'America/Monterrey'

const FORMAS_PAGO: Record<string, string> = {
  '01': 'Efectivo', '02': 'Cheque', '03': 'Transferencia',
  '04': 'T. Crédito', '28': 'T. Débito', '99': 'Por definir',
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({}, { status: 401 })
  if (session.role === 'asesor') return NextResponse.json({}, { status: 403 })

  const p = req.nextUrl.searchParams
  const fechaInicio = p.get('fecha_inicio') ?? ''
  const fechaFin    = p.get('fecha_fin')    ?? fechaInicio
  const sucursalId  = p.get('sucursal_id')  ?? ''

  if (!fechaInicio) return NextResponse.json({ individuales: [], globales: [], gastos: [] })

  const baseParams = [session.tenantId, fechaInicio, fechaFin]

  // ── Facturas globales (XAXX010101000) con órdenes vinculadas ─────────────
  const globParams: unknown[] = [...baseParams]
  let sucClauseGlob = ''
  if (sucursalId) {
    globParams.push(sucursalId)
    sucClauseGlob = `AND EXISTS (
      SELECT 1 FROM ordenes ox
      WHERE ox.global_invoice_id = i.id AND ox.sucursal_id = $${globParams.length} AND ox.tenant_id = $1
    )`
  }

  const { rows: globales } = await pool.query(`
    SELECT
      i.id, i.serie, i.folio, i.uuid_fiscal,
      i.receptor_rfc, i.receptor_nombre,
      i.subtotal::float, i.total_impuestos::float, i.total::float,
      i.forma_pago,
      to_char(i.fecha AT TIME ZONE '${TZ_MX}', 'YYYY-MM-DD') AS fecha,
      COUNT(o.id)::int       AS num_ordenes,
      COALESCE(SUM(o.total), 0)::float AS total_ordenes
    FROM invoices i
    LEFT JOIN ordenes o ON o.global_invoice_id = i.id AND o.estado != 'cancelado'
    WHERE i.tenant_id = $1
      AND i.status = 'stamped'
      AND i.receptor_rfc = '${RFC_GLOBAL}'
      AND (i.fecha AT TIME ZONE '${TZ_MX}')::date >= $2::date
      AND (i.fecha AT TIME ZONE '${TZ_MX}')::date <= $3::date
      ${sucClauseGlob}
    GROUP BY i.id, i.serie, i.folio, i.uuid_fiscal,
             i.receptor_rfc, i.receptor_nombre,
             i.subtotal, i.total_impuestos, i.total,
             i.forma_pago, i.fecha
    ORDER BY i.fecha, i.serie, i.folio
  `, globParams)

  // ── Facturas individuales (RFC específico) ────────────────────────────────
  const indParams: unknown[] = [...baseParams]
  let sucClauseInd = ''
  if (sucursalId) {
    indParams.push(sucursalId)
    sucClauseInd = `AND i.id IN (
      SELECT invoice_id FROM ordenes
      WHERE sucursal_id = $${indParams.length} AND tenant_id = $1 AND invoice_id IS NOT NULL
    )`
  }

  const { rows: individuales } = await pool.query(`
    SELECT
      i.id, i.serie, i.folio, i.uuid_fiscal,
      i.receptor_rfc, i.receptor_nombre,
      i.subtotal::float, i.total_impuestos::float, i.total::float,
      i.forma_pago,
      to_char(i.fecha AT TIME ZONE '${TZ_MX}', 'YYYY-MM-DD') AS fecha
    FROM invoices i
    WHERE i.tenant_id = $1
      AND i.status = 'stamped'
      AND i.receptor_rfc != '${RFC_GLOBAL}'
      AND (i.fecha AT TIME ZONE '${TZ_MX}')::date >= $2::date
      AND (i.fecha AT TIME ZONE '${TZ_MX}')::date <= $3::date
      ${sucClauseInd}
    ORDER BY i.fecha, i.serie, i.folio
  `, indParams)

  // ── Gastos de caja chica del periodo ─────────────────────────────────────
  const gastoParams: unknown[] = [...baseParams]
  let sucClauseGasto = ''
  if (sucursalId) {
    gastoParams.push(sucursalId)
    sucClauseGasto = `AND sucursal_id = $${gastoParams.length}`
  }

  const { rows: gastos } = await pool.query(`
    SELECT concepto, monto::float, categoria
    FROM gastos_caja_chica
    WHERE tenant_id = $1
      AND (fecha AT TIME ZONE '${TZ_MX}')::date >= $2::date
      AND (fecha AT TIME ZONE '${TZ_MX}')::date <= $3::date
      ${sucClauseGasto}
    ORDER BY fecha
  `, gastoParams)

  return NextResponse.json({
    individuales: individuales.map(r => ({ ...r, forma_pago_label: FORMAS_PAGO[r.forma_pago] ?? r.forma_pago })),
    globales:     globales.map(r => ({ ...r, forma_pago_label: FORMAS_PAGO[r.forma_pago] ?? r.forma_pago })),
    gastos,
  })
}
