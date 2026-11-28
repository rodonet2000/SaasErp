'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type {
  ReporteZonaRow,
  ReporteFidelizacionRow,
  ReporteRiesgoRow,
} from '@/features/reportes/types/reportes.types'

async function requireSession() {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

/** Construye fecha inicio del mes (YYYY-MM-01) y parámetros base */
function buildParams(tenantId: string, anio: number, mes: number, sucursalId?: string) {
  const fechaInicio = `${anio}-${String(mes).padStart(2, '0')}-01`
  const hasSucursal = Boolean(sucursalId)
  const sucursalClause = hasSucursal ? 'AND o.sucursal_id = $3' : ''
  const params: unknown[] = hasSucursal
    ? [tenantId, fechaInicio, sucursalId]
    : [tenantId, fechaInicio]
  return { fechaInicio, sucursalClause, params }
}

// ─────────────────────────────────────────────────────────
// 1. Reporte por Zona Geográfica
// ─────────────────────────────────────────────────────────
export async function getReporteDoctoresPorZona(
  anio: number,
  mes: number,
  sucursalId?: string
): Promise<ReporteZonaRow[]> {
  const session = await requireSession()
  const { sucursalClause, params } = buildParams(session.tenantId, anio, mes, sucursalId)

  const { rows } = await pool.query<ReporteZonaRow>(
    `SELECT
       COALESCE(z.nombre, 'Sin zona')       AS zona,
       COUNT(DISTINCT d.id)::int             AS total_doctores,
       COUNT(DISTINCT o.paciente_id)::int    AS total_pacientes,
       COALESCE(SUM(o.total), 0)::float      AS total_ingresos
     FROM doctores d
     LEFT JOIN zonas_geograficas z ON z.id = d.zona_id
     LEFT JOIN ordenes o
       ON  o.doctor_id  = d.id
       AND o.estado    != 'cancelado'
       AND o.tenant_id  = $1
       AND o.fecha >= $2::date
       AND o.fecha <  ($2::date + INTERVAL '1 month')
       ${sucursalClause}
     WHERE d.tenant_id = $1
     GROUP BY z.id, z.nombre
     ORDER BY total_ingresos DESC`,
    params
  )
  return rows
}

// ─────────────────────────────────────────────────────────
// 2. Reporte por Nivel de Fidelización
// ─────────────────────────────────────────────────────────
export async function getReporteDoctoresPorFidelizacion(
  anio: number,
  mes: number,
  sucursalId?: string
): Promise<ReporteFidelizacionRow[]> {
  const session = await requireSession()
  const { sucursalClause, params } = buildParams(session.tenantId, anio, mes, sucursalId)

  const { rows } = await pool.query<ReporteFidelizacionRow>(
    `SELECT
       vm.nivel_fidelizacion                                  AS nivel,
       COUNT(DISTINCT vm.id)::int                             AS total_doctores,
       COUNT(DISTINCT o.paciente_id)::int                     AS total_pacientes,
       COALESCE(SUM(o.total), 0)::float                       AS total_ingresos,
       ROUND(
         COUNT(DISTINCT o.paciente_id)::numeric
         / NULLIF(COUNT(DISTINCT vm.id), 0), 1
       )::float                                               AS promedio_visitas_por_doctor
     FROM view_doctores_metricas vm
     LEFT JOIN ordenes o
       ON  o.doctor_id  = vm.id
       AND o.estado    != 'cancelado'
       AND o.tenant_id  = $1
       AND o.fecha >= $2::date
       AND o.fecha <  ($2::date + INTERVAL '1 month')
       ${sucursalClause}
     WHERE vm.tenant_id = $1
       AND vm.nivel_fidelizacion IN ('platino', 'oro', 'plata', 'bronce', 'inactivo')
     GROUP BY vm.nivel_fidelizacion
     ORDER BY
       CASE vm.nivel_fidelizacion
         WHEN 'platino'  THEN 1
         WHEN 'oro'      THEN 2
         WHEN 'plata'    THEN 3
         WHEN 'bronce'   THEN 4
         WHEN 'inactivo' THEN 5
       END`,
    params
  )
  return rows
}

// ─────────────────────────────────────────────────────────
// 3. Reporte de Doctores en Riesgo
// ─────────────────────────────────────────────────────────
export async function getReporteDoctoresEnRiesgo(
  anio: number,
  mes: number,
  sucursalId?: string
): Promise<ReporteRiesgoRow[]> {
  const session = await requireSession()
  const { sucursalClause, params } = buildParams(session.tenantId, anio, mes, sucursalId)

  const { rows } = await pool.query<ReporteRiesgoRow>(
    `SELECT
       vm.id,
       vm.nombre,
       vm.nivel_fidelizacion  AS nivel,
       vm.zona_nombre         AS zona,
       vm.asesor_nombre       AS asesor,
       vm.ultima_visita
     FROM view_doctores_metricas vm
     WHERE vm.tenant_id = $1
       AND vm.nivel_fidelizacion IN ('platino', 'oro')
       AND NOT EXISTS (
         SELECT 1 FROM ordenes o
         WHERE o.doctor_id  = vm.id
           AND o.estado    != 'cancelado'
           AND o.tenant_id  = $1
           AND o.fecha >= $2::date
           AND o.fecha <  ($2::date + INTERVAL '1 month')
           ${sucursalClause}
       )
     ORDER BY
       CASE vm.nivel_fidelizacion WHEN 'platino' THEN 1 ELSE 2 END,
       vm.nombre`,
    params
  )
  return rows
}
