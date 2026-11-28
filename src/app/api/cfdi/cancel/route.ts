import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { cancelCFDI } from '@/features/finkok-adapter/finkok-client'
import { decryptPrivateKey } from '@/features/csd-manager/csd-crypto'
import { getEmisorByRfc, getCSDForEmisor, getFinkokCredenciales } from '@/shared/lib/db/emisores'
import type { MotivoCancel } from '@/shared/types/cfdi.types'

pool.query(
  `ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS global_invoice_id_anterior UUID REFERENCES invoices(id) ON DELETE SET NULL`
).catch(() => {})

interface CancelBody {
  invoiceId: string
  motivo: MotivoCancel
  folioSustitucion?: string
}

export async function POST(request: Request) {
  try {
    // 1. Auth — cualquier usuario autenticado puede cancelar facturas
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const profileRes = await pool.query<{ role: string; tenant_id: string; full_name: string }>(
      'SELECT role, tenant_id, full_name FROM profiles WHERE id = $1',
      [session.userId]
    )
    const profile = profileRes.rows[0] ?? null

    if (!profile) {
      return NextResponse.json({ error: 'Perfil no encontrado' }, { status: 403 })
    }

    // 2. Parse body
    const body = (await request.json()) as CancelBody

    if (!body.invoiceId || !body.motivo) {
      return NextResponse.json(
        { error: 'invoiceId y motivo son requeridos' },
        { status: 400 }
      )
    }

    // Motivo 01 requiere folioSustitucion
    if (body.motivo === '01' && !body.folioSustitucion?.trim()) {
      return NextResponse.json(
        { error: 'Motivo 01 requiere el folio del CFDI sustituto' },
        { status: 400 }
      )
    }

    // 3. Get invoice
    const invoiceRes = await pool.query(
      'SELECT * FROM invoices WHERE id = $1 AND tenant_id = $2',
      [body.invoiceId, profile.tenant_id]
    )
    const invoice = invoiceRes.rows[0] ?? null

    if (!invoice) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 })
    }

    if (invoice.status === 'cancelled') {
      return NextResponse.json({ error: 'La factura ya está cancelada' }, { status: 400 })
    }

    if (!invoice.uuid_fiscal) {
      return NextResponse.json({ error: 'La factura no tiene UUID fiscal' }, { status: 400 })
    }

    // 4. Emisor que timbró esta factura — se resuelve por el RFC ya grabado
    // en la factura, no por la sucursal activa del usuario que cancela (una
    // factura de una sucursal se cancela con el CSD de esa sucursal aunque quien
    // cancele esté operando otra sucursal en ese momento).
    const tenant = await getEmisorByRfc(profile.tenant_id, invoice.emisor_rfc)

    if (!tenant) {
      return NextResponse.json({ error: 'Emisor de la factura no configurado' }, { status: 400 })
    }

    // 5. Get CSD del emisor resuelto
    const csd = await getCSDForEmisor(tenant.id)

    if (!csd) {
      return NextResponse.json({ error: 'No hay CSD activo' }, { status: 400 })
    }

    // 6. Cancel with Finkok
    const privateKeyDER = decryptPrivateKey(
      Buffer.from(csd.encrypted_key, 'base64'),
      Buffer.from(csd.iv, 'base64'),
      Buffer.from(csd.auth_tag, 'base64')
    )
    let result
    try {
      result = await cancelCFDI(
        tenant.rfc,
        invoice.uuid_fiscal,
        body.motivo,
        csd.cer_base64,
        privateKeyDER,
        body.folioSustitucion,
        getFinkokCredenciales(tenant)
      )
    } finally {
      privateKeyDER.fill(0)
    }

    if (!result.success) {
      console.error('[cfdi/cancel] Finkok rechazo la cancelacion:', result.error)
      return NextResponse.json(
        {
          error: 'Error al cancelar ante el SAT',
          detail: result.error?.message ?? 'Error desconocido',
        },
        { status: 500 }
      )
    }

    // 7. Update invoice — FIX: incluir folio_sustitucion=$2 y cancelled_by=$4
    await pool.query(
      `UPDATE invoices
       SET status            = 'cancelled',
           cancel_reason     = $1,
           folio_sustitucion = $2,
           cancelled_by      = $3,
           acuse_cancelacion = $4,
           updated_at        = NOW()
       WHERE id = $5`,
      [body.motivo, body.folioSustitucion ?? null, session.userId, result.acuse ?? null, body.invoiceId]
    )

    // 8. Si es una factura global, liberar las ordenes vinculadas para que
    //    puedan volver a seleccionarse y refacturarse (parcial o totalmente).
    const releaseRes = await pool.query(
      `UPDATE ordenes
       SET global_invoice_id          = NULL,
           global_invoice_id_anterior = global_invoice_id
       WHERE global_invoice_id = $1
         AND tenant_id = $2
         AND estado != 'cancelado'`,
      [body.invoiceId, profile.tenant_id]
    )

    return NextResponse.json({
      success: true,
      status:  result.status,
      acuse:   result.acuse,
      cancelledBy: profile.full_name,
      releasedTickets: releaseRes.rowCount ?? 0,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
