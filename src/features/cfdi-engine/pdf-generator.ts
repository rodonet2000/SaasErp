import pdfmake from 'pdfmake'
import type { TDocumentDefinitions } from 'pdfmake/interfaces'
import { XMLParser } from 'fast-xml-parser'
import QRCode from 'qrcode'
import { formatCurrency } from '@/shared/lib/utils'
import { FORMAS_PAGO_SAT, METODOS_PAGO_SAT, USOS_CFDI_SAT, REGIMENES_SAT } from '@/shared/lib/constants'

// pdfmake 0.3.x: singleton instance — configure fonts and restrict URL access once
;(pdfmake as any).addFonts({
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
})
;(pdfmake as any).setUrlAccessPolicy(() => false) // no external URL downloads

export async function generateCFDIPdf(xmlString: string): Promise<Buffer> {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  })

  const doc = parser.parse(xmlString)
  const cfdi = doc['cfdi:Comprobante']
  
  if (!cfdi) {
    throw new Error('XML no válido o no contiene cfdi:Comprobante')
  }

  const emisor = cfdi['cfdi:Emisor'] ?? {}
  const receptor = cfdi['cfdi:Receptor'] ?? {}
  const timbre = cfdi['cfdi:Complemento']?.['tfd:TimbreFiscalDigital']

  if (!timbre) {
    throw new Error('El XML no está timbrado (falta TimbreFiscalDigital). Este CFDI no fue sellado por el SAT.')
  }

  const uuid = timbre['@_UUID'] ?? ''
  const rfcEmisor = emisor['@_Rfc'] ?? ''
  const rfcReceptor = receptor['@_Rfc'] ?? ''
  const total = cfdi['@_Total'] ?? '0'
  const selloEmisor = cfdi['@_Sello'] ?? ''
  const ultimos8Sello = selloEmisor ? selloEmisor.substring(selloEmisor.length - 8) : ''

  // Generar URL del SAT para el QR
  const satUrl = `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${uuid}&re=${rfcEmisor}&rr=${rfcReceptor}&tt=${total}&fe=${ultimos8Sello}`
  const qrBase64 = await QRCode.toDataURL(satUrl, { margin: 0 })

  const OBJETO_IMP: Record<string, string> = {
    '01': 'No objeto de impuesto',
    '02': 'Sí objeto de impuesto',
    '03': 'Obj. imp. no desglose',
  }
  const IMPUESTO: Record<string, string> = { '001': 'ISR', '002': 'IVA', '003': 'IEPS' }

  // Preparar conceptos
  const conceptosNode = cfdi['cfdi:Conceptos']
  if (!conceptosNode) {
    throw new Error('El XML no contiene conceptos (cfdi:Conceptos).')
  }
  const conceptosRaw = conceptosNode['cfdi:Concepto']
  const conceptosArr = Array.isArray(conceptosRaw)
    ? conceptosRaw
    : conceptosRaw ? [conceptosRaw] : []

  const tableBody: any[] = [
    [
      { text: 'ClaveProdServ', style: 'th' },
      { text: 'Cant', style: 'th' },
      { text: 'Clave\nUnidad', style: 'th' },
      { text: 'Descripción', style: 'th' },
      { text: 'Obj.\nImp.', style: 'th' },
      { text: 'V. Unitario', style: 'th' },
      { text: 'Importe', style: 'th' },
    ],
  ]

  conceptosArr.forEach((c: any) => {
    const objImp = c['@_ObjetoImp'] ?? '02'
    // fila principal del concepto
    tableBody.push([
      { text: c['@_ClaveProdServ'] ?? '', style: 'td' },
      { text: c['@_Cantidad'] ?? '', style: 'td' },
      { text: c['@_ClaveUnidad'] ?? '', style: 'td' },
      { text: c['@_Descripcion'] ?? '', style: 'td' },
      { text: OBJETO_IMP[objImp] ?? objImp, style: 'td', alignment: 'center' },
      { text: formatCurrency(Number(c['@_ValorUnitario'] ?? 0)), style: 'td', alignment: 'right' },
      { text: formatCurrency(Number(c['@_Importe'] ?? 0)), style: 'td', alignment: 'right' },
    ])

    // filas de impuestos del concepto
    if (objImp !== '01') {
      const impNodo = c['cfdi:Impuestos']
      if (impNodo) {
        const traslados = impNodo['cfdi:Traslados']?.['cfdi:Traslado']
        const retenciones = impNodo['cfdi:Retenciones']?.['cfdi:Retencion']
        const toArr = (v: any) => !v ? [] : Array.isArray(v) ? v : [v]

        toArr(traslados).forEach((t: any) => {
          const imp = IMPUESTO[t['@_Impuesto']] ?? t['@_Impuesto']
          const factor = t['@_TipoFactor'] ?? ''
          const tasa = t['@_TasaOCuota'] ? `${(Number(t['@_TasaOCuota']) * 100).toFixed(2)}%` : ''
          const base = t['@_Base'] ? formatCurrency(Number(t['@_Base'])) : ''
          const importe = t['@_Importe'] ? formatCurrency(Number(t['@_Importe'])) : 'Exento'
          tableBody.push([
            { text: `↳ ${imp} ${factor} ${tasa}`, style: 'taxRow', colSpan: 4, color: '#555' },
            {}, {}, {},
            { text: `Base: ${base}`, style: 'taxRow', colSpan: 2, color: '#555' },
            {},
            { text: importe, style: 'taxRow', alignment: 'right', color: '#555' },
          ])
        })

        toArr(retenciones).forEach((r: any) => {
          const imp = IMPUESTO[r['@_Impuesto']] ?? r['@_Impuesto']
          const factor = r['@_TipoFactor'] ?? ''
          const tasa = r['@_TasaOCuota'] ? `${(Number(r['@_TasaOCuota']) * 100).toFixed(2)}%` : ''
          const base = r['@_Base'] ? formatCurrency(Number(r['@_Base'])) : ''
          const importe = r['@_Importe'] ? formatCurrency(Number(r['@_Importe'])) : ''
          tableBody.push([
            { text: `↳ Ret. ${imp} ${factor} ${tasa}`, style: 'taxRow', colSpan: 4, color: '#555' },
            {}, {}, {},
            { text: `Base: ${base}`, style: 'taxRow', colSpan: 2, color: '#555' },
            {},
            { text: importe, style: 'taxRow', alignment: 'right', color: '#555' },
          ])
        })
      }
    }
  })

  // Document definition
  const dd: TDocumentDefinitions = {
    defaultStyle: {
      font: 'Helvetica',
      fontSize: 9,
    },
    content: [
      {
        columns: [
          {
            width: '*',
            text: [
              { text: emisor['@_Nombre'] + '\n', style: 'header' },
              { text: 'RFC: ', bold: true }, emisor['@_Rfc'] + '\n',
              { text: 'Régimen Fiscal: ', bold: true }, emisor['@_RegimenFiscal'] + '\n',
              { text: 'Lugar de Expedición: ', bold: true }, cfdi['@_LugarExpedicion'] + '\n',
            ],
          },
          {
            width: 200,
            text: [
              { text: 'FACTURA (CFDI 4.0)\n', style: 'header', alignment: 'right' },
              { text: `Serie - Folio: ${cfdi['@_Serie'] || ''} - ${cfdi['@_Folio'] || ''}\n`, alignment: 'right' },
              { text: `Fecha: ${cfdi['@_Fecha']}\n`, alignment: 'right' },
              { text: `Tipo de Comprobante: ${cfdi['@_TipoDeComprobante']}\n`, alignment: 'right' },
            ],
          },
        ],
      },
      { text: '\n' },
      {
        text: 'DATOS DEL RECEPTOR',
        style: 'subheader',
      },
      {
        text: [
          { text: 'Nombre: ', bold: true }, receptor['@_Nombre'] + '\n',
          { text: 'RFC: ', bold: true }, receptor['@_Rfc'] + '\n',
          { text: 'Domicilio Fiscal: ', bold: true }, receptor['@_DomicilioFiscalReceptor'] + '\n',
          { text: 'Régimen Fiscal: ', bold: true },
          (REGIMENES_SAT[receptor['@_RegimenFiscalReceptor']] ?? receptor['@_RegimenFiscalReceptor']) + '\n',
          { text: 'Uso CFDI: ', bold: true },
          (USOS_CFDI_SAT[receptor['@_UsoCFDI']] ?? receptor['@_UsoCFDI']) + '\n',
        ],
      },
      { text: '\n' },
      {
        columns: [
          {
            width: '*',
            text: [
              { text: 'Forma de Pago: ', bold: true },
              (cfdi['@_FormaPago'] ? (FORMAS_PAGO_SAT[cfdi['@_FormaPago']] ? `${cfdi['@_FormaPago']} — ${FORMAS_PAGO_SAT[cfdi['@_FormaPago']]}` : cfdi['@_FormaPago']) : '—') + '\n',
              { text: 'Método de Pago: ', bold: true },
              (cfdi['@_MetodoPago'] ? (METODOS_PAGO_SAT[cfdi['@_MetodoPago']] ?? cfdi['@_MetodoPago']) : '—') + '\n',
            ],
          },
        ],
      },
      { text: '\n' },
      {
        table: {
          headerRows: 1,
          widths: ['auto', 'auto', 'auto', '*', 'auto', 'auto', 'auto'],
          body: tableBody,
        },
        layout: 'lightHorizontalLines',
      },
      { text: '\n' },
      {
        columns: [
          { width: '*', text: '' },
          {
            width: 250,
            table: {
              widths: ['*', '*'],
              body: [
                ['Subtotal:', { text: formatCurrency(Number(cfdi['@_SubTotal'])), alignment: 'right' }],
                // Opcional: Extraer total de impuestos trasladados
                ['Impuestos Trasladados:', { text: formatCurrency(Number(cfdi['cfdi:Impuestos']?.['@_TotalImpuestosTrasladados'] || 0)), alignment: 'right' }],
                ['Total:', { text: formatCurrency(Number(cfdi['@_Total'])), alignment: 'right', bold: true }],
              ],
            },
            layout: 'noBorders',
          },
        ],
      },
      { text: '\n\n' },
      {
        columns: [
          {
            width: 120,
            image: qrBase64,
            fit: [100, 100],
          },
          {
            width: '*',
            text: [
              { text: 'Folio Fiscal (UUID):\n', bold: true },
              uuid + '\n\n',
              { text: 'No. de Serie del Certificado del SAT:\n', bold: true },
              timbre['@_NoCertificadoSAT'] + '\n\n',
              { text: 'Fecha y hora de certificación:\n', bold: true },
              timbre['@_FechaTimbrado'] + '\n\n',
              { text: 'Sello Digital del CFDI:\n', bold: true },
              { text: selloEmisor + '\n\n', fontSize: 6 },
              { text: 'Sello del SAT:\n', bold: true },
              { text: timbre['@_SelloSAT'] + '\n\n', fontSize: 6 },
              { text: 'Cadena Original del complemento de certificación digital del SAT:\n', bold: true },
              { text: `||1.1|${uuid}|${timbre['@_FechaTimbrado']}|${timbre['@_RfcProvCertif']}|${selloEmisor}|${timbre['@_NoCertificadoSAT']}||`, fontSize: 6 },
            ],
          },
        ],
      },
      { text: '\nEste documento es una representación impresa de un CFDI', alignment: 'center', fontSize: 8, color: 'gray' },
    ],
    styles: {
      header: {
        fontSize: 14,
        bold: true,
        marginBottom: 5,
      },
      subheader: {
        fontSize: 11,
        bold: true,
        marginBottom: 5,
        fillColor: '#eeeeee',
      },
      th: {
        bold: true,
        fillColor: '#f3f4f6',
      },
      td: {
        fontSize: 8,
      },
      taxRow: {
        fontSize: 7,
        italics: true,
        fillColor: '#f9fafb',
      },
    },
  }

  // pdfmake 0.3.x async API — createPdf returns OutputDocumentServer
  return (pdfmake as any).createPdf(dd).getBuffer() as Promise<Buffer>
}
