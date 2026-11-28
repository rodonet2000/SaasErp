/**
 * Motor de Calculo de Impuestos CFDI 4.0
 *
 * Implementa las reglas de redondeo del Anexo 20:
 * - Importes de conceptos: 6 decimales
 * - Importes de impuestos: 6 decimales
 * - Totales: hasta los decimales que soporte la moneda (MXN = 2)
 *
 * Usa decimal.js para aritmetica exacta sin errores de punto flotante.
 *
 * Adaptado de Facturacion project
 */
import 'server-only'
import Decimal from 'decimal.js'
import type {
  ConceptoCFDI,
  ImpuestoTraslado,
  ImpuestoRetencion,
  ImpuestosConcepto,
} from '@/shared/types/cfdi.types'

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

export const IMPUESTO = {
  ISR: '001',
  IVA: '002',
  IEPS: '003',
} as const

function round6(value: Decimal): string {
  return value.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6)
}

function round2(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
}

// --- Input para calcular impuestos de un concepto ---

export interface ProductoImpuesto {
  ivaTasa?: number
  ivaTipo?: 'Tasa' | 'Cuota' | 'Exento'
  iepsTasa?: number
  isrRetencion?: number
  ivaRetencion?: number
  objetoImp: '01' | '02' | '03'
}

// --- Calcular impuestos de un concepto ---

export interface ConceptoCalculado {
  importe: string
  impuestos: ImpuestosConcepto
  totalTraslados: Decimal
  totalRetenciones: Decimal
}

export function calcularImpuestosConcepto(
  cantidad: number | string,
  valorUnitario: number | string,
  descuento: number | string = 0,
  producto: ProductoImpuesto
): ConceptoCalculado {
  const q = new Decimal(cantidad)
  const vu = new Decimal(valorUnitario)
  const desc = new Decimal(descuento)

  const importe = q.mul(vu).minus(desc)
  const base = importe

  const traslados: ImpuestoTraslado[] = []
  const retenciones: ImpuestoRetencion[] = []
  let totalTraslados = new Decimal(0)
  let totalRetenciones = new Decimal(0)

  if (producto.objetoImp === '01') {
    return {
      importe: round6(importe),
      impuestos: { traslados: [], retenciones: [] },
      totalTraslados,
      totalRetenciones,
    }
  }

  // IVA traslado
  if (producto.ivaTipo === 'Exento') {
    traslados.push({
      base: round6(base),
      impuesto: IMPUESTO.IVA,
      tipoFactor: 'Exento',
      tasaOCuota: '0.000000',
      importe: '0.000000',
    })
  } else if (producto.ivaTasa !== undefined && producto.ivaTasa > 0) {
    const tasa = new Decimal(producto.ivaTasa)
    const importeIVA = base.mul(tasa)
    totalTraslados = totalTraslados.plus(importeIVA)
    traslados.push({
      base: round6(base),
      impuesto: IMPUESTO.IVA,
      tipoFactor: producto.ivaTipo ?? 'Tasa',
      tasaOCuota: round6(tasa),
      importe: round6(importeIVA),
    })
  }

  // IEPS traslado
  if (producto.iepsTasa !== undefined && producto.iepsTasa > 0) {
    const tasa = new Decimal(producto.iepsTasa)
    const importeIEPS = base.mul(tasa)
    totalTraslados = totalTraslados.plus(importeIEPS)
    traslados.push({
      base: round6(base),
      impuesto: IMPUESTO.IEPS,
      tipoFactor: 'Tasa',
      tasaOCuota: round6(tasa),
      importe: round6(importeIEPS),
    })
  }

  // ISR retencion
  if (producto.isrRetencion !== undefined && producto.isrRetencion > 0) {
    const tasa = new Decimal(producto.isrRetencion)
    const importeISR = base.mul(tasa)
    totalRetenciones = totalRetenciones.plus(importeISR)
    retenciones.push({
      base: round6(base),
      impuesto: IMPUESTO.ISR,
      tipoFactor: 'Tasa',
      tasaOCuota: round6(tasa),
      importe: round6(importeISR),
    })
  }

  // IVA retencion
  if (producto.ivaRetencion !== undefined && producto.ivaRetencion > 0) {
    const tasa = new Decimal(producto.ivaRetencion)
    const importeRet = base.mul(tasa)
    totalRetenciones = totalRetenciones.plus(importeRet)
    retenciones.push({
      base: round6(base),
      impuesto: IMPUESTO.IVA,
      tipoFactor: 'Tasa',
      tasaOCuota: round6(tasa),
      importe: round6(importeRet),
    })
  }

  return {
    importe: round2(importe),
    impuestos: { traslados, retenciones },
    totalTraslados,
    totalRetenciones,
  }
}

