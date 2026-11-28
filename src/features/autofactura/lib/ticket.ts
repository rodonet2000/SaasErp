import 'server-only'
import type { Pool, PoolClient } from 'pg'
import { formatFolioTicket } from '@/shared/lib/db/series'

export interface TicketItemRow {
  concepto: string
  cantidad: number
  importe: number
}

export interface TicketOrdenRow {
  id: string
  fecha: string | Date
  created_at: string | Date
  total: string
  estado: string
  invoice_id: string | null
  global_invoice_id: string | null
  metodo_pago: string | null
  tenant_id: string
  sucursal_id: string | null
  sucursal_nombre: string | null
  items: TicketItemRow[]
}

export interface TicketValidationError {
  status: number
  error: string
}

const ERROR_GENERICO = 'Ticket no encontrado o datos incorrectos'
const TOLERANCIA_TOTAL = 0.01
const PLAZO_AUTOFACTURA_MS = 24 * 60 * 60 * 1000

/** Normaliza serie + folio al formato exacto de ordenes.folio_ticket: "SERIE-NNNNN". */
export function normalizarFolioTicket(serie: string, folio: number | string): string {
  return formatFolioTicket(serie.trim().toUpperCase(), Number(folio))
}

/** Busca la orden + items por folio_ticket. No expone tenant_id/ids al llamador — eso lo hace el caller. */
export async function buscarOrdenPorTicket(
  db: Pool | PoolClient,
  folioTicket: string
): Promise<TicketOrdenRow | null> {
  const { rows } = await db.query<TicketOrdenRow>(
    `SELECT o.id, o.fecha, o.created_at, o.total, o.estado, o.invoice_id, o.global_invoice_id, o.metodo_pago, o.tenant_id, o.sucursal_id,
            s.nombre AS sucursal_nombre,
            json_agg(json_build_object('concepto', e.nombre, 'cantidad', oi.cantidad, 'importe', oi.importe)) AS items
     FROM ordenes o
     JOIN orden_items oi ON oi.orden_id = o.id
     JOIN estudios e ON e.id = oi.estudio_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     WHERE o.folio_ticket = $1
     GROUP BY o.id, s.nombre`,
    [folioTicket]
  )
  return rows[0] ?? null
}

/**
 * Valida las reglas de negocio del portal de autofactura, en el orden requerido:
 * 1) no existe / total no coincide / cancelado → error genérico (anti-enumeración)
 * 2) ya facturado individualmente → 409
 * 3) ya incluido en factura global → 409
 * 4) fuera del plazo de 24 horas → 422
 * Retorna null si el ticket es válido para facturar.
 */
export function validarTicket(
  orden: TicketOrdenRow | null,
  totalCapturado: number
): TicketValidationError | null {
  if (!orden) return { status: 404, error: ERROR_GENERICO }
  if (Math.abs(Number(orden.total) - totalCapturado) > TOLERANCIA_TOTAL) {
    return { status: 404, error: ERROR_GENERICO }
  }
  if (orden.estado === 'cancelado') return { status: 404, error: ERROR_GENERICO }

  if (orden.invoice_id) {
    return { status: 409, error: 'Este ticket ya cuenta con una factura' }
  }
  if (orden.global_invoice_id) {
    return {
      status: 409,
      error: 'Este ticket ya fue incluido en una factura global; contacta a la sucursal',
    }
  }

  // orden.fecha es solo el "día de negocio" (medianoche), no la hora real de
  // creación — usar eso aquí infla la antigüedad hasta casi 24h de más.
  // created_at sí tiene el timestamp real del ticket.
  const antiguedadMs = Date.now() - new Date(orden.created_at).getTime()
  if (antiguedadMs > PLAZO_AUTOFACTURA_MS) {
    return {
      status: 422,
      error: 'El ticket excede el plazo de 24 horas para autofacturación',
    }
  }

  return null
}
