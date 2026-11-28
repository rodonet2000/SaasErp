import { NextResponse } from 'next/server'
import { z } from 'zod'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSerieForSucursal, getNextFolio } from '@/shared/lib/db/series'
import { buildCFDIXML, injectSello } from '@/features/cfdi-engine/xml-builder'
import { generateCadenaOriginal, signCadenaOriginal } from '@/features/cfdi-engine/signer'
import { decryptPrivateKey } from '@/features/csd-manager/csd-crypto'
import { calcularImpuestosConcepto, consolidarTotales } from '@/features/cfdi-engine/tax-calc'
import { stampCFDI } from '@/features/finkok-adapter/finkok-client'
import { descontarTimbre } from '@/shared/lib/db/timbres'
import { getEmisorForSucursal, getCSDForEmisor, getFinkokCredenciales } from '@/shared/lib/db/emisores'
import { getEmailConfig, buildTransporter } from '@/shared/lib/email'
import { generateCFDIPdf } from '@/features/cfdi-engine/pdf-generator'
import { METODO_PAGO_CFDI } from '@/shared/lib/constants'
import { receptorFiscalSchema } from '@/shared/lib/validations'
import { normalizarFolioTicket, buscarOrdenPorTicket, validarTicket } from '@/features/autofactura/lib/ticket'
import type { ConceptoCFDI, CFDIInput } from '@/shared/types/cfdi.types'
import { fechaHoraMexico } from '@/shared/lib/utils'
import type { FacturarResponse } from '@/features/autofactura/types'

// El portal exige email (para poder enviar la factura); el schema base lo deja opcional.
const receptorAutofacturaSchema = receptorFiscalSchema.extend({
  email: z.string().email('Email inválido'),
})

const facturarSchema = z.object({
  serie: z.string().trim().min(1, 'Serie requerida').max(10, 'Serie inválida'),
  folio: z.coerce.number().int().positive('Folio inválido'),
  total: z.coerce.number().min(0, 'Total inválido'),
  receptor: receptorAutofacturaSchema,
})

interface ItemOrdenRow {
  descripcion: string
  clave_sat: string
  clave_unidad: string
  cantidad: string
  precio_unitario: string
  descuento_unitario: string
  iva_tasa: string
  objeto_imp: string
}