// --- Consolidar impuestos de todos los conceptos ---

export interface TotalesImpuestos {
  subtotal: string
  descuento: string
  totalImpuestosTrasladados: string
  totalImpuestosRetenidos: string
  total: string
  trasladosConsolidados: Array<{
    impuesto: string
    tipoFactor: string
    tasaOCuota: string
    importe: string
    base: string
  }>
  retencionesConsolidadas: Array<{
    impuesto: string
    importe: string
  }>
}

export function consolidarTotales(
  conceptos: ConceptoCFDI[]
): TotalesImpuestos {
  let subtotal = new Decimal(0)
  let descuentoTotal = new Decimal(0)
  let totalTrasladados = new Decimal(0)
  let totalRetenidos = new Decimal(0)

  const trasladosMap = new Map<string, { importe: Decimal; base: Decimal }>()
  const retencionesMap = new Map<string, Decimal>()

  for (const concepto of conceptos) {
    subtotal = subtotal.plus(new Decimal(concepto.importe))
    if (concepto.descuento) {
      descuentoTotal = descuentoTotal.plus(new Decimal(concepto.descuento))
    }

    if (!concepto.impuestos) continue

    for (const t of concepto.impuestos.traslados) {
      if (t.tipoFactor === 'Exento') continue
      const key = `${t.impuesto}|${t.tipoFactor}|${t.tasaOCuota}`
      const existing = trasladosMap.get(key) ?? {
        importe: new Decimal(0),
        base: new Decimal(0),
      }
      trasladosMap.set(key, {
        importe: existing.importe.plus(new Decimal(t.importe)),
        base: existing.base.plus(new Decimal(t.base)),
      })
      totalTrasladados = totalTrasladados.plus(new Decimal(t.importe))
    }

    for (const r of concepto.impuestos.retenciones) {
      const key = r.impuesto
      const existing = retencionesMap.get(key) ?? new Decimal(0)
      retencionesMap.set(key, existing.plus(new Decimal(r.importe)))
      totalRetenidos = totalRetenidos.plus(new Decimal(r.importe))
    }
  }

  // Round each component to 2 decimals first — the SAT validates
  // Total = SubTotal - Descuento + TotalImpuestosTrasladados using the
  // rounded values that appear in the XML, not the high-precision totals.
  // Computing total from unrounded Decimals causes off-by-one-cent errors.
  const roundedSubtotal    = round2(subtotal)
  const roundedDescuento   = round2(descuentoTotal)
  const roundedTrasladados = round2(totalTrasladados)
  const roundedRetenidos   = round2(totalRetenidos)

  const total = new Decimal(roundedSubtotal)
    .minus(new Decimal(roundedDescuento))
    .plus(new Decimal(roundedTrasladados))
    .minus(new Decimal(roundedRetenidos))

  const trasladosConsolidados = Array.from(trasladosMap.entries()).map(
    ([key, val]) => {
      const [impuesto, tipoFactor, tasaOCuota] = key.split('|')
      return {
        impuesto,
        tipoFactor,
        tasaOCuota,
        importe: round2(val.importe),
        base: round2(val.base),
      }
    }
  )

  const retencionesConsolidadas = Array.from(retencionesMap.entries()).map(
    ([impuesto, importe]) => ({
      impuesto,
      importe: round2(importe),
    })
  )

  return {
    subtotal:                   roundedSubtotal,
    descuento:                  roundedDescuento,
    totalImpuestosTrasladados:  roundedTrasladados,
    totalImpuestosRetenidos:    roundedRetenidos,
    total:                      round2(total),
    trasladosConsolidados,
    retencionesConsolidadas,
  }
}
