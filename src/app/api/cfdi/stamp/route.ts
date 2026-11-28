import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { getSerieForSucursal, getNextFolio } from '@/shared/lib/db/series'
import { buildCFDIXML, injectSello } from '@/features/cfdi-engine/xml-builder'
import { generateCadenaOriginal, signCadenaOriginal } from '@/features/cfdi-engine/signer'
import { decryptPrivateKey } from '@/features/csd-manager/csd-crypto'
import {
  calcularImpuestosConcepto,
  consolidarTotales,
} from '@/features/cfdi-engine/tax-calc'
import { stampCFDI } from '@/features/finkok-adapter/finkok-client'
import { descontarTimbre } from '@/shared/lib/db/timbres'
import { getEmisorForSucursal, getCSDForEmisor, getFinkokCredenciales } from '@/shared/lib/db/emisores'
import type {
  InvoiceFormData,
  ConceptoCFDI,
  CFDIInput,
} from '@/shared/types/cfdi.types'
import type { ReceptorFiscal } from '@/shared/types/database'
import { fechaHoraMexico } from '@/shared/lib/utils'

export async function POST(request: Request) {
  try {
    // 1. Auth check
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const profileRes = await pool.query<{ role: string; tenant_id: string }>(
      'SELECT role, tenant_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    const profile = profileRes.rows[0] ?? null

    if (!profile) {
      return NextResponse.json(
        { error: 'Perfil no encontrado' },
        { status: 403 }
      )
    }

    // 2. Parse body
    const body = (await request.json()) as InvoiceFormData

    // 3. Obtener sucursal efectiva PRIMERO — de ella se resuelve el emisor
    // fiscal (RFC/razón social/CSD), la serie y el folio. Si la orden tiene
    // sucursal propia se usa esa; si no, la sucursal activa de la sesión.
    const effectiveSucursalId = await getEffectiveSucursalId(session)
    let sucursalIdForSerie = effectiveSucursalId
    if (body.orden_id) {
      const ordenRes = await pool.query<{ sucursal_id: string }>(
        'SELECT sucursal_id FROM ordenes WHERE id = $1 AND tenant_id = $2',
        [body.orden_id, profile.tenant_id]
      )
      if (ordenRes.rows[0]?.sucursal_id) {
        sucursalIdForSerie = ordenRes.rows[0].sucursal_id
      }
    }

    if (!sucursalIdForSerie) {
      return NextResponse.json(
        { error: 'No se pudo determinar la sucursal para facturar' },
        { status: 400 }
      )
    }

    // 4. Emisor fiscal de esa sucursal (propio, o el default del tenant)
    const tenantData = await getEmisorForSucursal(profile.tenant_id, sucursalIdForSerie)

    if (!tenantData || !tenantData.rfc || !tenantData.razon_social || !tenantData.regimen_fiscal || !tenantData.codigo_postal) {
      return NextResponse.json(
        { error: 'Datos fiscales del emisor incompletos. Configure RFC, razon social, regimen fiscal y codigo postal.' },
        { status: 400 }
      )
    }

    // 4b. Control de timbres CFDI: aplica a nivel emisor, por lo que cubre
    // todas las series de facturación de ese RFC por igual.
    if (tenantData.timbres_disponibles <= 0) {
      return NextResponse.json(
        { error: 'Sin timbres disponibles para timbrar. Contacte a administración para recargar el paquete de timbres CFDI.' },
        { status: 400 }
      )
    }

    // 5. Get receptor fiscal
    const receptorRes = await pool.query(
      'SELECT * FROM receptores_fiscal WHERE id = $1 AND tenant_id = $2',
      [body.receptor_fiscal_id, profile.tenant_id]
    )
    const receptor = receptorRes.rows[0] ?? null

    if (!receptor) {
      return NextResponse.json(
        { error: 'Receptor fiscal no encontrado' },
        { status: 400 }
      )
    }

    const receptorData = receptor as ReceptorFiscal

    // 6. CSD del emisor resuelto
    const csd = await getCSDForEmisor(tenantData.id)

    if (!csd) {
      return NextResponse.json(
        { error: 'No hay CSD activo configurado. Suba sus certificados en Configuracion.' },
        { status: 400 }
      )
    }

    // 7. Serie de factura de esa sucursal
    const serieCFDI = await getSerieForSucursal(profile.tenant_id, sucursalIdForSerie, 'factura')

    if (!serieCFDI) {
      return NextResponse.json(
        { error: 'No hay serie de factura configurada para esta sucursal. Configure las series en Admin → Series.' },
        { status: 400 }
      )
    }

    const nextFolio = await getNextFolio(profile.tenant_id, serieCFDI.serie)

    // 7. Build conceptos CFDI con impuestos
    // precio y descuento llegan con IVA incluido; el CFDI requiere valores sin IVA
    const conceptosCFDI: ConceptoCFDI[] = body.conceptos.map((c) => {
      const objImp = (c.objeto_imp as '01' | '02' | '03') || '02'
      const ivaTasa = Number((c as typeof c & { iva_tasa?: number }).iva_tasa ?? 0.16)
      const esExento = ivaTasa === 0 && objImp !== '01'

      const divisor = !esExento ? (1 + ivaTasa) : 1

      // retroceder IVA del precio unitario
      const valorBase = Math.round((c.valor_unitario / divisor) * 1e6) / 1e6

      // retroceder IVA del descuento por concepto (si existe)
      const descuentoConIva = Number((c as typeof c & { descuento?: number }).descuento ?? 0)
      const descuentoBase = descuentoConIva > 0
        ? Math.round((descuentoConIva / divisor) * 1e6) / 1e6
        : 0

      const calc = calcularImpuestosConcepto(
        c.cantidad,
        valorBase,
        descuentoBase,
        {
          ivaTasa:   esExento ? undefined : ivaTasa,
          ivaTipo:   esExento ? 'Exento' : 'Tasa',
          objetoImp: objImp,
        }
      )

      return {
        claveProdServ: c.clave_prod_serv,
        cantidad:      c.cantidad.toFixed(2),
        claveUnidad:   c.clave_unidad,
        descripcion:   c.descripcion,
        valorUnitario: valorBase.toFixed(6),
        importe:       calc.importe,
        ...(descuentoBase > 0 && { descuento: descuentoBase.toFixed(6) }),
        objetoImp:     objImp,
        impuestos:     calc.impuestos,
      }
    })

    // 8. Calculate totals
    const totales = consolidarTotales(conceptosCFDI)

    // 9. Build CFDI Input — fecha en hora local México para que XML y DB sean idénticos
    const fechaExpedicion = body.fecha_expedicion ?? fechaHoraMexico()

    const cfdiInput: CFDIInput = {
      tenantId: profile.tenant_id,
      tipoComprobante: 'I',
      serie: serieCFDI.serie,
      folio: String(nextFolio),
      fechaExpedicion,
      formaPago: body.forma_pago,
      metodoPago: body.metodo_pago as 'PUE' | 'PPD',
      lugarExpedicion: tenantData.codigo_postal,
      receptorRFC: receptorData.rfc,
      receptorNombre: receptorData.razon_social,
      receptorRegimenFiscal: receptorData.regimen_fiscal,
      receptorCP: receptorData.codigo_postal,
      receptorUsoCFDI: receptorData.uso_cfdi,
      conceptos: conceptosCFDI,
    }

    // 10. Build XML
    const xmlSinSello = buildCFDIXML({
      input: cfdiInput,
      totales,
      emisorRFC: tenantData.rfc,
      emisorNombre: tenantData.razon_social,
      emisorRegimen: tenantData.regimen_fiscal,
      noCertificado: csd.no_certificado,
      cerBase64: csd.cer_base64,
    })

    // 11. Cadena original + firma — construida desde los mismos inputs del XML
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

    // 12. Stamp with FINKOK — credenciales propias del emisor si las tiene,
    // si no caen a las variables de entorno globales (getFinkokConfig)
    const stampResult = await stampCFDI(xmlSellado, getFinkokCredenciales(tenantData))

    if (!stampResult.success || !stampResult.uuid) {
      const errorMsg = stampResult.error?.message ?? 'Error desconocido al timbrar'
      const conceptosJson = JSON.stringify(body.conceptos)

      // Guardar/actualizar factura con status 'error' para permitir reintento
      let errorInvoiceId: string | null = null
      try {
        if (body.invoice_id) {
          // Reintento: actualizar el registro existente
          await pool.query(
            `UPDATE invoices SET
               error_message=$1, conceptos_json=$2, fecha=($3::timestamp AT TIME ZONE 'America/Monterrey'),
               forma_pago=$4, metodo_pago=$5, receptor_id=$6,
               receptor_rfc=$7, receptor_nombre=$8, uso_cfdi=$9,
               subtotal=$10, total_impuestos=$11, total=$12, status='error'
             WHERE id=$13 AND tenant_id=$14`,
            [
              errorMsg, conceptosJson, fechaExpedicion,
              body.forma_pago, body.metodo_pago, body.receptor_fiscal_id,
              receptorData.rfc, receptorData.razon_social, receptorData.uso_cfdi,
              parseFloat(totales.subtotal), parseFloat(totales.totalImpuestosTrasladados),
              parseFloat(totales.total), body.invoice_id, profile.tenant_id,
            ]
          )
          errorInvoiceId = body.invoice_id
        } else {
          // Nuevo intento fallido: insertar registro de error
          const { rows } = await pool.query<{ id: string }>(
            `INSERT INTO invoices (
               tenant_id, receptor_id, serie, folio,
               emisor_rfc, emisor_nombre, receptor_rfc, receptor_nombre,
               subtotal, total_impuestos, total,
               forma_pago, metodo_pago, uso_cfdi,
               fecha, status, error_message, conceptos_json
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
               ($15::timestamp AT TIME ZONE 'America/Monterrey'),'error',$16,$17)
             RETURNING id`,
            [
              profile.tenant_id, body.receptor_fiscal_id, serieCFDI.serie, nextFolio,
              tenantData.rfc, tenantData.razon_social, receptorData.rfc, receptorData.razon_social,
              parseFloat(totales.subtotal), parseFloat(totales.totalImpuestosTrasladados),
              parseFloat(totales.total), body.forma_pago, body.metodo_pago, receptorData.uso_cfdi,
              fechaExpedicion, errorMsg, conceptosJson,
            ]
          )
          errorInvoiceId = rows[0].id
        }
      } catch { /* si falla el guardado de error, igual retornamos el error de timbrado */ }

      return NextResponse.json(
        { error: 'Error al timbrar', detail: errorMsg, invoiceId: errorInvoiceId },
        { status: 500 }
      )
    }

    // 12b. El timbre ya fue consumido en Finkok; se descuenta aquí, fuera de
    // la transacción de guardado, para que el conteo sea fiel al consumo real
    // del PAC aunque el guardado local falle después.
    await descontarTimbre(tenantData.id)

    // 13. Save / update invoice to DB
    let invoiceId: string
    try {
      if (body.invoice_id) {
        // Reintento exitoso: actualizar el registro de error
        await pool.query(
          `UPDATE invoices SET
             uuid_fiscal=$1, xml_timbrado=$2, status='stamped',
             serie=$3, folio=$4,
             emisor_rfc=$5, emisor_nombre=$6, receptor_rfc=$7, receptor_nombre=$8,
             subtotal=$9, total_impuestos=$10, total=$11,
             forma_pago=$12, metodo_pago=$13, uso_cfdi=$14,
             fecha=($15::timestamp AT TIME ZONE 'America/Monterrey'),
             error_message=NULL, conceptos_json=NULL
           WHERE id=$16 AND tenant_id=$17`,
          [
            stampResult.uuid, stampResult.xml, serieCFDI.serie, nextFolio,
            tenantData.rfc, tenantData.razon_social, receptorData.rfc, receptorData.razon_social,
            parseFloat(totales.subtotal), parseFloat(totales.totalImpuestosTrasladados),
            parseFloat(totales.total), body.forma_pago, body.metodo_pago, receptorData.uso_cfdi,
            fechaExpedicion, body.invoice_id, profile.tenant_id,
          ]
        )
        invoiceId = body.invoice_id
      } else {
        const insertRes = await pool.query<{ id: string }>(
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
            profile.tenant_id, body.receptor_fiscal_id, serieCFDI.serie, nextFolio,
            stampResult.uuid, stampResult.xml, tenantData.rfc, tenantData.razon_social,
            receptorData.rfc, receptorData.razon_social,
            parseFloat(totales.subtotal), parseFloat(totales.totalImpuestosTrasladados),
            parseFloat(totales.total), body.forma_pago, body.metodo_pago, receptorData.uso_cfdi,
            fechaExpedicion,
          ]
        )
        invoiceId = insertRes.rows[0].id
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error desconocido'
      return NextResponse.json(
        { error: 'Error al guardar factura', detail },
        { status: 500 }
      )
    }

    // 14. Update orden if linked
    if (body.orden_id) {
      await pool.query(
        'UPDATE ordenes SET invoice_id = $1 WHERE id = $2',
        [invoiceId, body.orden_id]
      )
    }

    return NextResponse.json({
      success: true,
      uuid: stampResult.uuid,
      invoiceId,
      folio: nextFolio,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
