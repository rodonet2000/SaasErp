'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { getSerieForSucursal, getNextFolio, formatFolioTicket } from '@/shared/lib/db/series'
import { getEmisorByRfc, getCSDForEmisor, getFinkokCredenciales } from '@/shared/lib/db/emisores'
import { ordenSchema } from '@/shared/lib/validations'
import { fechaHoyMexico } from '@/shared/lib/utils'
import type { EstadoOrden } from '@/shared/types/database'

pool.query(
  `ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS global_invoice_id_anterior UUID REFERENCES invoices(id) ON DELETE SET NULL`
).catch(() => {})

interface CreateOrdenInput {
  paciente_nombre: string
  paciente_edad?: number | null
  paciente_fecha_nacimiento?: string | null
  paciente_telefono?: string | null
  paciente_email?: string | null
  doctor_id: string
  items: Array<{
    estudio_id: string
    cantidad: number
    precio_unitario: number
    descuento_unitario?: number
    importe: number
  }>
  metodo_pago: string
  prioridad?: string
  descuento?: number
  pago_recibido: number
  fecha_entrega?: string | null
  notas?: string | null
  convenio_id?: string | null
  serie_override?: string | null
}

export async function createOrden(data: CreateOrdenInput) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado' }
  const effectiveSucursalId = await getEffectiveSucursalId(session)

  const parsed = ordenSchema.safeParse(data)
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const { data: v } = parsed
  const client = await pool.connect()

  // Obtener folio antes de la transacción (next_folio tiene su propio lock)
  let folioTicket: string | null = null
  if (effectiveSucursalId) {
    let serieStr: string | null = null

    if (data.serie_override) {
      // Verificar que la serie solicitada existe y pertenece a la sucursal
      const { rows: sr } = await pool.query<{ serie: string }>(
        `SELECT serie FROM series_folios
         WHERE tenant_id=$1 AND sucursal_id=$2 AND serie=$3
           AND tipo='ticket' AND is_active=true
         LIMIT 1`,
        [session.tenantId, effectiveSucursalId, data.serie_override]
      )
      serieStr = sr[0]?.serie ?? null
    } else {
      const serieObj = await getSerieForSucursal(session.tenantId, effectiveSucursalId, 'ticket')
      serieStr = serieObj?.serie ?? null
    }

    if (serieStr) {
      const folio = await getNextFolio(session.tenantId, serieStr)
      folioTicket = formatFolioTicket(serieStr, folio)
    }
  }

  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // Find or create paciente
    let pacienteId: string
    const { rows: existing } = await client.query(
      `SELECT id FROM pacientes WHERE tenant_id=$1 AND LOWER(nombre)=LOWER($2) LIMIT 1`,
      [session.tenantId, v.paciente_nombre.trim()]
    )
    if (existing[0]) {
      pacienteId = existing[0].id
    } else {
      const { rows: newP } = await client.query(
        `INSERT INTO pacientes (tenant_id, nombre, edad, fecha_nacimiento, telefono, email)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [session.tenantId, v.paciente_nombre.trim(), v.paciente_edad ?? null,
         v.paciente_fecha_nacimiento ?? null,
         v.paciente_telefono ?? null, v.paciente_email ?? null]
      )
      pacienteId = newP[0].id
    }

    // item.importe ya incluye el descuento por concepto, por lo que subtotal ES el total a cobrar.
    // descuento es solo informativo (suma de descuento_unitario de los items) para el ticket.
    const subtotal = v.items.reduce((sum, item) => sum + item.importe, 0)
    const descuento = v.descuento ?? 0
    const total = subtotal
    const cambio = v.pago_recibido - total

    const { rows: ordenRows } = await client.query(
      `INSERT INTO ordenes (
         tenant_id, sucursal_id, paciente_id, doctor_id, atendido_por,
         fecha, prioridad, metodo_pago, subtotal, descuento, total,
         pago_recibido, cambio, fecha_entrega, notas, estado, folio_ticket, convenio_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'pendiente',$16,$17)
       RETURNING id`,
      [
        session.tenantId, effectiveSucursalId, pacienteId, v.doctor_id, session.userId,
        fechaHoyMexico(), v.prioridad ?? 'normal', v.metodo_pago,
        subtotal, descuento, total, v.pago_recibido, cambio > 0 ? cambio : 0,
        v.fecha_entrega ?? null, v.notas ?? null, folioTicket, v.convenio_id ?? null,
      ]
    )
    const ordenId = ordenRows[0].id

    for (const item of v.items) {
      await client.query(
        `INSERT INTO orden_items (orden_id, tenant_id, estudio_id, cantidad, precio_unitario, descuento_unitario, importe)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [ordenId, session.tenantId, item.estudio_id, item.cantidad, item.precio_unitario, item.descuento_unitario ?? 0, item.importe]
      )
    }

    await client.query('COMMIT')
    redirect(`/recepcion/${ordenId}`)
  } catch (err) {
    await client.query('ROLLBACK')
    if (err instanceof Error && err.message === 'NEXT_REDIRECT') throw err
    return { error: 'Error al crear la orden' }
  } finally {
    client.release()
  }
}

