export interface ReporteServicioRow {
  servicio: string
  total_pacientes: number
  total_ingresos: number
}

export type ModoReporte = 'diario' | 'mensual'

export interface FiltrosReporteDiario {
  sucursalId: string
  fecha: string           // YYYY-MM-DD
}

export interface FiltrosReporteMensual {
  sucursalId: string
  anio: number
  mes: number             // 1–12
}

// ── Reportes de Doctores ──────────────────────────────────────

export interface ReporteZonaRow {
  zona: string
  total_doctores: number
  total_pacientes: number
  total_ingresos: number
}

export interface ReporteFidelizacionRow {
  nivel: string
  total_doctores: number
  total_pacientes: number
  total_ingresos: number
  promedio_visitas_por_doctor: number
}

export interface ReporteRiesgoRow {
  id: string
  nombre: string
  nivel: string
  zona: string | null
  asesor: string | null
  ultima_visita: string | null
}
