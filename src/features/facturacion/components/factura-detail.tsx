'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Download,
  FileText,
  XCircle,
  Loader2,
  CheckCircle2,
  Mail,
  RefreshCw,
  AlertTriangle,
  Layers,
  Undo2,
  Eye,
} from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/shared/lib/utils'
import { FORMAS_PAGO_SAT, METODOS_PAGO_SAT, USOS_CFDI_SAT, REGIMENES_SAT } from '@/shared/lib/constants'
import type { EstadoCFDI, MotivoCancel } from '@/shared/types/cfdi.types'
import { MOTIVOS_CANCEL } from '@/shared/types/cfdi.types'

interface InvoiceDetail {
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
  status: EstadoCFDI
  motivo_cancelacion: string | null
  acuse_cancelacion: string | null
  created_at: string
  receptor_rfc: string
  receptor_nombre: string
  receptor_cp: string
  receptor_regimen: string
  receptor_email: string | null
  error_message: string | null
}

interface FacturaDetailProps {
  invoice: InvoiceDetail
  canCancel: boolean
  ordenesVinculadas: number
}

const STATUS_CONFIG: Record<
  EstadoCFDI,
  { label: string; icon: typeof CheckCircle2; classes: string }
> = {
  draft: {
    label: 'Borrador',
    icon: FileText,
    classes: 'bg-gray-100 text-gray-700',
  },
  processing: {
    label: 'Procesando',
    icon: Loader2,
    classes: 'bg-yellow-100 text-yellow-700',
  },
  stamped: {
    label: 'Timbrada',
    icon: CheckCircle2,
    classes: 'bg-green-100 text-green-700',
  },
  cancelled: {
    label: 'Cancelada',
    icon: XCircle,
    classes: 'bg-red-100 text-red-700',
  },
  error: {
    label: 'Error',
    icon: XCircle,
    classes: 'bg-red-100 text-red-700',
  },
}

/**
 * El acuse de cancelacion que devuelve Finkok viene codificado en base64
 * (normalmente un XML firmado por el SAT). Si no se puede decodificar,
 * se muestra el valor original tal cual.
 */
function decodeAcuse(acuse: string): string {
  try {
    return atob(acuse)
  } catch {
    return acuse
  }
}