export async function cancelOrden(
  ordenId: string,
  motivo?: string,
  folioSustitucion?: string
): Promise<{ success?: boolean; error?: string }> {
  const session = await getSession()
  if (!session) return { error: 'No autenticado' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // Verificar que la orden existe y pertenece al tenant
    const { rows: ordenRows } = await client.query<{
      id: string; estado: string; invoice_id: string | null; global_invoice_id: string | null
    }>(
      'SELECT id, estado, invoice_id, global_invoice_id FROM ordenes WHERE id=$1 AND tenant_id=$2',
      [ordenId, session.tenantId]
    )
    const orden = ordenRows[0]
    if (!orden) { await client.query('ROLLBACK'); return { error: 'Orden no encontrada' } }
    if (orden.estado === 'cancelado') { await client.query('ROLLBACK'); return { error: 'La orden ya está cancelada' } }

    // La orden puede estar facturada individualmente o como parte de una factura global
    const targetInvoiceId = orden.invoice_id ?? orden.global_invoice_id

    // Si tiene factura vigente, cancelar CFDI ante Finkok
    if (targetInvoiceId) {
      const { rows: invRows } = await client.query<{
        status: string; uuid_fiscal: string | null; emisor_rfc: string
      }>(
        'SELECT status, uuid_fiscal, emisor_rfc FROM invoices WHERE id=$1',
        [targetInvoiceId]
      )
      const inv = invRows[0]

      if (inv && inv.status !== 'cancelled' && inv.uuid_fiscal) {
        // Emisor que timbró esta factura (por su RFC grabado), no la sucursal
        // activa del usuario que cancela.
        const emisor = await getEmisorByRfc(session.tenantId, inv.emisor_rfc)
        const csd = emisor ? await getCSDForEmisor(emisor.id) : null
        if (!emisor || !csd) {
          await client.query('ROLLBACK')
          return { error: 'RFC o CSD no configurado' }
        }

        const { cancelCFDI } = await import('@/features/finkok-adapter/finkok-client')
        const { decryptPrivateKey } = await import('@/features/csd-manager/csd-crypto')
        const privateKeyDER = decryptPrivateKey(
          Buffer.from(csd.encrypted_key, 'base64'),
          Buffer.from(csd.iv, 'base64'),
          Buffer.from(csd.auth_tag, 'base64')
        )
        let result
        try {
          result = await cancelCFDI(
            emisor.rfc,
            inv.uuid_fiscal,
            (motivo ?? '02') as import('@/shared/types/cfdi.types').MotivoCancel,
            csd.cer_base64,
            privateKeyDER,
            folioSustitucion,
            getFinkokCredenciales(emisor)
          )
        } finally {
          privateKeyDER.fill(0)
        }

        if (!result.success) {
          await client.query('ROLLBACK')
          return { error: `Error al cancelar CFDI: ${result.error?.message ?? 'Error desconocido'}` }
        }

        // Actualizar factura con log de quién canceló
        await client.query(
          `UPDATE invoices
           SET status            = 'cancelled',
               cancel_reason     = $1,
               folio_sustitucion = $2,
               cancelled_by      = $3,
               acuse_cancelacion = $4,
               updated_at        = NOW()
           WHERE id = $5`,
          [motivo ?? '02', folioSustitucion ?? null, session.userId, result.acuse ?? null, targetInvoiceId]
        )

        // Si era una factura global, liberar las demás ordenes vinculadas
        // para que puedan volver a seleccionarse y refacturarse
        if (orden.global_invoice_id && targetInvoiceId === orden.global_invoice_id) {
          await client.query(
            `UPDATE ordenes
             SET global_invoice_id          = NULL,
                 global_invoice_id_anterior = global_invoice_id
             WHERE global_invoice_id = $1
               AND tenant_id = $2
               AND estado != 'cancelado'
               AND id != $3`,
            [targetInvoiceId, session.tenantId, ordenId]
          )
        }
      }
    }

    // Cancelar la orden: montos en cero + estado cancelado
    await client.query(
      `UPDATE ordenes
       SET estado        = 'cancelado',
           subtotal      = 0,
           descuento     = 0,
           total         = 0,
           pago_recibido = 0,
           cambio        = 0,
           updated_at    = NOW()
       WHERE id = $1`,
      [ordenId]
    )

    await client.query('COMMIT')
    return { success: true }
  } catch (err) {
    await client.query('ROLLBACK')
    return { error: err instanceof Error ? err.message : 'Error interno' }
  } finally {
    client.release()
  }
}

