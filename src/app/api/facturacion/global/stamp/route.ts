import { NextResponse } from 'next/server'
import { z } from 'zod'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { getSerieForSucursal, getNextFolio } from '@/shared/lib/db/series'
import { buildCFDIXML, injectSello } from '@/features/cfdi-engine/xml-builder'
import { generateCadenaOriginal, signCadenaOriginal } from '@/features/cfdi-engine/signer'
import { decryptPrivateKey } from '@/features/csd-manager/csd-crypto'
import { calcularImpuestosConcepto, consolidarTotales } from '@/features/cfdi-engine/tax-calc'
import { stampCFDI } from '@/features/finkok-adapter/finkok-client'
import { descontarTimbre } from '@/shared/lib/db/timbres'
import { getEmisorForSucursal, getCSDForEmisor, getFinkokCredenciales } from '@/shared/lib/db/emisores'
import {
  RFC_PUBLICO_GENERAL,
  NOMBRE_PUBLICO_GENERAL,
  REGIMEN_SIN_OBLIGACIONES,
  USO_CFDI_SIN_EFECTOS,
  METODO_PAGO_CFDI,
} from '@/shared/lib/constants'
import type { ConceptoCFDI, CFDIInput } from '@/shared/types/cfdi.types'
import { fechaHoraMexico } from '@/shared/lib/utils'

const InformacionGlobalSchema = z.object({
  periodicidad: z.enum(['01', '02', '03', '04', '05']),
  meses: z.string().regex(/^\d{2}$/),
  anio: z.string().regex(/^\d{4}$/),
})

const BodySchema = z.object({
  ordenIds:  z.array(z.string().uuid()).min(1),
  sucursalId: z.string().uuid(),
  metodoPago: z.string().optional(),   // si el filtro fue por uno; undefined = múltiples
  informacionGlobal: InformacionGlobalSchema,
  fechaExpedicion: z.string().optional(),  // YYYY-MM-DDTHH:mm:ss — si no se envía usa la hora actual de México
})

// Agrupa items por clave_sat + clave_unidad + iva_tasa + objeto_imp
// retorna importe BASE (sin IVA, bruto) y descuento BASE (sin IVA)
interface ConceptoAgrupado {
  descripcion: string
  clave_sat: string
  clave_unidad: string
  iva_tasa: number
  objeto_imp: string
  cantidad_total: number
  importe_base_total: number   // sin IVA, antes de descuento
  descuento_base_total: number // descuento real del item, sin IVA
}

function agruparConceptos(
  rows: Array<{
    descripcion: string
    clave_sat: string
    clave_unidad: string
    cantidad: string
    precio_unitario: string    // con IVA, precio antes de descuento
    descuento_unitario: string // con IVA, descuento real aplicado al item
    iva_tasa: string
    objeto_imp: string
  }>
): ConceptoAgrupado[] {
  const map = new Map<string, ConceptoAgrupado>()

  for (const row of rows) {
    const ivaTasa = Number(row.iva_tasa)
    const key = `${row.clave_sat}|${row.clave_unidad}|${ivaTasa}|${row.objeto_imp}`
    const divisor = ivaTasa > 0 ? (1 + ivaTasa) : 1

    // importe bruto = cantidad * precio_unitario (antes de descuento)
    const importeBrutoConIVA = Number(row.cantidad) * Number(row.precio_unitario)
    const importeBase = importeBrutoConIVA / divisor

    // descuento real del item (ya no se re-deriva proporcionalmente desde la orden)
    const descuentoBase = Number(row.descuento_unitario) / divisor

    const existing = map.get(key)
    if (existing) {
      existing.cantidad_total       += Number(row.cantidad)
      existing.importe_base_total   += importeBase
      existing.descuento_base_total += descuentoBase
    } else {
      map.set(key, {
        descripcion:          row.descripcion,
        clave_sat:            row.clave_sat,
        clave_unidad:         row.clave_unidad,
        iva_tasa:             ivaTasa,
        objeto_imp:           row.objeto_imp,
        cantidad_total:       Number(row.cantidad),
        importe_base_total:   importeBase,
        descuento_base_total: descuentoBase,
      })
    }
  }

  return Array.from(map.values())
}

