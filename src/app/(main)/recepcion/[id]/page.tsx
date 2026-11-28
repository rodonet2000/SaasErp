import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, FileText, CloudUpload } from 'lucide-react'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { TicketPreview } from '@/features/recepcion/components/ticket-preview'
import { TicketPrint } from '@/features/recepcion/components/ticket-print'
import { CancelOrdenButton } from '@/features/recepcion/components/cancel-orden-button'
import { ArchivosEstudio } from '@/features/recepcion/components/archivos-estudio'

interface OrdenDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function OrdenDetailPage({ params }: OrdenDetailPageProps) {
  const { id } = await params
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'recepcion' && session.role !== 'direccion') redirect('/dashboard')

  const { rows } = await pool.query(
    `SELECT
       o.id, o.folio_ticket, o.fecha, o.prioridad, o.metodo_pago, o.subtotal, o.descuento,
       o.total, o.pago_recibido, o.cambio, o.estado, o.created_at, o.notas, o.fecha_entrega,
       o.invoice_id,
       json_build_object('nombre', pa.nombre, 'edad', pa.edad) AS pacientes,
       json_build_object('nombre', d.nombre) AS doctores,
       json_build_object('full_name', pf.full_name) AS profiles,
       json_build_object(
         'nombre', s.nombre,
         'direccion', s.direccion,
         'telefono', s.telefono
       ) AS sucursales,
       json_build_object(
         'razon_social', t.razon_social,
         'rfc', t.rfc,
         'nombre', t.nombre
       ) AS tenant,
       COALESCE(
         json_agg(
           json_build_object(
             'id', oi.id,
             'estudio_id', oi.estudio_id,
             'cantidad', oi.cantidad,
             'precio_unitario', oi.precio_unitario,
             'descuento_unitario', oi.descuento_unitario,
             'importe', oi.importe,
             'estudios', json_build_object(
               'nombre', e.nombre,
               'clave_sat', COALESCE(e.clave_sat, ''),
               'clave_unidad_sat', COALESCE(e.clave_unidad_sat, 'E48')
             )
           )
         ) FILTER (WHERE oi.id IS NOT NULL), '[]'
       ) AS orden_items
     FROM ordenes o
     JOIN pacientes pa ON pa.id = o.paciente_id
     JOIN doctores d ON d.id = o.doctor_id
     LEFT JOIN profiles pf ON pf.id = o.atendido_por
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     LEFT JOIN tenants t ON t.id = o.tenant_id
     LEFT JOIN orden_items oi ON oi.orden_id = o.id
     LEFT JOIN estudios e ON e.id = oi.estudio_id
     WHERE o.id = $1 AND o.tenant_id = $2
     GROUP BY o.id, pa.nombre, pa.edad, d.nombre, pf.full_name,
              s.nombre, s.direccion, s.telefono, t.razon_social, t.rfc, t.nombre`,
    [id, session.tenantId]
  )

  if (!rows[0]) notFound()
  const orden = rows[0]

  // Archivos del estudio para este doctor
  const { rows: archivos } = await pool.query(
    `SELECT id, tipo, nombre, url, size_kb, created_at,
            (SELECT full_name FROM profiles WHERE id = ea.uploaded_by) AS subido_por
     FROM estudio_archivos ea
     WHERE orden_id = $1
     ORDER BY created_at DESC`,
    [id]
  )

  const isDireccion = session.role === 'direccion'
  const cancelable  = orden.estado !== 'cancelado'
  const canUploadFiles = ['recepcion', 'administracion', 'direccion'].includes(session.role)

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-lg">
        <div className="print:hidden mb-6 flex items-center justify-between gap-2">
          <Link
            href="/recepcion"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a órdenes
          </Link>
          <div className="flex items-center gap-2">
            {cancelable && (
              <CancelOrdenButton
                ordenId={id}
                folioTicket={orden.folio_ticket}
                total={Number(orden.total)}
                hasFactura={!!orden.invoice_id}
              />
            )}
            {orden.estado !== 'cancelado' && (
              <Link
                href={`/facturacion/nueva?orden_id=${id}`}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <FileText className="h-4 w-4" />
                Facturar esta orden
              </Link>
            )}
          </div>
        </div>
        <TicketPrint sucursalNombre={orden.sucursales?.nombre} folio={orden.folio_ticket}>
          <TicketPreview orden={orden} />
        </TicketPrint>

        {/* Archivos del estudio — visibles solo en pantalla, no en impresión */}
        <div id="archivos" className="print:hidden mt-6 bg-white rounded-xl border border-gray-200 p-5 scroll-mt-6">
          <div className="flex items-center gap-2 mb-4">
            <CloudUpload className="h-5 w-5 text-brand-500" />
            <h2 className="font-semibold text-gray-900">Archivos en la Nube</h2>
            <span className="ml-auto text-xs text-gray-400">
              Visibles para el doctor en su portal
            </span>
          </div>
          <ArchivosEstudio
            ordenId={id}
            archivos={archivos as {
              id: string; tipo: string; nombre: string; url: string;
              size_kb: number | null; created_at: string; subido_por: string | null
            }[]}
            canUpload={canUploadFiles}
          />
        </div>
      </div>
    </div>
  )
}