export async function cancelCFDIOnly(
  ordenId: string,
  motivo: string,
  folioSustitucion?: string
): Promise<{ success?: boolean; error?: string }> {
  const session = await getSession()
  if (!session) return { error: 'No autenticado' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    const { rows: ordenRows } = await client.query<{
      id: string; invoice_id: string | null; global_invoice_id: string | null
    }>(
      'SELECT id, invoice_id, global_invoice_id FROM ordenes WHERE id=$1 AND tenant_id=$2',
      [ordenId, session.tenantId]
    )
    const orden = ordenRows[0]
    if (!orden) { await client.query('ROLLBACK'); return { error: 'Orden no encontrada' } }

    const targetInvoiceId = orden.invoice_id ?? orden.global_invoice_id
    if (!targetInvoiceId) { await client.query('ROLLBACK'); return { error: 'La orden no tiene factura' } }

    const { rows: invRows } = await client.query<{
      status: string; uuid_fiscal: string | null; emisor_rfc: string
    }>(
      'SELECT status, uuid_fiscal, emisor_rfc FROM invoices WHERE id=$1',
      [targetInvoiceId]
    )
    const inv = invRows[0]
    if (!inv || inv.status === 'cancelled') {
      await client.query('ROLLBACK')
      return { error: 'La factura ya está cancelada' }
    }
    if (!inv.uuid_fiscal) {
      await client.query('ROLLBACK')
      return { error: 'La factura no tiene UUID fiscal registrado' }
    }

    // Emisor que timbró esta factura (por su RFC grabado), no la sucursal
    // activa del usuario que cancela.
    const emisor = await getEmisorByRfc(session.tenantId, inv.emisor_rfc)
    const csd = emisor ? await getCSDForEmisor(emisor.id) : null
    if (!emisor || !csd) {
      await client.query('ROLLBACK')
      return { error: 'RFC o CSD no configurado' }
    }

    const { cancelCFDI } = await import('@/features/finkok-adapter/finkok-client')
    const { decryptPrivateKey } = await import('@/features/csd-manager/csd-crypto')
    const privateKeyDER = decryptPrivateKey(
      Buffer.from(csd.encrypted_key, 'base64'),
      Buffer.from(csd.iv, 'base64'),
      Buffer.from(csd.auth_tag, 'base64')
    )
    let result
    try {
      result = await cancelCFDI(
        emisor.rfc,
        inv.uuid_fiscal,
        motivo as import('@/shared/types/cfdi.types').MotivoCancel,
        csd.cer_base64,
        privateKeyDER,
        folioSustitucion,
        getFinkokCredenciales(emisor)
      )
    } finally {
      privateKeyDER.fill(0)
    }

    if (!result.success) {
      await client.query('ROLLBACK')
      return { error: `Error al cancelar CFDI: ${result.error?.message ?? 'Error desconocido'}` }
    }

    await client.query(
      `UPDATE invoices
         SET status='cancelled', cancel_reason=$1, folio_sustitucion=$2,
             cancelled_by=$3, acuse_cancelacion=$4, updated_at=NOW()
       WHERE id=$5`,
      [motivo, folioSustitucion ?? null, session.userId, result.acuse ?? null, targetInvoiceId]
    )

    // Si era una factura global, liberar las ordenes vinculadas (incluyendo esta)
    // para que puedan volver a seleccionarse y refacturarse
    if (orden.global_invoice_id && targetInvoiceId === orden.global_invoice_id) {
      await client.query(
        `UPDATE ordenes
         SET global_invoice_id          = NULL,
             global_invoice_id_anterior = global_invoice_id
         WHERE global_invoice_id = $1
           AND tenant_id = $2
           AND estado != 'cancelado'`,
        [targetInvoiceId, session.tenantId]
      )
    }

    await client.query('COMMIT')
    return { success: true }
  } catch (err) {
    await client.query('ROLLBACK')
    return { error: err instanceof Error ? err.message : 'Error interno' }
  } finally {
    client.release()
  }
}

