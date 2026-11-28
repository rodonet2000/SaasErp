// Roles
export type UserRole = 'direccion' | 'asesor' | 'coordinador' | 'recepcion' | 'administracion'

// Payment methods
// 'credito' (PRP-012): the order is billed to a convenio with credit terms and
// generates a `cobranza_documentos` row instead of collecting cash upfront.
export type MetodoPago =
  | 'efectivo'
  | 'transferencia'
  | 'tarjeta_debito'
  | 'tarjeta_credito'
  | 'credito'

// Order status
export type EstadoOrden = 'pendiente' | 'en_proceso' | 'entregado' | 'cancelado'

// Priority
export type Prioridad = 'normal' | 'urgente'

// Expense category
export type CategoriaGasto = 'renta' | 'internet' | 'proveedores' | 'limpieza' | 'papeleria' | 'otros'

// Doctor metrics
export type NivelFidelizacion = 'platino' | 'oro' | 'plata' | 'bronce' | 'inactivo'
export type Tendencia = 'subiendo' | 'bajando' | 'estable' | 'sin_datos'
export type EstatusDoctor = 'activo' | 'inactivo' | 'critico' | 'nuevo'

// Core entities
export interface Tenant {
  id: string
  nombre: string
  is_active: boolean
  created_at: string
}

export interface Sucursal {
  id: string
  tenant_id: string
  nombre: string
  direccion: string | null
  telefono: string | null
  is_active: boolean
  es_almacen_central?: boolean
  tipo: 'sucursal' | 'almacen_interno'
  emisor_fiscal_id: string | null
}

// Inventario
export type TipoMovimiento = 'entrada' | 'salida'
export type ConceptoMovimiento =
  | 'Compra' | 'Ajuste_entrada'
  | 'Consumo' | 'Merma' | 'Ajuste_salida'
  | 'Transferencia_entrada' | 'Transferencia_salida'
export type EstadoOrdenCompra = 'borrador' | 'aprobada' | 'recibida_parcial' | 'recibida' | 'cancelada'

