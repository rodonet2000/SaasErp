/**
 * Módulo de Sellado Digital CFDI 4.0
 *
 * La cadena original se construye DIRECTAMENTE desde los inputs que generaron
 * el XML — sin parsear el XML con regex — para garantizar consistencia exacta.
 *
 * Razón: buscar cfdi:Impuestos con regex encontraría el primer elemento del
 * documento (nivel concepto), no el global del comprobante, causando un sello
 * inválido con el SAT.
 */
import 'server-only'
import crypto from 'node:crypto'
import { decryptPrivateKey, privateKeyFromDER } from '../csd-manager/csd-crypto'
import type { CFDIInput } from '@/shared/types/cfdi.types'
import type { TotalesImpuestos } from './tax-calc'

// ── Tipos públicos ────────────────────────────────────────────────────────────

export interface CadenaOriginalOpts {
  cfdiInput: CFDIInput       // fechaExpedicion debe estar pre-calculada
  totales: TotalesImpuestos
  emisorRFC: string
  emisorNombre: string
  emisorRegimen: string
  noCertificado: string
}

export interface CSDByCreds {
  encryptedKey: Buffer
  iv: Buffer
  authTag: Buffer
  noCertificado: string
  cerBase64: string
}

export interface SellResult {
  cadenaOriginal: string
  sello: string
}

// ── Cadena Original (equivalente al XSLT cadenaoriginal_4_0.xslt del SAT) ───

export function generateCadenaOriginal(opts: CadenaOriginalOpts): string {
  const { cfdiInput: i, totales: t, emisorRFC, emisorNombre, emisorRegimen, noCertificado } = opts
  const parts: string[] = []

  const p = (v: string | undefined | null) => {
    const val = (v ?? '').replace(/\s+/g, ' ').trim()
    if (val) parts.push(val)
  }

  // ── cfdi:Comprobante ──────────────────────────────────────────────────────
  p('4.0')                                              // Version  (Requerido)
  p(i.serie)                                             // Serie    (Opcional)
  p(i.folio)                                             // Folio    (Opcional)
  p(i.fechaExpedicion)                                   // Fecha    (Requerido)
  p(i.formaPago)                                         // FormaPago (Opcional)
  p(noCertificado)                                       // NoCertificado (Requerido)
  p(i.condicionesPago)                                   // CondicionesDePago (Opcional)
  p(t.subtotal)                                          // SubTotal (Requerido)
  if (Number(t.descuento) > 0) p(t.descuento)           // Descuento (Opcional)
  p(i.moneda ?? 'MXN')                                   // Moneda   (Requerido)
  if (i.tipoCambio && i.moneda !== 'MXN') p(i.tipoCambio) // TipoCambio (Opcional)
  p(t.total)                                             // Total    (Requerido)
  p(i.tipoComprobante)                                   // TipoDeComprobante (Requerido)
  p(i.exportacion ?? '01')                               // Exportacion (Requerido)
  p(i.metodoPago)                                        // MetodoPago (Opcional)
  p(i.lugarExpedicion)                                   // LugarExpedicion (Requerido)
  // Confirmacion — Opcional, no se usa actualmente

  // ── cfdi:CfdiRelacionados ─────────────────────────────────────────────────
  if (i.cfdiRelacionados?.length) {
    for (const rel of i.cfdiRelacionados) {
      p(rel.tipoRelacion)
      for (const uuid of rel.uuids) {
        p(uuid)
      }
    }
  }

  // ── cfdi:InformacionGlobal (Factura Global) — ANTES de Emisor según XSLT SAT
  if (i.informacionGlobal) {
    p(i.informacionGlobal.periodicidad)
    p(i.informacionGlobal.meses)
    p(i.informacionGlobal.anio)
  }

  // ── cfdi:Emisor ───────────────────────────────────────────────────────────
  p(emisorRFC)
  p(emisorNombre)
  p(emisorRegimen)

  // ── cfdi:Receptor ─────────────────────────────────────────────────────────
  p(i.receptorRFC)
  p(i.receptorNombre)
  p(i.receptorCP)                  // DomicilioFiscalReceptor
  // ResidenciaFiscal, NumRegIdTrib — Opcionales, no se usan actualmente
  p(i.receptorRegimenFiscal)
  p(i.receptorUsoCFDI)

  // ── cfdi:Conceptos ────────────────────────────────────────────────────────
  for (const c of i.conceptos) {
    p(c.claveProdServ)
    p(c.noIdentificacion)
    p(c.cantidad)
    p(c.claveUnidad)
    p(c.unidad)
    p(c.descripcion)
    p(c.valorUnitario)
    p(c.importe)
    if (c.descuento && Number(c.descuento) > 0) p(c.descuento)
    p(c.objetoImp)

    // cfdi:Impuestos del concepto (nivel concepto)
    if (c.impuestos) {
      for (const ret of c.impuestos.retenciones) {
        p(ret.base)
        p(ret.impuesto)
        p(ret.tipoFactor)
        p(ret.tasaOCuota)
        p(ret.importe)
      }
      for (const tr of c.impuestos.traslados) {
        p(tr.base)
        p(tr.impuesto)
        p(tr.tipoFactor)
        p(tr.tasaOCuota)                               // presente en el XML incluso Exento
        if (tr.tipoFactor !== 'Exento') p(tr.importe)  // ausente del XML para Exento
      }
    }
  }

  // ── cfdi:Impuestos (nivel comprobante) ────────────────────────────────────
  // Solo si el XML tiene este nodo (cuando hay traslados o retenciones globales)
  if (t.trasladosConsolidados.length > 0 || t.retencionesConsolidadas.length > 0) {
    for (const ret of t.retencionesConsolidadas) {
      p(ret.impuesto)
      p(ret.importe)
    }
    if (t.retencionesConsolidadas.length > 0) p(t.totalImpuestosRetenidos)

    for (const tr of t.trasladosConsolidados) {
      p(tr.base)
      p(tr.impuesto)
      p(tr.tipoFactor)
      p(tr.tasaOCuota)
      p(tr.importe)
    }
    if (t.trasladosConsolidados.length > 0) p(t.totalImpuestosTrasladados)
  }

  return `||${parts.join('|')}||`
}

// ── Firma Digital ─────────────────────────────────────────────────────────────

export function signCadenaOriginal(
  cadenaOriginal: string,
  privateKeyDER: Buffer
): string {
  const keyObject = privateKeyFromDER(privateKeyDER)
  const sign = crypto.createSign('sha256')
  sign.update(cadenaOriginal, 'utf8')
  sign.end()
  return sign.sign(keyObject).toString('base64')
}
