// ============================================================
// Tipos TypeScript para CFDI 4.0
// Basados en el XSD oficial del SAT (cfdv40.xsd)
// Adaptado de Facturacion project
// ============================================================

export type TipoComprobante = 'I' | 'E' | 'T' | 'P'
export type EstadoCFDI = 'draft' | 'processing' | 'stamped' | 'cancelled' | 'error'
export type MetodoPagoCFDI = 'PUE' | 'PPD'
export type TipoFactor = 'Tasa' | 'Cuota' | 'Exento'
export type ObjetoImp = '01' | '02' | '03'
export type MotivoCancel = '01' | '02' | '03' | '04'

export interface MotivoCancelOption {
  value: MotivoCancel
  label: string
}

export const MOTIVOS_CANCEL: readonly MotivoCancelOption[] = [
  { value: '01', label: '01 — Comprobante emitido por error con relación directa (sustitución)' },
  { value: '02', label: '02 — Comprobante emitido por error sin relación (no hay sustitución)' },
  { value: '03', label: '03 — No se llevó a cabo la operación' },
  { value: '04', label: '04 — Operación nominativa en factura global' },
] as const

// --- Impuesto individual de un concepto ---
export interface ImpuestoTraslado {
  base: string         // hasta 6 decimales
  impuesto: string     // '001'=ISR, '002'=IVA, '003'=IEPS
  tipoFactor: TipoFactor
  tasaOCuota: string   // ej: '0.160000'
  importe: string
}

export interface ImpuestoRetencion {
  base: string
  impuesto: string
  tipoFactor: TipoFactor
  tasaOCuota: string
  importe: string
}

export interface ImpuestosConcepto {
  traslados: ImpuestoTraslado[]
  retenciones: ImpuestoRetencion[]
}

// --- Concepto / linea de factura ---
export interface ConceptoCFDI {
  claveProdServ: string
  noIdentificacion?: string
  cantidad: string
  claveUnidad: string
  unidad?: string
  descripcion: string
  valorUnitario: string
  importe: string
  descuento?: string
  objetoImp: ObjetoImp
  impuestos?: ImpuestosConcepto
}

// --- CFDI Relacionado ---
export interface CFDIRelacionado {
  tipoRelacion: string
  uuids: string[]
}

// --- Información Global (Factura Global — regla 2.7.3.3 RCFF) ---
export interface InformacionGlobal {
  periodicidad: '01' | '02' | '03' | '04' | '05'
  meses: string   // '01'-'12' o '13'-'18' para bimestral
  anio: string    // 'YYYY'
}

// --- Input completo para generar un CFDI ---
export interface CFDIInput {
  tenantId: string
  tipoComprobante: TipoComprobante
  serie?: string
  folio?: string
  fechaExpedicion?: string
  formaPago?: string
  metodoPago?: MetodoPagoCFDI
  moneda?: string
  tipoCambio?: string
  lugarExpedicion: string
  exportacion?: string
  condicionesPago?: string
  // Receptor
  receptorRFC: string
  receptorNombre: string
  receptorRegimenFiscal: string
  receptorCP: string
  receptorUsoCFDI: string
  // Conceptos
  conceptos: ConceptoCFDI[]
  // Opcionales
  cfdiRelacionados?: CFDIRelacionado[]
  informacionGlobal?: InformacionGlobal
}

// --- Respuesta del timbrado (Finkok) ---
export interface TimbreResponse {
  uuid: string
  fechaTimbrado: string
  noCertSAT: string
  selloSAT: string
  xmlTimbrado: string
}

export interface StampResult {
  success: boolean
  data?: TimbreResponse
  error?: {
    code: string
    message: string
  }
}

// --- Invoice record in DB ---
export interface InvoiceRecord {
  id: string
  tenant_id: string
  receptor_fiscal_id: string
  orden_id: string | null
  serie: string
  folio: number
  uuid_fiscal: string | null
  xml_timbrado: string | null
  subtotal: number
  iva: number
  total: number
  forma_pago: string
  metodo_pago: string
  uso_cfdi: string
  status: EstadoCFDI
  cancel_reason: string | null
  folio_sustitucion: string | null
  cancelled_by: string | null
  acuse_cancelacion: string | null
  created_at: string
  updated_at: string
}

// --- CSD credential record ---
export interface CSDCredential {
  id: string
  tenant_id: string
  rfc: string
  no_certificado: string
  cer_base64: string
  encrypted_key: string
  iv: string
  auth_tag: string
  valid_from: string
  valid_to: string
  is_active: boolean
  created_at: string
}

// --- Simplified InvoiceData for form submission ---
export interface EmisorData {
  rfc: string
  nombre: string
  regimen_fiscal: string
}

export interface ReceptorData {
  rfc: string
  nombre: string
  regimen_fiscal: string
  codigo_postal: string
  uso_cfdi: string
}

export interface ConceptoFormData {
  clave_prod_serv: string
  clave_unidad: string
  cantidad: number
  descripcion: string
  valor_unitario: number
  descuento: number        // descuento por concepto con IVA incluido
  importe: number
  objeto_imp: string
  iva_tasa?: number   // tasa del catálogo: 0.16 | 0.08 | 0.00
}

export interface InvoiceFormData {
  receptor_fiscal_id: string
  orden_id?: string
  invoice_id?: string        // Si se envía, es reintento de una factura con error
  serie?: string
  fecha_expedicion?: string  // YYYY-MM-DDTHH:mm:ss — si no se envía usa la hora del servidor
  forma_pago: string
  metodo_pago: string
  conceptos: ConceptoFormData[]
  subtotal: number
  iva: number
  total: number
}