export interface Insumo {
  id: string
  tenant_id: string
  nombre: string
  descripcion: string | null
  unidad_medida: string
  cantidad_minima: number
  costo_promedio: number
  categoria: string | null
  codigo: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface InventarioExistencia {
  id: string
  tenant_id: string
  insumo_id: string
  sucursal_id: string
  cantidad: number
  updated_at: string
  // joins
  insumo_nombre?: string
  insumo_unidad?: string
  insumo_minimo?: number
  sucursal_nombre?: string
}

export interface InventarioMovimiento {
  id: string
  tenant_id: string
  insumo_id: string
  sucursal_id: string
  tipo: TipoMovimiento
  concepto: ConceptoMovimiento
  cantidad: number
  costo_unitario: number | null
  costo_total: number | null
  referencia_id: string | null
  referencia_tipo: string | null
  notas: string | null
  registrado_por: string | null
  entrega_nombre: string | null
  recibe_nombre: string | null
  fecha: string
  created_at: string
  // joins
  insumo_nombre?: string
  insumo_unidad?: string
  sucursal_nombre?: string
  sucursal_destino_nombre?: string
  registrado_por_nombre?: string
}

export interface Proveedor {
  id: string
  tenant_id: string
  nombre: string
  contacto: string | null
  telefono: string | null
  email: string | null
  rfc: string | null
  notas: string | null
  is_active: boolean
  created_at: string
}

export interface OrdenCompra {
  id: string
  tenant_id: string
  proveedor_id: string
  sucursal_id: string
  folio: string
  fecha_emision: string
  fecha_esperada: string | null
  estado: EstadoOrdenCompra
  total: number
  notas: string | null
  creado_por: string | null
  created_at: string
  updated_at: string
  // joins
  proveedor_nombre?: string
  sucursal_nombre?: string
}

export interface OrdenCompraItem {
  id: string
  orden_compra_id: string
  tenant_id: string
  insumo_id: string
  cantidad_pedida: number
  cantidad_recibida: number
  precio_unitario: number
  importe: number
  // joins
  insumo_nombre?: string
  insumo_unidad?: string
}

export interface Profile {
  id: string
  tenant_id: string
  sucursal_id: string | null
  full_name: string
  role: UserRole
  is_active: boolean
  created_at: string
}

// CRM
export interface ZonaGeografica {
  id: string
  tenant_id: string
  nombre: string
  descripcion: string | null
  is_active: boolean
}

export interface Especialidad {
  id: string
  tenant_id: string
  nombre: string
  is_active: boolean
}

export interface Doctor {
  id: string
  tenant_id: string
  nombres: string
  apellido_paterno: string | null
  apellido_materno: string | null
  nombre: string          // columna generada: nombres + apellido_paterno + apellido_materno
  especialidad_id: string | null
  telefono: string | null
  email: string | null
  direccion: string | null
  colonia: string | null
  codigo_postal: string | null
  ciudad: string | null
  zona_id: string | null
  asesor_id: string | null
  notas: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

// Reception
export interface Estudio {
  id: string
  tenant_id: string
  nombre: string
  descripcion: string | null
  precio: number
  clave_sat: string | null
  clave_unidad_sat: string | null
  iva_tasa: number          // 0.00 | 0.08 | 0.16
  objeto_imp: string        // '01' | '02' | '03'
  categoria: 'tomo' | 'escaneo' | 'guia' | 'modelo_3d' | null
  is_active: boolean
  created_at: string
  // Sucursales donde está disponible. Vacío/ausente = disponible en todas.
  sucursal_ids?: string[]
}

export const ESTUDIO_CATEGORIA_LABELS: Record<'tomo' | 'escaneo' | 'guia' | 'modelo_3d', string> = {
  tomo: 'Tomo',
  escaneo: 'Escaneo',
  guia: 'Guía',
  modelo_3d: 'Modelo 3D',
}

export interface Paciente {
  id: string
  tenant_id: string
  nombre: string
  edad: number | null
  fecha_nacimiento: string | null   // ISO date YYYY-MM-DD
  telefono: string | null
  email: string | null
  created_at: string
}

export interface Orden {
  id: string
  tenant_id: string
  sucursal_id: string
  paciente_id: string
  doctor_id: string
  atendido_por: string | null
  fecha: string
  prioridad: Prioridad
  metodo_pago: MetodoPago | null
  subtotal: number
  descuento: number
  total: number
  pago_recibido: number
  cambio: number
  fecha_entrega: string | null
  notas: string | null
  estado: EstadoOrden
  invoice_id: string | null
  global_invoice_id: string | null
  global_invoice_id_anterior: string | null
  created_at: string
  updated_at: string
}

export interface OrdenItem {
  id: string
  orden_id: string
  tenant_id: string
  estudio_id: string
  cantidad: number
  precio_unitario: number
  importe: number
}

// Finance
export interface GastoCajaChica {
  id: string
  tenant_id: string
  sucursal_id: string
  fecha: string
  concepto: string
  monto: number
  categoria: CategoriaGasto
  registrado_por: string
  created_at: string
}

export interface MetaMensual {
  id: string
  tenant_id: string
  sucursal_id: string
  anio: number
  mes: number
  meta_monto: number
}

/**
 * @deprecated Superseded by the PRP-012 collections model
 * (`CobranzaDocumento` + `CobranzaAbono` + `CobranzaAplicacion`). This table
 * cannot represent partial payments or due dates, and no code path ever
 * inserted into it. Kept only so migration 033 can be rolled back trivially;
 * its DROP is scheduled for a later migration.
 */
export interface CuentaPorCobrar {
  id: string
  tenant_id: string
  sucursal_id: string
  orden_id: string
  monto: number
  estado: 'pendiente' | 'cobrado' | 'cancelado'
  fecha_cobro: string | null
  notas: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Collections / accounts receivable (PRP-012)
// ---------------------------------------------------------------------------

/** A convenio doubles as the credit customer (company / institution). */
export interface Convenio {
  id: string
  tenant_id: string
  nombre: string
  descuento_porcentaje: number
  is_active: boolean
  created_at: string
  // Credit terms (PRP-012)
  rfc: string | null
  razon_social: string | null
  es_credito: boolean
  dias_credito: number
  limite_credito: number | null
  contacto_nombre: string | null
  contacto_email: string | null
  contacto_telefono: string | null
}

export type TipoDocumentoCobranza = 'factura' | 'nota_venta'

export type EstadoDocumentoCobranza = 'pendiente' | 'parcial' | 'pagado' | 'cancelado'

export type MetodoPagoAbono =
  | 'efectivo'
  | 'transferencia'
  | 'cheque'
  | 'tarjeta_debito'
  | 'tarjeta_credito'

/**
 * A receivable: either a stamped CFDI invoice or a credit sales note.
 * `saldo` is a cache written exclusively by the `cobranza_recalcular_saldo()`
 * trigger and guarded by `CHECK (saldo >= 0 AND saldo <= total)` — never
 * update it from application code.
 */
export interface CobranzaDocumento {
  id: string
  tenant_id: string
  sucursal_id: string | null
  convenio_id: string
  tipo: TipoDocumentoCobranza
  invoice_id: string | null
  orden_id: string | null
  folio: string
  fecha_emision: string          // ISO date YYYY-MM-DD
  fecha_vencimiento: string      // ISO date YYYY-MM-DD
  total: number
  saldo: number
  estado: EstadoDocumentoCobranza
  notas: string | null
  created_at: string
  updated_at: string
}

/** A payment received from a credit customer. Cancelled, never deleted. */
export interface CobranzaAbono {
  id: string
  tenant_id: string
  sucursal_id: string | null
  convenio_id: string
  folio_abono: string
  fecha: string                  // ISO date YYYY-MM-DD
  monto: number
  metodo_pago: MetodoPagoAbono
  referencia: string | null
  notas: string | null
  registrado_por: string | null
  cancelado_at: string | null
  cancelado_por: string | null
  motivo_cancelacion: string | null
  created_at: string
}

/**
 * Links one payment to one receivable — this is what lets a single payment
 * settle several selected invoices at once.
 *
 * `parcialidad`, `saldo_anterior` and `saldo_insoluto` mirror the fields the
 * SAT's Pagos 2.0 complement requires. They are recorded even though this
 * phase does not stamp a REP, so the auditable statement has them and a
 * future stamping phase needs no data migration.
 */
export interface CobranzaAplicacion {
  id: string
  tenant_id: string
  abono_id: string
  documento_id: string
  monto_aplicado: number
  parcialidad: number
  saldo_anterior: number
  saldo_insoluto: number
  created_at: string
}

// CFDI
export interface ReceptorFiscal {
  id: string
  tenant_id: string
  rfc: string
  razon_social: string
  regimen_fiscal: string
  codigo_postal: string
  uso_cfdi: string
  email: string | null
  is_active: boolean
}

// Computed metrics
export interface DoctorConMetricas extends Doctor {
  nivel_fidelizacion: NivelFidelizacion
  tendencia: Tendencia
  estatus: EstatusDoctor
  pacientes_mes_actual: number
  pacientes_promedio_3m: number
  ingresos_mes_actual: number
  ingresos_3m: number
  ultima_visita: string | null
  asesor_nombre: string | null
  zona_nombre: string | null
  especialidad_nombre: string | null
}

// Filters
export interface DoctorFilters {
  status?: EstatusDoctor
  nivel?: NivelFidelizacion
  zona?: string
  colonia?: string
  especialidad?: string
  asesor_id?: string
  sucursal_id?: string
  tendencia?: Tendencia
  search?: string
  page?: number
  per_page?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}

// Dashboard
export interface CorteDeCaja {
  fecha: string
  sucursal_id: string
  entradas: Array<{ metodo_pago: MetodoPago; num_ordenes: number; total: number }>
  salidas: Array<{ categoria: CategoriaGasto; total: number }>
  total_entradas: number
  total_salidas: number
  neto: number
  cuentas_por_cobrar: number
}

export interface ReporteAnualRow {
  mes: number
  mes_nombre: string
  ingresos: number
  meta: number
  brecha: number
  porcentaje: number
}

export interface Alerta {
  tipo: 'platino_inactivo' | 'oro_inactivo' | 'meta_baja' | 'csd_expira'
  mensaje: string
  severidad: 'critica' | 'advertencia' | 'info'
  doctor_id?: string
}