export async function updateOrdenEstado(id: string, estado: string) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado' }

  const validEstados: EstadoOrden[] = ['pendiente', 'en_proceso', 'entregado', 'cancelado']
  if (!validEstados.includes(estado as EstadoOrden)) return { error: 'Estado inválido' }

  await pool.query(
    `UPDATE ordenes SET estado=$1, updated_at=NOW() WHERE id=$2`,
    [estado, id]
  )
  return { success: true }
}

const ORDEN_LIST_SELECT = `
  SELECT
     o.id, o.fecha, o.folio_ticket, o.prioridad, o.metodo_pago, o.subtotal, o.descuento,
     o.total, o.pago_recibido, o.cambio, o.estado, o.created_at, o.notas, o.fecha_entrega,
     json_build_object('id', p.id, 'nombre', p.nombre) AS pacientes,
     json_build_object('id', d.id, 'nombre', d.nombre) AS doctores,
     COALESCE(
       json_agg(
         json_build_object(
           'id', oi.id,
           'estudio_id', oi.estudio_id,
           'cantidad', oi.cantidad,
           'precio_unitario', oi.precio_unitario,
           'importe', oi.importe,
           'estudios', json_build_object('nombre', e.nombre)
         )
       ) FILTER (WHERE oi.id IS NOT NULL), '[]'
     ) AS orden_items
   FROM ordenes o
   JOIN pacientes p ON p.id = o.paciente_id
   JOIN doctores d ON d.id = o.doctor_id
   LEFT JOIN orden_items oi ON oi.orden_id = o.id
   LEFT JOIN estudios e ON e.id = oi.estudio_id
`

export async function getOrdenesDelDia(sucursalId?: string, fecha?: string, fechaFin?: string) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado', data: null }

  const targetDate = fecha || fechaHoyMexico()
  const targetDateFin = fechaFin || targetDate
  const effectiveSucursalId = await getEffectiveSucursalId(session)
  // recepcion: siempre su sucursal fija; direccion: sucursal activa; arg externo como fallback
  const filterSucursal = session.role === 'recepcion'
    ? session.sucursalId
    : (sucursalId ?? effectiveSucursalId ?? null)

  const params: unknown[] = [session.tenantId, targetDate, targetDateFin]
  let sucursalClause = ''
  if (filterSucursal) {
    params.push(filterSucursal)
    sucursalClause = `AND o.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query(
    `${ORDEN_LIST_SELECT}
     WHERE o.tenant_id = $1 AND o.fecha BETWEEN $2 AND $3 ${sucursalClause}
     GROUP BY o.id, p.id, d.id
     ORDER BY o.created_at DESC`,
    params
  )

  return { data: rows, error: null }
}

/**
 * Busca ordenes por folio de ticket o nombre de paciente sin restriccion de
 * fechas — a diferencia de getOrdenesDelDia, recorre todo el historico del
 * tenant (limitado por sucursal segun el rol, igual que el listado normal).
 */
export async function buscarOrdenesGlobal(query: string, sucursalId?: string) {
  const session = await getSession()
  if (!session) return { error: 'No autenticado', data: null }

  const term = query.trim()
  if (term.length < 2) return { data: [], error: null }

  const effectiveSucursalId = await getEffectiveSucursalId(session)
  const filterSucursal = session.role === 'recepcion'
    ? session.sucursalId
    : (sucursalId ?? effectiveSucursalId ?? null)

  const params: unknown[] = [session.tenantId, `%${term}%`]
  let sucursalClause = ''
  if (filterSucursal) {
    params.push(filterSucursal)
    sucursalClause = `AND o.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query(
    `${ORDEN_LIST_SELECT}
     WHERE o.tenant_id = $1
       AND (o.folio_ticket ILIKE $2 OR p.nombre ILIKE $2)
       ${sucursalClause}
     GROUP BY o.id, p.id, d.id
     ORDER BY o.fecha DESC, o.created_at DESC
     LIMIT 100`,
    params
  )

  return { data: rows, error: null }
}
