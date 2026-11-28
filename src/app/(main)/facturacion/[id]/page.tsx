import { redirect, notFound } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { FacturaDetail } from '@/features/facturacion/components/factura-detail'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function FacturaDetailPage({ params }: PageProps) {
  const { id } = await params
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile) redirect('/login')

  const { rows: invoiceRows } = await pool.query<{
    id: string
    serie: string
    folio: number
    uuid_fiscal: string | null
    xml_timbrado: string | null
    subtotal: number
    iva: number
    total: number
    forma_pago: string
    metodo_pago: string
    uso_cfdi: string
    status: string
    motivo_cancelacion: string | null
    acuse_cancelacion: string | null
    created_at: string
    receptor_rfc: string | null
    receptor_razon_social: string | null
    receptor_codigo_postal: string | null
    receptor_regimen_fiscal: string | null
    receptor_email: string | null
  }>(
    `SELECT
       i.id, i.serie, i.folio, i.uuid_fiscal, i.xml_timbrado,
       i.subtotal, i.total_impuestos AS iva, i.total,
       i.forma_pago, i.metodo_pago, i.uso_cfdi, i.status,
       i.cancel_reason AS motivo_cancelacion, i.acuse_cancelacion, i.created_at,
       i.error_message,
       rf.rfc AS receptor_rfc,
       rf.razon_social AS receptor_razon_social,
       rf.codigo_postal AS receptor_codigo_postal,
       rf.regimen_fiscal AS receptor_regimen_fiscal,
       rf.email AS receptor_email
     FROM invoices i
     LEFT JOIN receptores_fiscal rf ON rf.id = i.receptor_id
     WHERE i.id = $1 AND i.tenant_id = $2`,
    [id, profile.tenant_id]
  )

  const invoice = invoiceRows[0] ?? null
  if (!invoice) notFound()

  const { rows: ordenesRows } = await pool.query<{ count: string }>(
    `SELECT COUNT(*) FROM ordenes WHERE global_invoice_id = $1 AND tenant_id = $2 AND estado != 'cancelado'`,
    [id, profile.tenant_id]
  )
  const ordenesVinculadas = Number(ordenesRows[0]?.count ?? 0)

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-4xl">
        <FacturaDetail
          invoice={{
            id: invoice.id,
            serie: invoice.serie,
            folio: invoice.folio,
            uuid_fiscal: invoice.uuid_fiscal,
            xml_timbrado: invoice.xml_timbrado,
            subtotal: invoice.subtotal,
            iva: invoice.iva,
            total: invoice.total,
            forma_pago: invoice.forma_pago,
            metodo_pago: invoice.metodo_pago,
            uso_cfdi: invoice.uso_cfdi,
            status: invoice.status as import('@/shared/types/cfdi.types').EstadoCFDI,
            motivo_cancelacion: invoice.motivo_cancelacion,
            acuse_cancelacion: invoice.acuse_cancelacion,
            created_at: invoice.created_at,
            receptor_rfc: invoice.receptor_rfc ?? '',
            receptor_nombre: invoice.receptor_razon_social ?? '',
            receptor_cp: invoice.receptor_codigo_postal ?? '',
            receptor_regimen: invoice.receptor_regimen_fiscal ?? '',
            receptor_email:  invoice.receptor_email ?? null,
            error_message:   (invoice as unknown as Record<string,unknown>).error_message as string | null ?? null,
          }}
          canCancel={profile.role === 'direccion' || profile.role === 'recepcion'}
          ordenesVinculadas={ordenesVinculadas}
        />
      </div>
    </div>
  )
}
