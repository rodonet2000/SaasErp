// ============================================================================
// PORTAL DEL DOCTOR — Tipos TypeScript
// ============================================================================

export type TierMembresia = 'esencial' | 'oro' | 'platino'
export type StatusMembresia = 'activa' | 'suspendida' | 'cancelada' | 'vencida'
export type StatusCita = 'agendada' | 'confirmada' | 'atendida' | 'cancelada' | 'reagendada'
export type TipoArchivo =
  | 'pdf_reporte' | 'dicom' | 'imagen' | 'modelo_3d' | 'otro'
  | 'url_wetransfer' | 'jpg' | 'pdf' | 'zip_romexis' | 'ondemand' | 'fotos'
export type TipoEstudio = 'CBCT' | 'Panorámica' | 'iTero' | 'Modelo 3D' | 'Radiografía' | 'Otro'

// Tracker de estado del estudio (mapeado desde ordenes.estado)
export type EstadoTracker =
  | 'cita_agendada'     // Cita confirmada en la clínica
  | 'paciente_atendido' // Paciente asistió y estudio fue tomado
  | 'en_proceso'        // Estudio siendo procesado
  | 'listo'             // Estudio y reporte disponibles para descarga

// ============================================================================
// Entidades principales del portal
// ============================================================================

export interface DoctorMembresia {
  id: string
  tenant_id: string
  doctor_id: string
  tier: TierMembresia
  status: StatusMembresia
  fecha_inicio: string
  fecha_vence: string | null
  notas: string | null
  created_at: string
  updated_at: string
}

export interface HorarioDisponible {
  id: string
  tenant_id: string
  sucursal_id: string
  fecha: string
  hora_inicio: string
  hora_fin: string
  capacidad: number
  ocupados: number
  is_blocked: boolean
  // Join
  sucursal?: { nombre: string }
}

export interface Cita {
  id: string
  tenant_id: string
  doctor_id: string
  sucursal_id: string
  horario_id: string | null
  paciente_nombre: string
  paciente_telefono: string | null
  paciente_fecha_nacimiento: string | null
  tipo_estudio: string
  notas_clinicas: string | null
  status: StatusCita
  fecha_hora: string
  cancelacion_motivo: string | null
  cancelado_por: string | null
  orden_id: string | null
  created_at: string
  updated_at: string
  // Joins
  sucursal?: { nombre: string; direccion: string | null }
  orden?: { estado: string; fecha_entrega: string | null }
}

export interface EstudioArchivo {
  id: string
  tenant_id: string
  orden_id: string
  tipo: TipoArchivo
  nombre: string
  url: string
  size_kb: number | null
  storage_key?: string | null
  mime_type?: string | null
  created_at: string
}

export interface CasoClinico {
  id: string
  tenant_id: string
  titulo: string
  descripcion: string | null
  tipo_estudio: string | null
  contenido: string | null
  imagen_portada: string | null
  archivos_urls: string[] | null
  tags: string[] | null
  is_published: boolean
  publicado_en: string | null
  created_at: string
  updated_at: string
}

// ============================================================================
// Tipos compuestos para UI
// ============================================================================

// Estudio visto desde el portal del doctor
export interface EstudioPortal {
  orden_id: string
  fecha: string
  paciente_nombre: string
  tipo_estudio: string
  sucursal_nombre: string
  estado: EstadoTracker
  archivos: EstudioArchivo[]
  // Solo Platino tiene acceso ilimitado; Oro/Esencial ven últimos 90 días
  locked?: boolean
}

// Reporte mensual de actividad
export interface ReporteMensual {
  mes: string        // 'YYYY-MM'
  total_pacientes: number
  estudios_por_tipo: { tipo: string; cantidad: number }[]
  sucursal_principal: string
  vs_mes_anterior: number  // % change
}

// Reporte trimestral
export interface ReporteTrimestral {
  trimestre: string   // 'Q1 2026'
  total_pacientes: number
  vs_trimestre_anterior: number
  estudio_mas_solicitado: string
  meses: ReporteMensual[]
}

// Datos para el indicador de tier (Platino)
export interface TierProgress {
  tier_actual: TierMembresia
  estudios_periodo: number
  fecha_vence: string | null
  // Progreso hacia el siguiente nivel (si aplica)
  siguiente_tier: TierMembresia | null
  estudios_necesarios: number | null
  porcentaje: number
}

// ============================================================================
// Permisos por tier (tabla de acceso)
// ============================================================================
export const TIER_PERMISSIONS: Record<TierMembresia, {
  agendamiento: boolean
  estudios_recientes: boolean      // últimos 90 días
  historial_ilimitado: boolean     // todos los estudios
  busqueda_avanzada: boolean
  tracker: boolean
  reporte_mensual: boolean
  reporte_trimestral: boolean
  tier_progress: boolean
  biblioteca_casos: boolean
  descarga_pdf: boolean
}> = {
  esencial: {
    agendamiento: true,
    estudios_recientes: true,
    historial_ilimitado: false,
    busqueda_avanzada: false,
    tracker: true,
    reporte_mensual: false,
    reporte_trimestral: false,
    tier_progress: false,
    biblioteca_casos: false,
    descarga_pdf: true,
  },
  oro: {
    agendamiento: true,
    estudios_recientes: true,
    historial_ilimitado: true,
    busqueda_avanzada: false,
    tracker: true,
    reporte_mensual: true,
    reporte_trimestral: false,
    tier_progress: false,
    biblioteca_casos: false,
    descarga_pdf: true,
  },
  platino: {
    agendamiento: true,
    estudios_recientes: true,
    historial_ilimitado: true,
    busqueda_avanzada: true,
    tracker: true,
    reporte_mensual: true,
    reporte_trimestral: true,
    tier_progress: true,
    biblioteca_casos: true,
    descarga_pdf: true,
  },
}

export const TIER_LABELS: Record<TierMembresia, string> = {
  esencial: 'Esencial',
  oro: 'Oro',
  platino: 'Platino',
}

export const TIER_COLORS: Record<TierMembresia, { bg: string; text: string; border: string }> = {
  esencial: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300' },
  oro:      { bg: 'bg-amber-50',  text: 'text-amber-700', border: 'border-amber-300' },
  platino:  { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-400' },
}

export const TIPOS_ESTUDIO: TipoEstudio[] = [
  'CBCT', 'Panorámica', 'iTero', 'Modelo 3D', 'Radiografía', 'Otro',
]

export const ESTADOS_TRACKER: Record<EstadoTracker, { label: string; descripcion: string; step: number }> = {
  cita_agendada:     { label: 'Cita Agendada',      descripcion: 'El paciente tiene cita confirmada en la clínica', step: 1 },
  paciente_atendido: { label: 'Paciente Atendido',   descripcion: 'El paciente asistió y el estudio fue tomado', step: 2 },
  en_proceso:        { label: 'En Proceso',          descripcion: 'El estudio está siendo procesado', step: 3 },
  listo:             { label: 'Listo',               descripcion: 'Estudio y reporte disponibles para descarga', step: 4 },
}

// Mapa desde ordenes.estado al estado del tracker
export function mapOrdenEstadoToTracker(estadoOrden: string, tieneCita: boolean): EstadoTracker {
  if (estadoOrden === 'entregado') return 'listo'
  if (estadoOrden === 'en_proceso') return 'en_proceso'
  if (estadoOrden === 'pendiente') return 'paciente_atendido'
  if (tieneCita) return 'cita_agendada'
  return 'cita_agendada'
}
