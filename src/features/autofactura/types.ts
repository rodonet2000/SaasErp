// Tipos del portal público de autofacturación (cliente + API)

export interface TicketItemView {
  concepto: string
  cantidad: number
  importe: number
}

export interface TicketBuscadoResponse {
  folio_ticket: string
  fecha: string
  sucursal: string | null
  total: number
  items: TicketItemView[]
}

export interface ReceptorAutofactura {
  rfc: string
  razon_social: string
  regimen_fiscal: string
  codigo_postal: string
  uso_cfdi: string
  email: string
}

export interface FacturarResponse {
  success: true
  invoice_id: string
  uuid: string
  serie: string
  folio: number
  email_enviado: boolean
}

export interface ApiErrorResponse {
  error: string
  detail?: unknown
}
