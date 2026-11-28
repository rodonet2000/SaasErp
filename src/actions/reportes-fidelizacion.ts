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

// ─────────────────────────────────────────────────────────────────────────────
// Configuración de niveles
// ─────────────────────────────────────────────────────────────────────────────
export interface NivelConfig {
  id: string
  nombre: string
  label: string
  icono: string
  color_badge: string
  ingreso_minimo: number
  ingreso_maximo: number | null
  orden: number
  is_active: boolean
}

export async function getNivelesConfig(): Promise<NivelConfig[]> {
  const session = await requireSession()
  const { rows } = await pool.query(
    `SELECT id, nombre, label, icono, color_badge, ingreso_minimo::float, ingreso_maximo::float,
            orden, is_active
     FROM nivel_fidelizacion_config
     WHERE tenant_id = $1
     ORDER BY orden`,
    [session.tenantId]
  )
  return rows
}

export async function updateNivelConfig(
  id: string,
  data: { ingreso_minimo: number; ingreso_maximo: number | null; label: string; icono: string }
) {
  const session = await requireSession()
  if (session.role !== 'direccion') return { error: 'Solo Dirección puede modificar niveles' }
  await pool.query(
    `UPDATE nivel_fidelizacion_config
     SET label=$1, icono=$2, ingreso_minimo=$3, ingreso_maximo=$4, updated_at=now()
     WHERE id=$5 AND tenant_id=$6`,
    [data.label, data.icono, data.ingreso_minimo, data.ingreso_maximo, id, session.tenantId]
  )
  return { ok: true }
}

// ─────────────────────────────────────────────────────────────────────────────
// Reporte por Nivel
// Doctor + actividad mes a mes en un año para un nivel dado
// Nivel determinado por promedio mensual de ingresos del año
// ─────────────────────────────────────────────────────────────────────────────
export interface DoctorMesData {
  mes: number
  pacientes: number
  importe: number
}

export interface DoctorReporteNivel {
  doctor_id: string
  doctor_nombre: string
  avg_mensual: number
  total_pacientes: number
  total_importe: number
  meses: DoctorMesData[]   // array de 12 elementos (mes 1-12), vacíos si sin datos
}

export async function getReportePorNivel(
  anio: number,
  nivelNombre: string
): Promise<{ nivel: NivelConfig | null; doctores: DoctorReporteNivel[] }> {
  const session = await requireSession()
  const tid = session.tenantId

  // Obtener configuración del nivel
  const { rows: nivelRows } = await pool.query<NivelConfig>(
    `SELECT id, nombre, label, icono, color_badge,
            ingreso_minimo::float, ingreso_maximo::float, orden, is_active
     FROM nivel_fidelizacion_config
     WHERE tenant_id=$1 AND nombre=$2`,
    [tid, nivelNombre]
  )
  const nivel = nivelRows[0] ?? null
  if (!nivel) return { nivel: null, doctores: [] }

  // Actividad mensual por doctor en el año
  const { rows } = await pool.query(
    `WITH meses AS (
       SELECT d.id AS doctor_id, d.nombre AS doctor_nombre,
              EXTRACT(MONTH FROM o.fecha)::int AS mes,
              COUNT(DISTINCT o.paciente_id)::int AS pacientes,
              COALESCE(SUM(o.total), 0)::float AS importe
       FROM doctores d
       JOIN ordenes o ON o.doctor_id = d.id AND o.estado != 'cancelado'
                      AND EXTRACT(YEAR FROM o.fecha) = $2
                      AND o.tenant_id = $1
       WHERE d.tenant_id = $1
       GROUP BY d.id, d.nombre, EXTRACT(MONTH FROM o.fecha)
     ),
     totales AS (
       SELECT doctor_id,
              MAX(doctor_nombre) AS doctor_nombre,
              AVG(importe)::float   AS avg_mensual,
              SUM(pacientes)::int   AS total_pacientes,
              SUM(importe)::float   AS total_importe
       FROM meses
       GROUP BY doctor_id
     ),
     nivel_cfg AS (
       SELECT ingreso_minimo::float, ingreso_maximo::float
       FROM nivel_fidelizacion_config
       WHERE tenant_id = $1 AND nombre = $3
     )
     SELECT t.doctor_id, t.doctor_nombre, t.avg_mensual, t.total_pacientes, t.total_importe,
            json_agg(json_build_object('mes', m.mes, 'pacientes', m.pacientes, 'importe', m.importe)
                     ORDER BY m.mes) AS detalle
     FROM totales t
     JOIN meses m ON m.doctor_id = t.doctor_id
     JOIN nivel_cfg nc ON t.avg_mensual >= nc.ingreso_minimo
       AND (nc.ingreso_maximo IS NULL OR t.avg_mensual <= nc.ingreso_maximo)
     GROUP BY t.doctor_id, t.doctor_nombre, t.avg_mensual, t.total_pacientes, t.total_importe
     ORDER BY t.total_importe DESC`,
    [tid, anio, nivelNombre]
  )

  const doctores: DoctorReporteNivel[] = rows.map(r => {
    // Construir array de 12 meses (rellenar con 0 los meses sin actividad)
    const byMes: Record<number, DoctorMesData> = {}
    for (const d of (r.detalle as DoctorMesData[])) byMes[d.mes] = d
    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: i + 1,
      pacientes: byMes[i + 1]?.pacientes ?? 0,
      importe: byMes[i + 1]?.importe ?? 0,
    }))
    return {
      doctor_id: r.doctor_id,
      doctor_nombre: r.doctor_nombre,
      avg_mensual: r.avg_mensual,
      total_pacientes: r.total_pacientes,
      total_importe: r.total_importe,
      meses,
    }
  })

  return { nivel, doctores }
}

