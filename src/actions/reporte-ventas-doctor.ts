'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

async function requireSession() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion' && session.role !== 'asesor' && session.role !== 'coordinador') redirect('/dashboard')
  return session
}

export interface VentaItem {
  cantidad: number
  concepto: string
  descuento: number
  importe: number
}

export interface VentaDoctor {
  doctor_nombre: string
  items: VentaItem[]
  total_cantidad: number
  total_descuento: number
  total_importe: number
}

export interface ReporteVentasData {
  sucursal_nombre: string
  fecha_inicio: string
  fecha_fin: string
  doctores: VentaDoctor[]
  grand_total_cantidad: number
  grand_total_descuento: number
  grand_total_importe: number
  top_doctores: { doctor_nombre: string; total_cantidad: number; total_descuento: number; total_importe: number }[]
}

export async function getReporteVentasDoctor(
  fechaInicio: string,
  fechaFin: string,
  sucursalId?: string
): Promise<ReporteVentasData> {
  const session = await requireSession()
  const tid = session.tenantId

  // Obtener nombre de sucursal
  let sucursalNombre = 'Todas las sucursales'
  if (sucursalId) {
    const { rows: sr } = await pool.query(
      "SELECT nombre FROM sucursales WHERE id=$1 AND tipo='sucursal'",
      [sucursalId]
    )
    sucursalNombre = sr[0]?.nombre ?? sucursalNombre
  }

  const sucursalClause = sucursalId ? 'AND o.sucursal_id = $4' : ''
  const params: unknown[] = sucursalId
    ? [tid, fechaInicio, fechaFin + ' 23:59:59', sucursalId]
    : [tid, fechaInicio, fechaFin + ' 23:59:59']

  // Detalle por doctor y línea de orden_items
  const { rows } = await pool.query(
    `SELECT
       COALESCE(d.nombre, 'A Quien Corresponda') AS doctor_nombre,
       oi.cantidad,
       COALESCE(e.nombre, 'Servicio')            AS concepto,
       COALESCE(oi.descuento_unitario * oi.cantidad, 0)::float AS descuento,
       COALESCE(oi.importe, 0)::float            AS importe
     FROM ordenes o
     JOIN orden_items oi ON oi.orden_id = o.id AND oi.tenant_id = $1
     LEFT JOIN estudios e ON e.id = oi.estudio_id
     LEFT JOIN doctores d ON d.id = o.doctor_id
     WHERE o.tenant_id = $1
       AND o.estado   != 'cancelado'
       AND o.fecha    >= $2::timestamptz
       AND o.fecha    <= $3::timestamptz
       ${sucursalClause}
     ORDER BY COALESCE(d.nombre, 'A Quien Corresponda'), o.fecha, oi.id`,
    params
  )

  // Agrupar por doctor
  const doctorMap = new Map<string, VentaDoctor>()
  for (const row of rows) {
    const key = row.doctor_nombre
    if (!doctorMap.has(key)) {
      doctorMap.set(key, {
        doctor_nombre: key,
        items: [],
        total_cantidad: 0,
        total_descuento: 0,
        total_importe: 0,
      })
    }
    const doc = doctorMap.get(key)!
    doc.items.push({
      cantidad:  row.cantidad,
      concepto:  row.concepto,
      descuento: row.descuento,
      importe:   row.importe,
    })
    doc.total_cantidad  += row.cantidad
    doc.total_descuento += row.descuento
    doc.total_importe   += row.importe
  }

  const doctores = Array.from(doctorMap.values())

  const grand_total_cantidad  = doctores.reduce((s, d) => s + d.total_cantidad,  0)
  const grand_total_descuento = doctores.reduce((s, d) => s + d.total_descuento, 0)
  const grand_total_importe   = doctores.reduce((s, d) => s + d.total_importe,   0)

  // Ranking completo de doctores con movimientos en el período, ordenado por cantidad
  const top_doctores = [...doctores]
    .sort((a, b) => b.total_cantidad - a.total_cantidad)
    .map(d => ({
      doctor_nombre:   d.doctor_nombre,
      total_cantidad:  d.total_cantidad,
      total_descuento: d.total_descuento,
      total_importe:   d.total_importe,
    }))

  return {
    sucursal_nombre: sucursalNombre,
    fecha_inicio:    fechaInicio,
    fecha_fin:       fechaFin,
    doctores,
    grand_total_cantidad,
    grand_total_descuento,
    grand_total_importe,
    top_doctores,
  }
}