// POST /api/autofactura/facturar — endpoint público, sin sesión.
// Replica la secuencia de /api/cfdi/stamp pero timbra un ticket individual
// capturado por el propio cliente, protegido por advisory lock por folio_ticket.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = facturarSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Verifica los datos capturados' }, { status: 400 })
  }
  const { serie, folio, total, receptor } = parsed.data
  const folioTicket = normalizarFolioTicket(serie, folio)
  const rfc = receptor.rfc.toUpperCase()

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Endpoint público sin sesión (`authenticateWebhook`/`getSession` no
    // aplican aquí): applyTenantContext() no encuentra contexto de tenant y
    // no hace nada — el tenant real se resuelve más abajo a partir del
    // folio_ticket, igual que antes de esta fase.
    await applyTenantContext(client)
    // Advisory lock por folio_ticket: evita que dos requests concurrentes
    // timbren el mismo ticket dos veces.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [folioTicket])

    const orden = await buscarOrdenPorTicket(client, folioTicket)
    const validationError = validarTicket(orden, total)
    if (validationError) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: validationError.error }, { status: validationError.status })
    }
    const o = orden!
    const ordenId = o.id
    const tenantId = o.tenant_id
    const sucursalId = o.sucursal_id

    if (!sucursalId) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }

    // 3. Emisor fiscal de la sucursal del ticket (propio, o el default del tenant)
    const tenantData = await getEmisorForSucursal(tenantId, sucursalId)
    if (!tenantData?.rfc || !tenantData.razon_social || !tenantData.regimen_fiscal || !tenantData.codigo_postal) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }

    // Control de timbres CFDI: a nivel emisor, cubre todas sus series.
    // Mensaje genérico porque este endpoint es público (portal de autofactura).
    if (tenantData.timbres_disponibles <= 0) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }

    // CSD del emisor resuelto
    const csd = await getCSDForEmisor(tenantData.id)
    if (!csd) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }

    // 4. Upsert receptor fiscal
    const receptorRes = await client.query<{ id: string }>(
      `INSERT INTO receptores_fiscal (tenant_id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true)
       ON CONFLICT (tenant_id, rfc) DO UPDATE SET
         razon_social   = EXCLUDED.razon_social,
         regimen_fiscal = EXCLUDED.regimen_fiscal,
         codigo_postal  = EXCLUDED.codigo_postal,
         uso_cfdi       = EXCLUDED.uso_cfdi,
         email          = EXCLUDED.email,
         is_active      = true
       RETURNING id`,
      [tenantId, rfc, receptor.razon_social, receptor.regimen_fiscal, receptor.codigo_postal, receptor.uso_cfdi, receptor.email]
    )
    const receptorId = receptorRes.rows[0].id

    // 5. Items de la orden con datos fiscales de estudios
    const itemsRes = await client.query<ItemOrdenRow>(
      `SELECT
         COALESCE(e.nombre, 'SERVICIO DE IMAGENOLOGIA') AS descripcion,
         COALESCE(e.clave_sat, '86101500')               AS clave_sat,
         COALESCE(e.clave_unidad_sat, 'E48')             AS clave_unidad,
         oi.cantidad,
         oi.precio_unitario,
         oi.descuento_unitario,
         COALESCE(e.iva_tasa, 0.16)                      AS iva_tasa,
         COALESCE(e.objeto_imp, '02')                    AS objeto_imp
       FROM orden_items oi
       LEFT JOIN estudios e ON e.id = oi.estudio_id
       WHERE oi.orden_id = $1 AND oi.tenant_id = $2`,
      [ordenId, tenantId]
    )

    if (itemsRes.rows.length === 0) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }

    // Precios con IVA incluido → retrocalcular igual que /api/cfdi/stamp
    const conceptosCFDI: ConceptoCFDI[] = itemsRes.rows.map((row) => {
      const ivaTasa = Number(row.iva_tasa)
      const objImp = row.objeto_imp as '01' | '02' | '03'
      const esExento = ivaTasa === 0 && objImp !== '01'
      const divisor = !esExento ? (1 + ivaTasa) : 1

      const cantidad = Number(row.cantidad)
      const valorBase = Math.round((Number(row.precio_unitario) / divisor) * 1e6) / 1e6
      const descuentoConIva = Number(row.descuento_unitario)
      const descuentoBase = descuentoConIva > 0
        ? Math.round((descuentoConIva / divisor) * 1e6) / 1e6
        : 0

      const calc = calcularImpuestosConcepto(
        cantidad,
        valorBase,
        descuentoBase,
        {
          ivaTasa:   esExento ? undefined : ivaTasa,
          ivaTipo:   esExento ? 'Exento' : 'Tasa',
          objetoImp: objImp,
        }
      )

      return {
        claveProdServ: row.clave_sat,
        cantidad:      cantidad.toFixed(2),
        claveUnidad:   row.clave_unidad,
        descripcion:   row.descripcion,
        valorUnitario: valorBase.toFixed(6),
        importe:       calc.importe,
        ...(descuentoBase > 0 && { descuento: descuentoBase.toFixed(6) }),
        objetoImp:     objImp,
        impuestos:     calc.impuestos,
      }
    })

    const totales = consolidarTotales(conceptosCFDI)

    // 6. Serie / folio de factura + forma de pago
    const serieCFDI = await getSerieForSucursal(tenantId, sucursalId, 'factura')
    if (!serieCFDI) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Servicio no disponible, contacta a la sucursal' }, { status: 500 })
    }
    const nextFolio = await getNextFolio(tenantId, serieCFDI.serie)
    const formaPago = o.metodo_pago ? (METODO_PAGO_CFDI[o.metodo_pago] ?? '01') : '01'
    const fechaExpedicion = fechaHoraMexico()

    const cfdiInput: CFDIInput = {
      tenantId,
      tipoComprobante: 'I',
      serie: serieCFDI.serie,
      folio: String(nextFolio),
      fechaExpedicion,
      formaPago,
      metodoPago: 'PUE',
      lugarExpedicion: tenantData.codigo_postal,
      receptorRFC: rfc,
      receptorNombre: receptor.razon_social,
      receptorRegimenFiscal: receptor.regimen_fiscal,
      receptorCP: receptor.codigo_postal,
      receptorUsoCFDI: receptor.uso_cfdi,
      conceptos: conceptosCFDI,
    }

    // 7. XML + cadena original + sello
    const xmlSinSello = buildCFDIXML({
      input: cfdiInput,
      totales,
      emisorRFC: tenantData.rfc,
      emisorNombre: tenantData.razon_social,
      emisorRegimen: tenantData.regimen_fiscal,
      noCertificado: csd.no_certificado,
      cerBase64: csd.cer_base64,
    })

    const cadenaOriginal = generateCadenaOriginal({
      cfdiInput,
      totales,
      emisorRFC: tenantData.rfc,
      emisorNombre: tenantData.razon_social,
      emisorRegimen: tenantData.regimen_fiscal,
      noCertificado: csd.no_certificado,
    })

    const privateKeyDER = decryptPrivateKey(
      Buffer.from(csd.encrypted_key, 'base64'),
      Buffer.from(csd.iv, 'base64'),
      Buffer.from(csd.auth_tag, 'base64'),
    )
    let sello: string
    try {
      sello = signCadenaOriginal(cadenaOriginal, privateKeyDER)
    } finally {
      privateKeyDER.fill(0)
    }

    const xmlSellado = injectSello(xmlSinSello, sello)

    // 8. Timbrar con Finkok
    const stampResult = await stampCFDI(xmlSellado, getFinkokCredenciales(tenantData))
    if (!stampResult.success || !stampResult.uuid || !stampResult.xml) {
      await client.query('ROLLBACK')
      const errorMsg = stampResult.error?.message ?? 'Error desconocido al timbrar'
      console.error('[autofactura/facturar] Finkok error:', {
        code:        stampResult.error?.code,
        message:     errorMsg,
        tenantId,
        folioTicket,
        receptorRfc: rfc,
      })
      return NextResponse.json(
        { error: 'No se pudo timbrar la factura ante el SAT', detail: errorMsg },
        { status: 502 }
      )
    }

    // 8b. El timbre ya fue consumido en Finkok; se descuenta aquí, fuera de
    // la transacción de guardado (usando pool, no el client de la tx), para
    // que el conteo sea fiel al consumo real del PAC aunque el guardado
    // local o el commit fallen después.
    await descontarTimbre(tenantData.id)

    // 9. Guardar factura + excluir el ticket de la factura global
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO invoices (
         tenant_id, receptor_id, serie, folio,
         uuid_fiscal, xml_timbrado,
         emisor_rfc, emisor_nombre,
         receptor_rfc, receptor_nombre,
         subtotal, total_impuestos, total,
         forma_pago, metodo_pago, uso_cfdi,
         fecha, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,
         ($17::timestamp AT TIME ZONE 'America/Monterrey'),'stamped')
       RETURNING id`,
      [
        tenantId, receptorId, serieCFDI.serie, nextFolio,
        stampResult.uuid, stampResult.xml, tenantData.rfc, tenantData.razon_social,
        rfc, receptor.razon_social,
        parseFloat(totales.subtotal), parseFloat(totales.totalImpuestosTrasladados),
        parseFloat(totales.total), formaPago, 'PUE', receptor.uso_cfdi,
        fechaExpedicion,
      ]
    )
    const invoiceId = insertRes.rows[0].id

    const updateRes = await client.query(
      'UPDATE ordenes SET invoice_id = $1 WHERE id = $2 AND invoice_id IS NULL',
      [invoiceId, ordenId]
    )
    if (updateRes.rowCount === 0) {
      // Otro proceso facturó este ticket entre la validación y este punto.
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Este ticket ya cuenta con una factura' }, { status: 409 })
    }

    await client.query('COMMIT')

    // 10. Enviar por correo (best-effort, fuera de la transacción)
    let emailEnviado = false
    try {
      const emailConfig = await getEmailConfig(tenantId)
      if (emailConfig) {
        const pdfBuffer = await generateCFDIPdf(stampResult.xml)
        const transporter = buildTransporter(emailConfig)
        const folioFactura = `${serieCFDI.serie}-${nextFolio}`

        await transporter.sendMail({
          from: `"${emailConfig.from_name}" <${emailConfig.from_email}>`,
          to: receptor.email,
          subject: `Factura Electrónica ${folioFactura} — ${tenantData.razon_social}`,
          html: buildAutofacturaEmailHtml({
            emisorNombre: tenantData.razon_social,
            receptorNombre: receptor.razon_social,
            folio: folioFactura,
            uuid: stampResult.uuid,
            total: parseFloat(totales.total),
          }),
          attachments: [
            {
              filename: `${folioFactura}_${stampResult.uuid}.xml`,
              content: Buffer.from(stampResult.xml, 'utf8'),
              contentType: 'application/xml',
            },
            {
              filename: `${folioFactura}_${stampResult.uuid}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        })
        emailEnviado = true
      }
    } catch (emailErr) {
      console.error('[autofactura/facturar] error al enviar correo:', emailErr instanceof Error ? emailErr.message : emailErr)
    }

    const response: FacturarResponse = {
      success: true,
      invoice_id: invoiceId,
      uuid: stampResult.uuid,
      serie: serieCFDI.serie,
      folio: nextFolio,
      email_enviado: emailEnviado,
    }
    return NextResponse.json(response)
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[autofactura/facturar] error:', err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: 'Ocurrió un error al generar la factura. Intenta de nuevo.' },
      { status: 500 }
    )
  } finally {
    client.release()
  }
}