// ─────────────────────────────────────────────────────────────────────────────
// Reporte Resumen
// ─────────────────────────────────────────────────────────────────────────────
export interface TopDoctor {
  doctor_nombre: string
  importe: number
  pacientes: number
}

export interface NivelChange {
  doctor_nombre: string
  nivel_anterior: string
  nivel_actual: string
  mes: number
  anio: number
}

export interface BajaActividad {
  doctor_nombre: string
  nivel: string
  importe: number
  mes: number
}

export interface ReporteResumenData {
  topPorNivel: Record<string, { mesActual: TopDoctor[]; mesAnterior: TopDoctor[] }>
  cambiosNivel: NivelChange[]
  bajaActividad: Record<string, BajaActividad[]>
}

export async function getReporteResumen(anio: number, mes: number): Promise<ReporteResumenData> {
  const session = await requireSession()
  const tid = session.tenantId

  const mesAnterior = mes === 1 ? 12 : mes - 1
  const anioAnterior = mes === 1 ? anio - 1 : anio

  // Función auxiliar: top 5 doctores por nivel en un mes dado
  async function getTop5PorMes(a: number, m: number) {
    const { rows } = await pool.query(
      `WITH ingresos AS (
         SELECT d.id, d.nombre, SUM(o.total)::float AS importe,
                COUNT(DISTINCT o.paciente_id)::int AS pacientes
         FROM doctores d
         JOIN ordenes o ON o.doctor_id=d.id AND o.estado!='cancelado'
                       AND EXTRACT(YEAR FROM o.fecha)=$2
                       AND EXTRACT(MONTH FROM o.fecha)=$3
                       AND o.tenant_id=$1
         WHERE d.tenant_id=$1
         GROUP BY d.id, d.nombre
       )
       SELECT i.id, i.nombre, i.importe, i.pacientes, nc.nombre AS nivel
       FROM ingresos i
       JOIN nivel_fidelizacion_config nc ON nc.tenant_id=$1
         AND i.importe >= nc.ingreso_minimo
         AND (nc.ingreso_maximo IS NULL OR i.importe <= nc.ingreso_maximo)
       ORDER BY nc.orden, i.importe DESC`,
      [tid, a, m]
    )
    // Agrupar por nivel y tomar top 5
    const grouped: Record<string, TopDoctor[]> = {}
    for (const r of rows) {
      if (!grouped[r.nivel]) grouped[r.nivel] = []
      if (grouped[r.nivel].length < 5) {
        grouped[r.nivel].push({ doctor_nombre: r.nombre, importe: r.importe, pacientes: r.pacientes })
      }
    }
    return grouped
  }

  const [actual, anterior] = await Promise.all([
    getTop5PorMes(anio, mes),
    getTop5PorMes(anioAnterior, mesAnterior),
  ])

  // Combinar por nivel
  const { rows: nivelesRows } = await pool.query(
    `SELECT nombre FROM nivel_fidelizacion_config WHERE tenant_id=$1 ORDER BY orden`,
    [tid]
  )
  const topPorNivel: ReporteResumenData['topPorNivel'] = {}
  for (const { nombre } of nivelesRows) {
    topPorNivel[nombre] = {
      mesActual:   actual[nombre]   ?? [],
      mesAnterior: anterior[nombre] ?? [],
    }
  }

  // Cambios de nivel: doctores en nivel distinto entre mesActual y mesAnterior
  const cambiosNivel: NivelChange[] = []
  const allIds = new Set([
    ...Object.values(actual).flatMap(d => d.map(x => x.doctor_nombre)),
    ...Object.values(anterior).flatMap(d => d.map(x => x.doctor_nombre)),
  ])
  for (const nombre of allIds) {
    const nA = Object.entries(anterior).find(([, list]) => list.some(x => x.doctor_nombre === nombre))?.[0]
    const nC = Object.entries(actual).find(([, list]) => list.some(x => x.doctor_nombre === nombre))?.[0]
    if (nA && nC && nA !== nC) {
      cambiosNivel.push({ doctor_nombre: nombre, nivel_anterior: nA, nivel_actual: nC, mes, anio })
    }
  }

  // Baja actividad: doctores PLATINO/ORO/PLATA con importe < mínimo de su nivel
  const { rows: bajaRows } = await pool.query(
    `WITH ing AS (
       SELECT d.nombre, SUM(o.total)::float AS importe
       FROM doctores d
       JOIN ordenes o ON o.doctor_id=d.id AND o.estado!='cancelado'
                     AND EXTRACT(YEAR FROM o.fecha)=$2
                     AND EXTRACT(MONTH FROM o.fecha)=$3
                     AND o.tenant_id=$1
       WHERE d.tenant_id=$1
       GROUP BY d.nombre
     ),
     prev_nivel AS (
       SELECT d.nombre,
         (SELECT nc.nombre FROM nivel_fidelizacion_config nc
          WHERE nc.tenant_id=$1
            AND prev.importe >= nc.ingreso_minimo
            AND (nc.ingreso_maximo IS NULL OR prev.importe <= nc.ingreso_maximo)
          LIMIT 1) AS nivel
       FROM doctores d
       JOIN (
         SELECT doctor_id, SUM(total)::float AS importe
         FROM ordenes
         WHERE tenant_id=$1 AND estado!='cancelado'
           AND EXTRACT(YEAR FROM fecha)=$4 AND EXTRACT(MONTH FROM fecha)=$5
         GROUP BY doctor_id
       ) prev ON prev.doctor_id=d.id
       WHERE d.tenant_id=$1
     )
     SELECT pn.nombre, pn.nivel, COALESCE(ing.importe,0) AS importe
     FROM prev_nivel pn
     LEFT JOIN ing ON ing.nombre=pn.nombre
     WHERE pn.nivel IN ('platino','oro','plata')
       AND COALESCE(ing.importe,0) < (
         SELECT ingreso_minimo FROM nivel_fidelizacion_config WHERE tenant_id=$1 AND nombre=pn.nivel
       )
     ORDER BY pn.nivel, importe`,
    [tid, anio, mes, anioAnterior, mesAnterior]
  )

  const bajaActividad: Record<string, BajaActividad[]> = {}
  for (const r of bajaRows) {
    if (!bajaActividad[r.nivel]) bajaActividad[r.nivel] = []
    bajaActividad[r.nivel].push({ doctor_nombre: r.nombre, nivel: r.nivel, importe: r.importe, mes })
  }

  return { topPorNivel, cambiosNivel, bajaActividad }
}
