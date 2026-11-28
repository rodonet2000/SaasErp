import { NextResponse } from 'next/server'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getStatusCFDI } from '@/features/finkok-adapter/finkok-client'
import { getEmisorByRfc, getFinkokCredenciales } from '@/shared/lib/db/emisores'

interface SyncBody {
  invoiceId: string
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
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

    const body = (await request.json()) as SyncBody
    if (!body.invoiceId) {
      return NextResponse.json(
        { error: 'invoiceId es requerido' },
        { status: 400 }
      )
    }

    // Get invoice
    const invoiceRes = await pool.query<{
      id: string
      uuid_fiscal: string
      total: number
      receptor_id: string
      status: string
      emisor_rfc: string
    }>(
      'SELECT id, uuid_fiscal, total, receptor_id, status, emisor_rfc FROM invoices WHERE id = $1 AND tenant_id = $2',
      [body.invoiceId, profile.tenant_id]
    )
    const invoice = invoiceRes.rows[0] ?? null

    if (!invoice || !invoice.uuid_fiscal) {
      return NextResponse.json(
        { error: 'Factura no encontrada o sin UUID' },
        { status: 404 }
      )
    }

    // Get receptor RFC
    const receptorRes = await pool.query<{ rfc: string }>(
      'SELECT rfc FROM receptores_fiscal WHERE id = $1',
      [invoice.receptor_id]
    )
    const receptor = receptorRes.rows[0] ?? null

    // Emisor que timbró esta factura (por su RFC grabado)
    const emisor = await getEmisorByRfc(profile.tenant_id, invoice.emisor_rfc)

    if (!emisor?.rfc || !receptor?.rfc) {
      return NextResponse.json(
        { error: 'Datos fiscales incompletos' },
        { status: 400 }
      )
    }

    // Query status from SAT
    const satStatus = await getStatusCFDI(
      emisor.rfc,
      receptor.rfc,
      String(invoice.total),
      invoice.uuid_fiscal,
      getFinkokCredenciales(emisor)
    )

    let updated = false
    let releasedTickets = 0

    // If SAT status is Cancelled but local is stamped/draft/etc., sync it
    if (
      satStatus.estado?.toLowerCase() === 'cancelado' &&
      invoice.status !== 'cancelled'
    ) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await applyTenantContext(client)

        // Update invoice status
        await client.query(
          `UPDATE invoices
           SET status = 'cancelled',
               cancel_reason = COALESCE(cancel_reason, '02'),
               cancelled_by = COALESCE(cancelled_by, $1),
               updated_at = NOW()
           WHERE id = $2`,
          [session.userId, invoice.id]
        )

        // Release orders if it is a global invoice
        const releaseRes = await client.query(
          `UPDATE ordenes
           SET global_invoice_id          = NULL,
               global_invoice_id_anterior = global_invoice_id
           WHERE global_invoice_id = $1
             AND tenant_id = $2
             AND estado != 'cancelado'`,
          [invoice.id, profile.tenant_id]
        )
        releasedTickets = releaseRes.rowCount ?? 0

        await client.query('COMMIT')
        updated = true
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    return NextResponse.json({
      success: true,
      satStatus,
      updated,
      releasedTickets,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
