import type { InformacionGlobal } from '@/shared/types/cfdi.types'

export type { InformacionGlobal }

export interface FiltroTickets {
  fechaDesde: string       // YYYY-MM-DD
  fechaHasta: string       // YYYY-MM-DD
  metodoPago?: string      // undefined = todos
  sucursalId?: string
}

export interface TicketItem {
  descripcion: string
  clave_sat: string
  clave_unidad: string
  cantidad: number
  precio_unitario: number    // con IVA, antes de descuento
  descuento_unitario: number // con IVA
  importe: number            // con IVA, ya neto de descuento_unitario
  iva_tasa: number
  objeto_imp: string
}

export interface FacturaAnterior {
  id: string
  serie: string
  folio: number
  total: number
}

export interface TicketElegible {
  orden_id: string
  folio_ticket: string | null
  fecha: string
  metodo_pago: string
  descuento: number
  total: number
  factura_anterior: FacturaAnterior | null
  items: TicketItem[]
}

export interface GlobalFacturaInput {
  filtro: FiltroTickets
  ordenIds: string[]
  sucursalId: string
  informacionGlobal: InformacionGlobal
  fechaExpedicion?: string  // YYYY-MM-DDTHH:mm:ss — si no se envía usa la hora actual de México
}