export function FacturaDetail({ invoice, canCancel, ordenesVinculadas }: FacturaDetailProps) {
  const router = useRouter()
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [motivo, setMotivo] = useState<MotivoCancel>('02')
  const [folioSust, setFolioSust] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sendResult, setSendResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [releasedTickets, setReleasedTickets] = useState<number | null>(null)
  const [showAcuseModal, setShowAcuseModal] = useState(false)

  const statusConfig = STATUS_CONFIG[invoice.status] ?? STATUS_CONFIG.draft
  const StatusIcon = statusConfig.icon
  const esFacturaGlobal = ordenesVinculadas > 0

  const handleDownloadXML = () => {
    if (!invoice.xml_timbrado) return

    const blob = new Blob([invoice.xml_timbrado], {
      type: 'application/xml',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${invoice.serie}-${invoice.folio}_${invoice.uuid_fiscal ?? 'draft'}.xml`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadAcuse = () => {
    if (!invoice.acuse_cancelacion) return

    const content = decodeAcuse(invoice.acuse_cancelacion)
    const isXml = content.trim().startsWith('<')
    const blob = new Blob([content], {
      type: isXml ? 'application/xml' : 'text/plain',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `acuse-cancelacion_${invoice.serie}-${invoice.folio}.${isXml ? 'xml' : 'txt'}`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadPDF = async () => {
    if (!invoice.xml_timbrado) return
    window.open(`/api/cfdi/download/pdf/${invoice.id}`, '_blank')
  }

  const handleSendEmail = async () => {
    setSending(true)
    setSendResult(null)
    try {
      const res = await fetch(`/api/cfdi/send-email/${invoice.id}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        setSendResult({ ok: false, msg: data.error ?? 'Error al enviar' })
      } else {
        setSendResult({ ok: true, msg: `Enviado a ${data.sentTo}` })
      }
    } catch {
      setSendResult({ ok: false, msg: 'Error de conexion' })
    } finally {
      setSending(false)
    }
  }

  const handleCancel = async () => {
    setCancelling(true)
    setCancelError(null)

    try {
      const res = await fetch('/api/cfdi/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: invoice.id,
          motivo,
          folioSustitucion: motivo === '01' ? folioSust : undefined,
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        setCancelError([data.error, data.detail].filter(Boolean).join(': ') || 'Error al cancelar')
        return
      }

      setReleasedTickets(typeof data.releasedTickets === 'number' ? data.releasedTickets : 0)
      router.refresh()
      setShowCancelModal(false)
    } catch {
      setCancelError('Error de conexion')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <button
            onClick={() => router.push('/facturacion')}
            className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a facturas
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            Factura {invoice.serie}-{invoice.folio}
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${statusConfig.classes}`}
            >
              <StatusIcon className="h-4 w-4" />
              {statusConfig.label}
            </span>
            <span className="text-sm text-gray-500">
              {formatDateTime(invoice.created_at)}
            </span>
            {esFacturaGlobal && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-700">
                <Layers className="h-4 w-4" />
                Factura Global · {ordenesVinculadas} ticket{ordenesVinculadas === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {invoice.status === 'error' && (
            <a
              href={`/facturacion/nueva?retry=${invoice.id}`}
              className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
            >
              <RefreshCw className="h-4 w-4" />
              Editar y reintentar
            </a>
          )}
          {invoice.xml_timbrado && invoice.status === 'stamped' && (
            <>
              <button
                onClick={handleDownloadPDF}
                className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <FileText className="h-4 w-4" />
                Descargar PDF
              </button>
              <button
                onClick={handleDownloadXML}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Descargar XML
              </button>
              <button
                onClick={handleSendEmail}
                disabled={sending}
                title={invoice.receptor_email ? `Enviar a ${invoice.receptor_email}` : 'El receptor no tiene correo registrado'}
                className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                Enviar por correo
              </button>
            </>
          )}

          {canCancel && invoice.status === 'stamped' && (
            <button
              onClick={() => setShowCancelModal(true)}
              className="inline-flex items-center gap-2 rounded-md bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-4 w-4" />
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/* Cancelación: tickets liberados */}
      {releasedTickets !== null && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
          <Undo2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <p className="text-sm text-emerald-800">
            Factura cancelada ante el SAT.{' '}
            {releasedTickets > 0
              ? <>Se liberaron <strong>{releasedTickets}</strong> ticket{releasedTickets === 1 ? '' : 's'} para volver a facturarse.</>
              : 'No había tickets vinculados para liberar.'}
          </p>
        </div>
      )}

      {/* Email result */}
      {sendResult && (
        <div
          className={`rounded-md px-4 py-3 text-sm ${
            sendResult.ok
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {sendResult.msg}
        </div>
      )}

      {/* Error message */}
      {invoice.status === 'error' && invoice.error_message && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-4 flex gap-3">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-800 mb-1">Error al timbrar con Finkok/SAT</p>
            <p className="text-sm text-red-700 font-mono">{invoice.error_message}</p>
            <p className="mt-2 text-xs text-red-600">
              Corrige los datos y usa el botón <strong>Editar y reintentar</strong> para volver a timbrar con el mismo folio.
            </p>
          </div>
        </div>
      )}

      {/* UUID */}
      {invoice.uuid_fiscal && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
          <p className="text-xs font-medium text-blue-600">UUID Fiscal</p>
          <p className="mt-1 font-mono text-sm text-blue-900">
            {invoice.uuid_fiscal}
          </p>
        </div>
      )}

      {/* Acuse de cancelacion */}
      {invoice.status === 'cancelled' && invoice.acuse_cancelacion && (
        <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          <p className="text-xs font-medium text-gray-600">Acuse de Cancelación SAT</p>
          <div className="flex gap-2">
            <button
              onClick={() => setShowAcuseModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-gray-700 ring-1 ring-gray-300 hover:bg-gray-100"
            >
              <Eye className="h-3.5 w-3.5" />
              Ver
            </button>
            <button
              onClick={handleDownloadAcuse}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-gray-700 ring-1 ring-gray-300 hover:bg-gray-100"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar
            </button>
          </div>
        </div>
      )}

      {/* Detail grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Receptor */}
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-500">
            Receptor
          </h3>
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">RFC</dt>
              <dd className="font-mono text-sm font-medium">
                {invoice.receptor_rfc}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Razon Social</dt>
              <dd className="text-sm font-medium">{invoice.receptor_nombre}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Codigo Postal</dt>
              <dd className="text-sm font-medium">{invoice.receptor_cp}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Regimen Fiscal</dt>
              <dd className="text-sm font-medium">
                {invoice.receptor_regimen}
              </dd>
            </div>
          </dl>
        </div>

        {/* Montos */}
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-500">
            Montos
          </h3>
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Subtotal</dt>
              <dd className="text-sm font-medium">
                {formatCurrency(invoice.subtotal)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">IVA</dt>
              <dd className="text-sm font-medium">
                {formatCurrency(invoice.iva)}
              </dd>
            </div>
            <div className="flex justify-between border-t pt-2">
              <dt className="text-base font-bold">Total</dt>
              <dd className="text-base font-bold text-blue-600">
                {formatCurrency(invoice.total)}
              </dd>
            </div>
            <div className="mt-4 flex justify-between gap-4">
              <dt className="text-sm text-gray-600 shrink-0">Forma de Pago</dt>
              <dd className="text-sm font-medium text-right">
                {invoice.forma_pago && FORMAS_PAGO_SAT[invoice.forma_pago]
                  ? <><span className="font-mono text-xs text-gray-500">{invoice.forma_pago}</span> — {FORMAS_PAGO_SAT[invoice.forma_pago]}</>
                  : invoice.forma_pago}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-gray-600 shrink-0">Método de Pago</dt>
              <dd className="text-sm font-medium text-right">
                {METODOS_PAGO_SAT[invoice.metodo_pago] ?? invoice.metodo_pago}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-gray-600 shrink-0">Uso CFDI</dt>
              <dd className="text-sm font-medium text-right">
                {USOS_CFDI_SAT[invoice.uso_cfdi] ?? invoice.uso_cfdi}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-gray-600 shrink-0">Régimen Receptor</dt>
              <dd className="text-sm font-medium text-right">
                {invoice.receptor_regimen && REGIMENES_SAT[invoice.receptor_regimen]
                  ? <><span className="font-mono text-xs text-gray-500">{invoice.receptor_regimen}</span> — {REGIMENES_SAT[invoice.receptor_regimen].split(' — ')[1]}</>
                  : invoice.receptor_regimen}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Acuse de cancelacion modal */}
      {showAcuseModal && invoice.acuse_cancelacion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Acuse de Cancelación SAT</h3>
              <button
                onClick={() => setShowAcuseModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md bg-gray-50 p-3 text-xs text-gray-700">
              {decodeAcuse(invoice.acuse_cancelacion)}
            </pre>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={handleDownloadAcuse}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Descargar
              </button>
              <button
                onClick={() => setShowAcuseModal(false)}
                className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900">
              Cancelar Factura
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Esta accion enviara la solicitud de cancelacion al SAT.
            </p>

            {esFacturaGlobal && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p className="text-sm text-amber-800">
                  Esta es una <strong>factura global</strong> con <strong>{ordenesVinculadas}</strong> ticket{ordenesVinculadas === 1 ? '' : 's'} vinculado{ordenesVinculadas === 1 ? '' : 's'}.
                  Al cancelarla, esos tickets se liberarán para poder refacturarse.
                </p>
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Motivo de cancelacion
                </label>
                <select
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value as MotivoCancel)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {MOTIVOS_CANCEL.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {motivo === '01' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    UUID de sustitucion
                  </label>
                  <input
                    type="text"
                    value={folioSust}
                    onChange={(e) => setFolioSust(e.target.value)}
                    placeholder="UUID del CFDI que sustituye"
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              {cancelError && (
                <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                  {cancelError}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Cerrar
              </button>
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Confirmar cancelacion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
