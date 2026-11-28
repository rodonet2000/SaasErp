'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type { ReporteServicioRow } from '@/features/reportes/types/reportes.types'

async function requireSession() {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}


export async function getReporteDiarioPorServicio(
  sucursalId: string,
  fecha: string
): Promise<ReporteServicioRow[]> {
  const session = await requireSession()

  const hasSucursal = Boolean(sucursalId)
  const sucursalClause = hasSucursal ? 'AND o.sucursal_id = $2' : ''
  const fechaParam = hasSucursal ? '$3' : '$2'

  const params: unknown[] = [session.tenantId]
  if (hasSucursal) params.push(sucursalId)
  params.push(fecha)

  const { rows } = await pool.query<ReporteServicioRow>(
    `SELECT
       e.nombre                            AS servicio,
       COUNT(DISTINCT o.paciente_id)::int  AS total_pacientes,
       COALESCE(SUM(oi.importe), 0)::float AS total_ingresos
     FROM ordenes o
     JOIN orden_items oi ON oi.orden_id = o.id
     JOIN estudios e     ON e.id = oi.estudio_id
     WHERE o.tenant_id = $1
       ${sucursalClause}
       AND o.estado   != 'cancelado'
       AND o.fecha = ${fechaParam}::date
     GROUP BY e.id, e.nombre
     ORDER BY total_ingresos DESC`,
    params
  )
  return rows
}

export async function getReporteMensualPorServicio(
  sucursalId: string,
  anio: number,
  mes: number
): Promise<ReporteServicioRow[]> {
  const session = await requireSession()

  const hasSucursal = Boolean(sucursalId)
  const sucursalClause = hasSucursal ? 'AND o.sucursal_id = $2' : ''
  const fechaParam = hasSucursal ? '$3' : '$2'
  const fechaInicio = `${anio}-${String(mes).padStart(2, '0')}-01`

  const params: unknown[] = [session.tenantId]
  if (hasSucursal) params.push(sucursalId)
  params.push(fechaInicio)

  const { rows } = await pool.query<ReporteServicioRow>(
    `SELECT
       e.nombre                            AS servicio,
       COUNT(DISTINCT o.paciente_id)::int  AS total_pacientes,
       COALESCE(SUM(oi.importe), 0)::float AS total_ingresos
     FROM ordenes o
     JOIN orden_items oi ON oi.orden_id = o.id
     JOIN estudios e     ON e.id = oi.estudio_id
     WHERE o.tenant_id = $1
       ${sucursalClause}
       AND o.estado   != 'cancelado'
       AND o.fecha >= ${fechaParam}::date
       AND o.fecha <  (${fechaParam}::date + INTERVAL '1 month')
     GROUP BY e.id, e.nombre
     ORDER BY total_ingresos DESC`,
    params
  )
  return rows
}