export async function POST(request: Request) {
  try {
    // 1. Auth
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
      'SELECT role, tenant_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    const profile = profileRows[0] ?? null
    if (!profile || (profile.role !== 'direccion' && profile.role !== 'recepcion')) {
      return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })
    }

    // 2. Validar body
    const parsed = BodySchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos inválidos', detail: parsed.error.flatten() }, { status: 400 })
    }
    const body = parsed.data

    // 3. Verificar que todas las órdenes pertenecen al tenant y siguen elegibles
    const ordenCheck = await pool.query<{ id: string }>(
      `SELECT id FROM ordenes
       WHERE id = ANY($1)
         AND tenant_id = $2
         AND estado != 'cancelado'
         AND invoice_id IS NULL
         AND global_invoice_id IS NULL`,
      [body.ordenIds, profile.tenant_id]
    )
    if (ordenCheck.rows.length !== body.ordenIds.length) {
      return NextResponse.json(
        { error: 'Una o más órdenes ya fueron facturadas o no son válidas' },
        { status: 409 }
      )
    }

    // 4. Sucursal — se resuelve PRIMERO porque de ella depende el emisor fiscal
    const sucursalIdForSerie = body.sucursalId ?? (await getEffectiveSucursalId(session))
    if (!sucursalIdForSerie) {
      return NextResponse.json({ error: 'No se pudo determinar la sucursal para facturar' }, { status: 400 })
    }

    // 5. Emisor fiscal de esa sucursal (propio, o el default del tenant)
    const tenant = await getEmisorForSucursal(profile.tenant_id, sucursalIdForSerie)
    if (!tenant?.rfc || !tenant.razon_social || !tenant.regimen_fiscal || !tenant.codigo_postal) {
      return NextResponse.json({ error: 'Datos fiscales del emisor incompletos' }, { status: 400 })
    }

    // 5b. Control de timbres CFDI: a nivel emisor, cubre todas sus series.
    if (tenant.timbres_disponibles <= 0) {
      return NextResponse.json(
        { error: 'Sin timbres disponibles para timbrar. Contacte a administración para recargar el paquete de timbres CFDI.' },
        { status: 400 }
      )
    }

    // 6. CSD del emisor resuelto
    const csd = await getCSDForEmisor(tenant.id)
    if (!csd) return NextResponse.json({ error: 'No hay CSD activo configurado' }, { status: 400 })

    // 7. Serie y folio
    const serieCFDI = await getSerieForSucursal(profile.tenant_id, sucursalIdForSerie, 'factura')
    if (!serieCFDI) {
      return NextResponse.json(
        { error: 'No hay serie de factura configurada para esta sucursal' },
        { status: 400 }
      )
    }
    const nextFolio = await getNextFolio(profile.tenant_id, serieCFDI.serie)

    // 7. Receptor PUBLICO EN GENERAL — buscar o crear
    let receptorId: string
    const receptorRes = await pool.query<{ id: string }>(
      `SELECT id FROM receptores_fiscal
       WHERE tenant_id = $1 AND rfc = $2
       LIMIT 1`,
      [profile.tenant_id, RFC_PUBLICO_GENERAL]
    )
    if (receptorRes.rows[0]) {
      receptorId = receptorRes.rows[0].id
    } else {
      const insertReceptor = await pool.query<{ id: string }>(
        `INSERT INTO receptores_fiscal
           (tenant_id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING id`,
        [
          profile.tenant_id,
          RFC_PUBLICO_GENERAL,
          NOMBRE_PUBLICO_GENERAL,
          REGIMEN_SIN_OBLIGACIONES,
          tenant.codigo_postal,
          USO_CFDI_SIN_EFECTOS,
        ]
      )
      receptorId = insertReceptor.rows[0].id
    }

    // 8. Items de todas las órdenes seleccionadas
    const itemsRes = await pool.query<{
      descripcion: string
      clave_sat: string
      clave_unidad: string
      cantidad: string
      precio_unitario: string
      descuento_unitario: string
      iva_tasa: string
      objeto_imp: string
    }>(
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
       LEFT JOIN estudios e  ON e.id  = oi.estudio_id
       JOIN  ordenes     o   ON o.id  = oi.orden_id
       WHERE oi.orden_id = ANY($1)
         AND oi.tenant_id = $2`,
      [body.ordenIds, profile.tenant_id]
    )

    if (itemsRes.rows.length === 0) {
      return NextResponse.json({ error: 'Las órdenes seleccionadas no tienen items' }, { status: 400 })
    }

    // 9. Agrupar conceptos
    const agrupados = agruparConceptos(itemsRes.rows)

    // 10. Construir ConceptoCFDI con impuestos calculados
    const conceptosCFDI: ConceptoCFDI[] = agrupados.map(ag => {
      const esExento = ag.iva_tasa === 0 && ag.objeto_imp !== '01'
      const valorUnitarioBase = ag.importe_base_total / ag.cantidad_total

      // IVA se calcula sobre la base NETA (importe_base - descuento_base)
      const calc = calcularImpuestosConcepto(
        ag.cantidad_total,
        valorUnitarioBase,
        ag.descuento_base_total,
        {
          ivaTasa:   esExento ? undefined : (ag.iva_tasa > 0 ? ag.iva_tasa : undefined),
          ivaTipo:   ag.objeto_imp === '01' ? undefined : (esExento ? 'Exento' : 'Tasa'),
          objetoImp: ag.objeto_imp as '01' | '02' | '03',
        }
      )

      return {
        claveProdServ: ag.clave_sat,
        cantidad:      ag.cantidad_total.toFixed(2),
        claveUnidad:   ag.clave_unidad,
        descripcion:   ag.descripcion,
        valorUnitario: valorUnitarioBase.toFixed(6),
        // importe debe ser ANTES de descuento para que SubTotal del comprobante sea correcto
        importe:       ag.importe_base_total.toFixed(6),
        ...(ag.descuento_base_total > 0 && {
          descuento: ag.descuento_base_total.toFixed(6),
        }),
        objetoImp:     ag.objeto_imp as '01' | '02' | '03',
        impuestos:     calc.impuestos,
      }
    })

    // 11. Totales
    const totales = consolidarTotales(conceptosCFDI)

    // 12. FormaPago: si el filtro fue por un solo método → código CFDI; si múltiples → 99
    const formaPagoCFDI = body.metodoPago
      ? (METODO_PAGO_CFDI[body.metodoPago] ?? '99')
      : '99'

    // 13. CFDIInput con InformacionGlobal — hora local México (o la seleccionada por el usuario)
    const fechaExpedicion = body.fechaExpedicion ?? fechaHoraMexico()

    const cfdiInput: CFDIInput = {
      tenantId:              profile.tenant_id,
      tipoComprobante:       'I',
      serie:                 serieCFDI.serie,
      folio:                 String(nextFolio),
      fechaExpedicion,
      formaPago:             formaPagoCFDI,
      metodoPago:            'PUE',
      lugarExpedicion:       tenant.codigo_postal,
      receptorRFC:           RFC_PUBLICO_GENERAL,
      receptorNombre:        NOMBRE_PUBLICO_GENERAL,
      receptorRegimenFiscal: REGIMEN_SIN_OBLIGACIONES,
      receptorCP:            tenant.codigo_postal,
      receptorUsoCFDI:       USO_CFDI_SIN_EFECTOS,
      conceptos:             conceptosCFDI,
      informacionGlobal:     body.informacionGlobal,
    }

    // 14. Build XML
    const xmlSinSello = buildCFDIXML({
      input:         cfdiInput,
      totales,
      emisorRFC:     tenant.rfc,
      emisorNombre:  tenant.razon_social,
      emisorRegimen: tenant.regimen_fiscal,
      noCertificado: csd.no_certificado,
      cerBase64:     csd.cer_base64,
    })

    // 15. Cadena original + firma
    const cadenaOriginal = generateCadenaOriginal({
      cfdiInput,
      totales,
      emisorRFC:     tenant.rfc,
      emisorNombre:  tenant.razon_social,
      emisorRegimen: tenant.regimen_fiscal,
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

    // 16. Timbrar con FINKOK
    const stampResult = await stampCFDI(xmlSellado, getFinkokCredenciales(tenant))
    if (!stampResult.success || !stampResult.uuid) {
      console.error('[stamp/global] Finkok error:', {
        code:      stampResult.error?.code,
        message:   stampResult.error?.message,
        tenantId:  profile.tenant_id,
        sucursalId: body.sucursalId,
        orders:    body.ordenIds.length,
      })
      return NextResponse.json(
        { error: 'Error al timbrar', detail: stampResult.error?.message ?? 'Error desconocido' },
        { status: 500 }
      )
    }

    // 16b. El timbre ya fue consumido en Finkok; se descuenta aquí, fuera de
    // la transacción de guardado, para que el conteo sea fiel al consumo real
    // del PAC aunque el guardado local falle después.
    await descontarTimbre(tenant.id)

    // 17. Transacción atómica: INSERT invoice + UPDATE ordenes
    const client = await pool.connect()
    let invoiceId: string
    try {
      await client.query('BEGIN')
      await applyTenantContext(client)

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
          profile.tenant_id,
          receptorId,
          serieCFDI.serie,
          nextFolio,
          stampResult.uuid,
          stampResult.xml,
          tenant.rfc,
          tenant.razon_social,
          RFC_PUBLICO_GENERAL,
          NOMBRE_PUBLICO_GENERAL,
          parseFloat(totales.subtotal),
          parseFloat(totales.totalImpuestosTrasladados),
          parseFloat(totales.total),
          formaPagoCFDI,
          'PUE',
          USO_CFDI_SIN_EFECTOS,
          fechaExpedicion,
        ]
      )
      invoiceId = insertRes.rows[0].id

      await client.query(
        `UPDATE ordenes SET global_invoice_id = $1
         WHERE id = ANY($2) AND tenant_id = $3`,
        [invoiceId, body.ordenIds, profile.tenant_id]
      )

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    return NextResponse.json({
      success:   true,
      uuid:      stampResult.uuid,
      invoiceId,
      folio:     nextFolio,
      serie:     serieCFDI.serie,
      total:     parseFloat(totales.total),
      tickets:   body.ordenIds.length,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    console.error('[stamp/global] Unhandled error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
