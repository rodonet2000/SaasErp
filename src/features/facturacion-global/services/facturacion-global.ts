'use client'

import type { TicketElegible, InformacionGlobal } from '../types/global-factura.types'

// Deriva periodicidad e InformacionGlobal desde un rango de fechas
export function derivarPeriodicidad(fechaDesde: string, fechaHasta: string): InformacionGlobal {
  const desde = new Date(fechaDesde)
  const hasta = new Date(fechaHasta)
  const anio  = String(hasta.getFullYear())
  const mes   = String(hasta.getMonth() + 1).padStart(2, '0')

  const diffDays = Math.round((hasta.getTime() - desde.getTime()) / 86_400_000)

  let periodicidad: InformacionGlobal['periodicidad']
  if (diffDays <= 1)       periodicidad = '01'  // Diario
  else if (diffDays <= 7)  periodicidad = '02'  // Semanal
  else if (diffDays <= 16) periodicidad = '03'  // Quincenal
  else                     periodicidad = '04'  // Mensual

  return { periodicidad, meses: mes, anio }
}

// Calcula totales (sin IVA) e IVA neto de una lista de tickets.
// Usa el descuento real por item (descuento_unitario) — la misma lógica
// que el motor CFDI del servidor — en vez de redistribuir proporcionalmente
// el descuento de la orden sobre el importe ya neto de cada item.
export function calcularTotales(tickets: TicketElegible[]) {
  let subtotalBase  = 0  // bruto sin IVA (antes de descuento)
  let descuentoBase = 0  // descuento sin IVA

  for (const t of tickets) {
    for (const item of t.items) {
      const divisor = item.iva_tasa > 0 ? (1 + item.iva_tasa) : 1
      const importeBrutoConIVA = item.cantidad * item.precio_unitario
      subtotalBase  += importeBrutoConIVA / divisor
      descuentoBase += item.descuento_unitario / divisor
    }
  }

  // Total neto exacto desde la BD; IVA neto = neto - base neta
  const totalNeto = tickets.reduce((s, t) => s + t.total, 0)
  const netBase   = subtotalBase - descuentoBase
  const ivaNeto   = totalNeto - netBase

  return {
    subtotal:  Math.round(subtotalBase  * 100) / 100,
    descuento: Math.round(descuentoBase * 100) / 100,
    iva:       Math.round(ivaNeto       * 100) / 100,
    total:     Math.round(totalNeto     * 100) / 100,
  }
}

const fmt = (n: number) => n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export { fmt as fmtMoney }
