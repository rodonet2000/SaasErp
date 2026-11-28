/**
 * XML Builder — Genera el XML CFDI 4.0 conforme al XSD del SAT
 *
 * Namespace: http://www.sat.gob.mx/cfd/4
 * XSD: http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd
 *
 * Adaptado de Facturacion project
 */
import 'server-only'
import { create } from 'xmlbuilder2'
import type { CFDIInput } from '@/shared/types/cfdi.types'
import type { TotalesImpuestos } from './tax-calc'

const CFDI_NS = 'http://www.sat.gob.mx/cfd/4'
const XSI_NS = 'http://www.w3.org/2001/XMLSchema-instance'
const SCHEMA_LOC =
  'http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd'

export interface BuildXMLOptions {
  input: CFDIInput
  totales: TotalesImpuestos
  emisorRFC: string
  emisorNombre: string
  emisorRegimen: string
  noCertificado: string
  cerBase64: string
  sello?: string
}

/**
 * Construye el XML del CFDI 4.0 sin sellar (sello vacio).
 * El sello se agrega despues de generar la cadena original.
 */
export function buildCFDIXML(opts: BuildXMLOptions): string {
  const { input, totales, emisorRFC, emisorNombre, emisorRegimen } = opts
  const fechaExpedicion =
    input.fechaExpedicion ??
    new Date().toISOString().replace('Z', '').slice(0, 19)

  const doc = create({ version: '1.0', encoding: 'UTF-8' })
  const comprobante = doc.ele(CFDI_NS, 'cfdi:Comprobante', {
    'xmlns:cfdi': CFDI_NS,
    'xmlns:xsi': XSI_NS,
    'xsi:schemaLocation': SCHEMA_LOC,
    Version: '4.0',
    ...(input.serie && { Serie: input.serie }),
    ...(input.folio && { Folio: input.folio }),
    Fecha: fechaExpedicion,
    Sello: opts.sello ?? '',
    ...(input.formaPago && { FormaPago: input.formaPago }),
    NoCertificado: opts.noCertificado,
    Certificado: opts.cerBase64.replace(/\s+/g, ''),
    ...(input.condicionesPago && {
      CondicionesDePago: input.condicionesPago,
    }),
    SubTotal: totales.subtotal,
    ...(Number(totales.descuento) > 0 && { Descuento: totales.descuento }),
    Moneda: input.moneda ?? 'MXN',
    ...(input.tipoCambio &&
      input.moneda !== 'MXN' && { TipoCambio: input.tipoCambio }),
    Total: totales.total,
    TipoDeComprobante: input.tipoComprobante,
    Exportacion: input.exportacion ?? '01',
    ...(input.metodoPago && { MetodoPago: input.metodoPago }),
    LugarExpedicion: input.lugarExpedicion,
  })

  // CfdiRelacionados
  if (input.cfdiRelacionados?.length) {
    for (const rel of input.cfdiRelacionados) {
      const relacionados = comprobante.ele('cfdi:CfdiRelacionados', {
        TipoRelacion: rel.tipoRelacion,
      })
      for (const uuid of rel.uuids) {
        relacionados.ele('cfdi:CfdiRelacionado', { UUID: uuid })
      }
    }
  }

  // InformacionGlobal (Factura Global — regla 2.7.3.3 RCFF)
  // DEBE ir ANTES de Emisor según el XSD del SAT (xs:sequence obligatoria)
  if (input.informacionGlobal) {
    comprobante.ele('cfdi:InformacionGlobal', {
      Periodicidad: input.informacionGlobal.periodicidad,
      Meses:        input.informacionGlobal.meses,
      Año:          input.informacionGlobal.anio,
    })
  }

  // Emisor
  comprobante.ele('cfdi:Emisor', {
    Rfc: emisorRFC,
    Nombre: emisorNombre,
    RegimenFiscal: emisorRegimen,
  })

  // Receptor
  comprobante.ele('cfdi:Receptor', {
    Rfc: input.receptorRFC,
    Nombre: input.receptorNombre,
    DomicilioFiscalReceptor: input.receptorCP,
    RegimenFiscalReceptor: input.receptorRegimenFiscal,
    UsoCFDI: input.receptorUsoCFDI,
  })

  // Conceptos
  const conceptosNode = comprobante.ele('cfdi:Conceptos')

  for (const concepto of input.conceptos) {
    const conceptoNode = conceptosNode.ele('cfdi:Concepto', {
      ClaveProdServ: concepto.claveProdServ,
      ...(concepto.noIdentificacion && {
        NoIdentificacion: concepto.noIdentificacion,
      }),
      Cantidad: concepto.cantidad,
      ClaveUnidad: concepto.claveUnidad,
      ...(concepto.unidad && { Unidad: concepto.unidad }),
      Descripcion: concepto.descripcion,
      ValorUnitario: concepto.valorUnitario,
      Importe: concepto.importe,
      ...(concepto.descuento &&
        Number(concepto.descuento) > 0 && {
          Descuento: concepto.descuento,
        }),
      ObjetoImp: concepto.objetoImp,
    })

    if (
      concepto.impuestos &&
      (concepto.impuestos.traslados.length > 0 ||
        concepto.impuestos.retenciones.length > 0)
    ) {
      const impuestosNode = conceptoNode.ele('cfdi:Impuestos')

      if (concepto.impuestos.traslados.length > 0) {
        const trasladosNode = impuestosNode.ele('cfdi:Traslados')
        for (const t of concepto.impuestos.traslados) {
          trasladosNode.ele('cfdi:Traslado', {
            Base: t.base,
            Impuesto: t.impuesto,
            TipoFactor: t.tipoFactor,
            TasaOCuota: t.tasaOCuota,
            ...(t.tipoFactor !== 'Exento' && { Importe: t.importe }),
          })
        }
      }

      if (concepto.impuestos.retenciones.length > 0) {
        const retencionesNode = impuestosNode.ele('cfdi:Retenciones')
        for (const r of concepto.impuestos.retenciones) {
          retencionesNode.ele('cfdi:Retencion', {
            Base: r.base,
            Impuesto: r.impuesto,
            TipoFactor: r.tipoFactor,
            TasaOCuota: r.tasaOCuota,
            Importe: r.importe,
          })
        }
      }
    }
  }

  // Impuestos globales del comprobante
  if (
    totales.trasladosConsolidados.length > 0 ||
    totales.retencionesConsolidadas.length > 0
  ) {
    const impuestosGlobal = comprobante.ele('cfdi:Impuestos', {
      ...(totales.retencionesConsolidadas.length > 0 && {
        TotalImpuestosRetenidos: totales.totalImpuestosRetenidos,
      }),
      ...(totales.trasladosConsolidados.length > 0 && {
        TotalImpuestosTrasladados: totales.totalImpuestosTrasladados,
      }),
    })

    if (totales.retencionesConsolidadas.length > 0) {
      const retNode = impuestosGlobal.ele('cfdi:Retenciones')
      for (const r of totales.retencionesConsolidadas) {
        retNode.ele('cfdi:Retencion', {
          Impuesto: r.impuesto,
          Importe: r.importe,
        })
      }
    }

    if (totales.trasladosConsolidados.length > 0) {
      const traNode = impuestosGlobal.ele('cfdi:Traslados')
      for (const t of totales.trasladosConsolidados) {
        traNode.ele('cfdi:Traslado', {
          Base: t.base,
          Impuesto: t.impuesto,
          TipoFactor: t.tipoFactor,
          TasaOCuota: t.tasaOCuota,
          Importe: t.importe,
        })
      }
    }
  }

  return doc.end({ prettyPrint: false })
}

/**
 * Actualiza el atributo Sello en el XML ya construido.
 */
export function injectSello(xmlString: string, sello: string): string {
  return xmlString.replace(/Sello=""/, `Sello="${sello}"`)
}
