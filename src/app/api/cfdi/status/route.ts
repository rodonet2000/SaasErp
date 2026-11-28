import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getStatusCFDI } from '@/features/finkok-adapter/finkok-client'
import { getEmisorByRfc, getFinkokCredenciales } from '@/shared/lib/db/emisores'

export async function GET(request: Request) {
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

    const { searchParams } = new URL(request.url)
    const invoiceId = searchParams.get('invoiceId')

    if (!invoiceId) {
      return NextResponse.json(
        { error: 'invoiceId es requerido' },
        { status: 400 }
      )
    }

    // Get invoice
    const invoiceRes = await pool.query<{
      uuid_fiscal: string
      total: number
      receptor_id: string
      emisor_rfc: string
    }>(
      'SELECT uuid_fiscal, total, receptor_id, emisor_rfc FROM invoices WHERE id = $1 AND tenant_id = $2',
      [invoiceId, profile.tenant_id]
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

    const status = await getStatusCFDI(
      emisor.rfc,
      receptor.rfc,
      String(invoice.total),
      invoice.uuid_fiscal,
      getFinkokCredenciales(emisor)
    )

    return NextResponse.json({ success: true, ...status })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
