'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { cancelOrden, cancelCFDIOnly } from '@/actions/ordenes'
import type { MotivoCancel } from '@/shared/types/cfdi.types'
import { MOTIVOS_CANCEL } from '@/shared/types/cfdi.types'

interface Props {
  ordenId: string
  folioTicket: string | null
  total: number
  hasFactura: boolean
  cfdiOnly?: boolean   // true = solo cancela CFDI, sin tocar el ticket
  esFacturaGlobal?: boolean
  ticketsVinculados?: number
  onClose: () => void
}

export function CancelOrdenModal({
  ordenId, folioTicket, total, hasFactura, cfdiOnly = false,
  esFacturaGlobal = false, ticketsVinculados = 0, onClose,
}: Props) {
  const router = useRouter()
  const [motivo, setMotivo]       = useState<MotivoCancel>('02')
  const [folioSust, setFolioSust] = useState('')
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState<string | null>(null)

  const fmtMoney = (n: number) =>
    n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  async function handleConfirm() {
    setLoading(true)
    setError(null)

    let result: { success?: boolean; error?: string } | undefined

    if (cfdiOnly) {
      result = await cancelCFDIOnly(
        ordenId,
        motivo,
        motivo === '01' ? folioSust.trim() || undefined : undefined
      )
    } else {
      result = await cancelOrden(
        ordenId,
        hasFactura ? motivo : undefined,
        hasFactura && motivo === '01' ? folioSust.trim() || undefined : undefined
      )
    }

    setLoading(false)

    if (result?.error) {
      setError(result.error)
      return
    }

    onClose()
    router.refresh()
  }

  const title = cfdiOnly ? 'Cancelar Factura Electrónica' : 'Cancelar Orden'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b p-5">
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Resumen */}
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Ticket</span>
              <span className="font-mono font-medium">{folioTicket ?? '—'}</span>
            </div>
            {!cfdiOnly && (
              <div className="flex justify-between">
                <span className="text-gray-500">Total actual</span>
                <span className="font-medium">${fmtMoney(total)}</span>
              </div>
            )}
          </div>

          {/* Descripción de acción */}
          {cfdiOnly ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <p className="font-medium">Se cancelará el CFDI ante el SAT vía Finkok.</p>
              <p className="mt-1 text-xs">
                El ticket permanecerá activo. Solo se anula la factura electrónica.
              </p>
            </div>
          ) : hasFactura ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <p className="font-medium">Esta orden tiene factura electrónica asociada.</p>
              <p className="mt-1 text-xs">
                Al cancelar la orden también se cancelará el CFDI ante el SAT vía Finkok.
                Selecciona el motivo de cancelación.
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-600">
              Se pondrán todos los montos en <strong>$0.00</strong> y el estado cambiará a{' '}
              <strong>Cancelado</strong>. Esta acción no se puede deshacer.
            </p>
          )}

          {/* Aviso: factura global — se liberarán los demás tickets vinculados */}
          {esFacturaGlobal && (cfdiOnly || hasFactura) && (
            <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-sm text-purple-800">
              <p className="font-medium">Esta factura es una factura global.</p>
              <p className="mt-1 text-xs">
                Al cancelarla ante el SAT se liberarán los <strong>{ticketsVinculados}</strong> ticket{ticketsVinculados === 1 ? '' : 's'} vinculado{ticketsVinculados === 1 ? '' : 's'} para poder refacturarse.
              </p>
            </div>
          )}

          {/* Motivo SAT — siempre en modo cfdiOnly, solo si tiene factura en modo full */}
          {(cfdiOnly || hasFactura) && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Motivo de cancelación SAT
              </label>
              <select
                value={motivo}
                onChange={e => setMotivo(e.target.value as MotivoCancel)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
              >
                {MOTIVOS_CANCEL.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* UUID sustitución — solo si motivo 01 */}
          {(cfdiOnly || hasFactura) && motivo === '01' && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                UUID del CFDI sustituto <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={folioSust}
                onChange={e => setFolioSust(e.target.value)}
                placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t p-5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            No cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || ((cfdiOnly || hasFactura) && motivo === '01' && !folioSust.trim())}
            className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {loading
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Cancelando…</>
              : cfdiOnly ? 'Cancelar Factura' : 'Confirmar cancelación'
            }
          </button>
        </div>
      </div>
    </div>
  )
}
