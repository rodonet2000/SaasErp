export interface DashboardQueryFilters {
  fechaDesde: string    // YYYY-MM-DD
  fechaHasta: string    // YYYY-MM-DD
  sucursalId?: string   // undefined = todas las sucursales
}

export interface SucursalMetric {
  sucursal_id: string
  nombre: string
  pacientes: number
  estudios: number
}

export interface ZonaPacientesMetric {
  zona: string
  pacientes: number
}

export interface CategoriasMetric {
  tomo: number
  escaneo: number
  guia: number
  modelo_3d: number
}

export interface DashboardMetrics {
  totalPacientes: number
  doctoresActivos: number
  categorias: CategoriasMetric
  porSucursal: SucursalMetric[]
  porZona: ZonaPacientesMetric[]
}
