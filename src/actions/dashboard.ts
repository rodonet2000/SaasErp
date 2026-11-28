'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type {
  DashboardQueryFilters,
  DashboardMetrics,
  SucursalMetric,
  ZonaPacientesMetric,
  CategoriasMetric,
} from '@/features/dashboard/types/dashboard.types'

export async function getDashboardMetrics(
  filters: DashboardQueryFilters
): Promise<DashboardMetrics> {
  const session = await getSession()
  if (!session) redirect('/login')

  const { tenantId } = session
  const { fechaDesde, fechaHasta, sucursalId } = filters

  const sucursalClause = sucursalId ? 'AND o.sucursal_id = $4' : ''
  const sucursalParam = sucursalId ? [sucursalId] : []
  const baseParams = [tenantId, fechaDesde, fechaHasta, ...sucursalParam]

  const [globalesRes, porSucursalRes, porZonaRes, doctoresActivosRes, categoriasRes] = await Promise.all([
    // 1. Totales globales: pacientes únicos y meses con actividad
    pool.query<{ total_pacientes: string; meses_activos: string }>(
      `SELECT
         COUNT(DISTINCT o.paciente_id)::text               AS total_pacientes,
         COUNT(DISTINCT DATE_TRUNC('month', o.fecha))::text AS meses_activos
       FROM ordenes o
       JOIN orden_items oi ON oi.orden_id = o.id
       WHERE o.tenant_id = $1
         AND o.fecha BETWEEN $2 AND $3
         AND o.estado != 'cancelado'
         ${sucursalClause}`,
      baseParams
    ),

    // 2. Pacientes y estudios por sucursal
    pool.query<{ sucursal_id: string; nombre: string; pacientes: string; estudios: string }>(
      `SELECT
         o.sucursal_id,
         s.nombre,
         COUNT(DISTINCT o.paciente_id)::text  AS pacientes,
         COALESCE(SUM(oi.cantidad), 0)::text  AS estudios
       FROM ordenes o
       JOIN sucursales s   ON s.id = o.sucursal_id
       JOIN orden_items oi ON oi.orden_id = o.id
       WHERE o.tenant_id = $1
         AND o.fecha BETWEEN $2 AND $3
         AND o.estado != 'cancelado'
         ${sucursalClause}
       GROUP BY o.sucursal_id, s.nombre
       ORDER BY pacientes DESC`,
      baseParams
    ),

    // 3. Pacientes únicos por zona geográfica
    pool.query<{ zona: string; pacientes: string }>(
      `SELECT
         COALESCE(z.nombre, 'Sin zona')       AS zona,
         COUNT(DISTINCT o.paciente_id)::text  AS pacientes
       FROM ordenes o
       JOIN doctores d ON d.id = o.doctor_id
       LEFT JOIN zonas_geograficas z ON z.id = d.zona_id
       WHERE o.tenant_id = $1
         AND o.fecha BETWEEN $2 AND $3
         AND o.estado != 'cancelado'
         ${sucursalClause}
       GROUP BY z.nombre
       ORDER BY pacientes DESC`,
      baseParams
    ),

    // 4. Doctores activos (con actividad en el período)
    pool.query<{ total: string }>(
      `SELECT COUNT(DISTINCT o.doctor_id)::text AS total
       FROM ordenes o
       WHERE o.tenant_id = $1
         AND o.fecha BETWEEN $2 AND $3
         AND o.estado != 'cancelado'
         ${sucursalClause}`,
      baseParams
    ),

    // 5. Totales por categoría de estudio (mismas categorías del reporte Totales x Día)
    pool.query<{ categoria: string; cantidad: string }>(
      `SELECT e.categoria, COALESCE(SUM(oi.cantidad), 0)::text AS cantidad
       FROM orden_items oi
       JOIN ordenes o  ON o.id = oi.orden_id
       JOIN estudios e ON e.id = oi.estudio_id
       WHERE o.tenant_id = $1
         AND o.fecha BETWEEN $2 AND $3
         AND o.estado != 'cancelado'
         AND e.categoria IS NOT NULL
         ${sucursalClause}
       GROUP BY e.categoria`,
      baseParams
    ),
  ])

  const g = globalesRes.rows[0] ?? { total_pacientes: '0', meses_activos: '0' }
  const totalPacientes     = parseInt(g.total_pacientes, 10)
  const doctoresActivos    = parseInt(doctoresActivosRes.rows[0]?.total ?? '0', 10)

  const porSucursal: SucursalMetric[] = porSucursalRes.rows.map(r => ({
    sucursal_id: r.sucursal_id,
    nombre:      r.nombre,
    pacientes:   parseInt(r.pacientes, 10),
    estudios:    parseInt(r.estudios, 10),
  }))

  const porZona: ZonaPacientesMetric[] = porZonaRes.rows.map(r => ({
    zona:      r.zona,
    pacientes: parseInt(r.pacientes, 10),
  }))

  const categorias: CategoriasMetric = { tomo: 0, escaneo: 0, guia: 0, modelo_3d: 0 }
  for (const row of categoriasRes.rows) {
    if (row.categoria in categorias) {
      categorias[row.categoria as keyof CategoriasMetric] = parseInt(row.cantidad, 10)
    }
  }

  return {
    totalPacientes,
    doctoresActivos,
    categorias,
    porSucursal,
    porZona,
  }
}
