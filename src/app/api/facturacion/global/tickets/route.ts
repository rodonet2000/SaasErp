import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type { TicketElegible } from '@/features/facturacion-global/types/global-factura.types'

pool.query(
  `ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS global_invoice_id_anterior UUID REFERENCES invoices(id) ON DELETE SET NULL`
).catch(() => {})

export async function GET(request: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
      'SELECT role, tenant_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    const profile = profileRows[0] ?? null
    if (!profile || (profile.role !== 'direccion' && profile.role !== 'recepcion')) {
      return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })
    }

    const url = new URL(request.url)
    const fechaDesde  = url.searchParams.get('fechaDesde')
    const fechaHasta  = url.searchParams.get('fechaHasta')
    const metodoPago  = url.searchParams.get('metodoPago') ?? null   // null = todos
    const sucursalId  = url.searchParams.get('sucursalId') ?? null

    if (!fechaDesde || !fechaHasta) {
      return NextResponse.json({ error: 'fechaDesde y fechaHasta son requeridos' }, { status: 400 })
    }

    const params: unknown[] = [profile.tenant_id, fechaDesde, fechaHasta]
    let paramIdx = 4

    const methodFilter = metodoPago ? ` AND o.metodo_pago = $${paramIdx++}` : ''
    if (metodoPago) params.push(metodoPago)

    const sucursalFilter = sucursalId ? ` AND o.sucursal_id = $${paramIdx++}` : ''
    if (sucursalId) params.push(sucursalId)

    // Órdenes elegibles: pagadas (estado != cancelado), sin factura individual ni global.
    // Incluye tickets liberados de una factura global cancelada (global_invoice_id_anterior)
    // para poder volver a facturarlos y validar su total contra la factura cancelada.
    const ordenesRes = await pool.query<{
      orden_id: string
      folio_ticket: string | null
      fecha: string
      metodo_pago: string
      descuento: string
      total: string
      factura_anterior_id: string | null
      factura_anterior_serie: string | null
      factura_anterior_folio: number | null
      factura_anterior_total: string | null
    }>(
      `SELECT o.id AS orden_id, o.folio_ticket, o.fecha, o.metodo_pago, o.descuento, o.total,
              o.global_invoice_id_anterior AS factura_anterior_id,
              ginv.serie AS factura_anterior_serie,
              ginv.folio AS factura_anterior_folio,
              ginv.total AS factura_anterior_total
       FROM ordenes o
       LEFT JOIN invoices ginv ON ginv.id = o.global_invoice_id_anterior
       WHERE o.tenant_id = $1
         AND o.fecha >= $2
         AND o.fecha <= $3
         AND o.estado != 'cancelado'
         AND o.invoice_id IS NULL
         AND o.global_invoice_id IS NULL
         AND o.metodo_pago IS NOT NULL
         ${methodFilter}
         ${sucursalFilter}
       ORDER BY o.fecha ASC, o.created_at ASC`,
      params
    )

    if (ordenesRes.rows.length === 0) {
      return NextResponse.json({ tickets: [] })
    }

    const ordenIds = ordenesRes.rows.map(r => r.orden_id)

    // Items con datos fiscales de estudios
    const itemsRes = await pool.query<{
      orden_id: string
      descripcion: string
      clave_sat: string
      clave_unidad: string
      cantidad: string
      precio_unitario: string
      descuento_unitario: string
      importe: string
      iva_tasa: string
      objeto_imp: string
    }>(
      `SELECT
         oi.orden_id,
         COALESCE(e.nombre, 'SERVICIO DE IMAGENOLOGIA') AS descripcion,
         COALESCE(e.clave_sat, '86101500')               AS clave_sat,
         COALESCE(e.clave_unidad_sat, 'E48')             AS clave_unidad,
         oi.cantidad,
         oi.precio_unitario,
         oi.descuento_unitario,
         oi.importe,
         COALESCE(e.iva_tasa, 0.16)                      AS iva_tasa,
         COALESCE(e.objeto_imp, '02')                    AS objeto_imp
       FROM orden_items oi
       LEFT JOIN estudios e ON e.id = oi.estudio_id
       WHERE oi.orden_id = ANY($1)
         AND oi.tenant_id = $2`,
      [ordenIds, profile.tenant_id]
    )

    const itemsByOrden = new Map<string, typeof itemsRes.rows>()
    for (const row of itemsRes.rows) {
      const list = itemsByOrden.get(row.orden_id) ?? []
      list.push(row)
      itemsByOrden.set(row.orden_id, list)
    }

    const tickets: TicketElegible[] = ordenesRes.rows.map(o => ({
      orden_id: o.orden_id,
      folio_ticket: o.folio_ticket,
      fecha: o.fecha,
      metodo_pago: o.metodo_pago,
      descuento: Number(o.descuento),
      total: Number(o.total),
      factura_anterior: o.factura_anterior_id
        ? {
            id: o.factura_anterior_id,
            serie: o.factura_anterior_serie ?? '',
            folio: Number(o.factura_anterior_folio ?? 0),
            total: Number(o.factura_anterior_total ?? 0),
          }
        : null,
      items: (itemsByOrden.get(o.orden_id) ?? []).map(it => ({
        descripcion:        it.descripcion,
        clave_sat:          it.clave_sat,
        clave_unidad:       it.clave_unidad,
        cantidad:           Number(it.cantidad),
        precio_unitario:    Number(it.precio_unitario),
        descuento_unitario: Number(it.descuento_unitario),
        importe:            Number(it.importe),
        iva_tasa:           Number(it.iva_tasa),
        objeto_imp:         it.objeto_imp,
      })),
    }))

    return NextResponse.json({ tickets })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
