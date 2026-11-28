import { CheckCircle2, Download, AlertTriangle } from 'lucide-react'
import type { FacturarResponse } from '@/features/autofactura/types'

interface PasoExitoProps {
  resultado: FacturarResponse
  email: string
  folioTicket: string
}

export function PasoExito({ resultado, email, folioTicket }: PasoExitoProps) {
  const descargarUrl = (tipo: 'pdf' | 'xml') =>
    `/api/autofactura/descargar/${resultado.invoice_id}?tipo=${tipo}&ticket=${encodeURIComponent(folioTicket)}`

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
      <CheckCircle2 className="mx-auto h-14 w-14 text-green-500" />

      <div>
        <h2 className="text-xl font-bold text-gray-900">Factura generada exitosamente</h2>
        <p className="mt-1 text-sm text-gray-500">
          Folio: <span className="font-semibold text-gray-700">{resultado.serie}-{resultado.folio}</span>
        </p>
        <p className="mt-1 break-all font-mono text-xs text-gray-500">UUID: {resultado.uuid}</p>
      </div>

      {resultado.email_enviado ? (
        <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          Enviamos tu factura a {email}
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>No pudimos enviar el correo, descarga tus archivos aquí.</span>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <a
          href={descargarUrl('pdf')}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          <Download className="h-4 w-4" /> Descargar PDF
        </a>
        <a
          href={descargarUrl('xml')}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <Download className="h-4 w-4" /> Descargar XML
        </a>
      </div>
    </div>
  )
}