function buildAutofacturaEmailHtml(data: {
  emisorNombre: string
  receptorNombre: string
  folio: string
  uuid: string
  total: number
}): string {
  const totalFmt = `$${data.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
  return `
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#111">
      <div style="background:#1e40af;padding:20px 24px;border-radius:8px 8px 0 0">
        <h2 style="margin:0;color:#fff;font-size:18px">Factura Electrónica CFDI 4.0</h2>
        <p style="margin:4px 0 0;color:#bfdbfe;font-size:13px">${data.emisorNombre}</p>
      </div>
      <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;padding:20px 24px">
        <p style="margin:0 0 16px">Estimado(a) <strong>${data.receptorNombre}</strong>,</p>
        <p style="margin:0 0 12px;color:#374151">Tu comprobante fiscal (CFDI) fue generado correctamente. Aquí tienes los detalles:</p>
        <table style="border-collapse:collapse;width:100%;margin:0 0 20px;font-size:13px">
          <tr><td style="padding:6px 12px;color:#6b7280;width:40%">Folio</td><td style="padding:6px 12px;font-weight:600">${data.folio}</td></tr>
          <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">UUID Fiscal</td><td style="padding:6px 12px;font-family:monospace;font-size:12px;word-break:break-all">${data.uuid}</td></tr>
          <tr style="border-top:2px solid #1e40af"><td style="padding:8px 12px;color:#1e40af;font-weight:700">Total</td><td style="padding:8px 12px;font-weight:700;color:#1e40af;font-size:15px">${totalFmt}</td></tr>
        </table>
        <p style="color:#6b7280;font-size:12px;margin:0 0 8px">
          Se adjuntan dos archivos: el <strong>XML</strong> del CFDI (para tu registro contable) y la representación impresa en <strong>PDF</strong>.
        </p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0"/>
        <p style="color:#9ca3af;font-size:11px;margin:0">Este correo fue generado automáticamente. Por favor no respondas a este mensaje.</p>
      </div>
    </div>
  `
}
