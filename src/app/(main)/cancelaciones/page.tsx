import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { CancelacionesList } from '@/features/cancelaciones/components/cancelaciones-list'

export default async function CancelacionesPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'recepcion' && session.role !== 'direccion') redirect('/dashboard')

  // Recepción: solo su sucursal. Dirección: todas las sucursales del tenant.
  const params: unknown[] = [session.tenantId]
  let sucursalClause = ''
  if (session.role === 'recepcion' && session.sucursalId) {
    params.push(session.sucursalId)
    sucursalClause = `AND o.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query<{
    id: string
    folio_ticket: string | null
    fecha: string
    estado: string
    metodo_pago: string | null
    total: string
    paciente_nombre: string
    sucursal_nombre: string
    invoice_id: string | null
    invoice_status: string | null
    invoice_serie: string | null
    invoice_folio: number | null
    global_invoice_id: string | null
    tickets_vinculados: string
  }>(
    `SELECT
       o.id, o.folio_ticket, o.fecha::text AS fecha, o.estado, o.metodo_pago, o.total,
       COALESCE(o.invoice_id, o.global_invoice_id) AS invoice_id,
       o.global_invoice_id,
       pa.nombre AS paciente_nombre,
       COALESCE(s.nombre, '—') AS sucursal_nombre,
       inv.status AS invoice_status,
       inv.serie  AS invoice_serie,
       inv.folio  AS invoice_folio,
       (SELECT COUNT(*) FROM ordenes o2
          WHERE o2.global_invoice_id = o.global_invoice_id
            AND o2.tenant_id = o.tenant_id
            AND o2.estado != 'cancelado') AS tickets_vinculados
     FROM ordenes o
     JOIN pacientes pa ON pa.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     LEFT JOIN invoices inv ON inv.id = COALESCE(o.invoice_id, o.global_invoice_id)
     WHERE o.tenant_id = $1
       ${sucursalClause}
       AND o.fecha >= CURRENT_DATE - INTERVAL '30 days'
     ORDER BY o.fecha DESC, o.created_at DESC
     LIMIT 300`,
    params
  )

  // Sucursales para filtro (solo dirección las necesita)
  const sucursalesRows = session.role === 'direccion'
    ? (await pool.query<{ id: string; nombre: string }>(
        'SELECT id, nombre FROM sucursales WHERE tenant_id=$1 AND is_active=true ORDER BY nombre',
        [session.tenantId]
      )).rows
    : []

  const ordenes = rows.map(r => ({
    ...r,
    total: Number(r.total),
    tickets_vinculados: Number(r.tickets_vinculados),
  }))

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Cancelaciones</h1>
          <p className="mt-1 text-sm text-gray-500">
            {session.role === 'recepcion'
              ? 'Órdenes de tu sucursal de los últimos 30 días.'
              : 'Órdenes de todas las sucursales de los últimos 30 días.'}
            {' Haz clic en "Cancelar Orden" para anular el ticket y su CFDI si aplica.'}
          </p>
        </div>

        <CancelacionesList
          ordenes={ordenes}
          isDireccion={session.role === 'direccion'}
          sucursales={sucursalesRows}
        />
      </div>
    </div>
  )
}
