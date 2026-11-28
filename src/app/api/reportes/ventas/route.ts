import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })
  if (session.role === 'asesor') return NextResponse.json([], { status: 403 })

  const p = req.nextUrl.searchParams
  const fechaInicio = p.get('fecha_inicio') ?? new Date().toISOString().split('T')[0]
  const fechaFin   = p.get('fecha_fin')    ?? fechaInicio
  const sucursalId = p.get('sucursal_id') ?? ''

  const params: unknown[] = [session.tenantId, fechaInicio, fechaFin]
  let sucursalClause = ''
  if (sucursalId) {
    params.push(sucursalId)
    sucursalClause = `AND o.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query(
    `SELECT
       o.id,
       o.fecha,
       o.folio_ticket,
       o.metodo_pago,
       o.descuento   AS orden_descuento,
       o.total,
       pac.nombre    AS paciente_nombre,
       doc.nombre    AS doctor_nombre,
       s.nombre                            AS sucursal_nombre,
       COALESCE(inv.serie,  ginv.serie)   AS factura_serie,
       COALESCE(inv.folio,  ginv.folio)   AS factura_folio,
       json_agg(
         json_build_object(
           'codigo',   COALESCE(e.clave_sat, ''),
           'concepto', e.nombre,
           'cantidad', oi.cantidad,
           'descuento', oi.descuento_unitario,
           'importe',   oi.importe
         )
         ORDER BY e.nombre
       ) AS items
     FROM ordenes o
     JOIN pacientes   pac ON pac.id = o.paciente_id
     JOIN doctores    doc ON doc.id = o.doctor_id
     JOIN orden_items oi  ON oi.orden_id = o.id
     JOIN estudios    e   ON e.id = oi.estudio_id
     LEFT JOIN sucursales s    ON s.id    = o.sucursal_id
     LEFT JOIN invoices   inv  ON inv.id  = o.invoice_id
     LEFT JOIN invoices   ginv ON ginv.id = o.global_invoice_id
     WHERE o.tenant_id = $1
       ${sucursalClause}
       AND o.estado   != 'cancelado'
       AND o.fecha >= $2::date
       AND o.fecha <  ($3::date + INTERVAL '1 day')
     GROUP BY o.id, o.fecha, o.folio_ticket, o.metodo_pago,
              o.descuento, o.total, pac.nombre, doc.nombre, s.nombre,
              inv.serie, inv.folio, ginv.serie, ginv.folio
     ORDER BY o.metodo_pago, o.fecha, o.folio_ticket NULLS LAST`,
    params
  )

  return NextResponse.json(rows)
}
