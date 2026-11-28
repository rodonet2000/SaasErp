'use client'

import { useState } from 'react'
import { Loader2, X, FileSearch } from 'lucide-react'

interface SatStatus {
  estado: string
  esCancelable: string
  estatusCancelacion: string
}

interface Props {
  invoiceId: string
}

export function SatStatusButton({ invoiceId }: Props) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<SatStatus | null>(null)

  async function handleClick() {
    setOpen(true)
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/cfdi/status?invoiceId=${encodeURIComponent(invoiceId)}`)
      const json = await res.json()

      if (!res.ok) {
        setError(json.error ?? 'Error al consultar SAT')
        return
      }

      setData({
        estado: json.estado,
        esCancelable: json.esCancelable,
        estatusCancelacion: json.estatusCancelacion,
      })
    } catch {
      setError('Error de red al consultar SAT')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-indigo-500 hover:bg-indigo-50"
      >
        <FileSearch className="h-3 w-3" />
        SAT
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-5">
              <h2 className="text-sm font-semibold text-gray-800">Estatus SAT</h2>
              <button
                onClick={() => setOpen(false)}
                className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {loading && (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Consultando SAT…
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>
              )}

              {data && !loading && (
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="font-medium text-gray-500">Estado SAT:</span>{' '}
                    <span className="font-semibold">{data.estado}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-500">¿Cancelable?</span>{' '}
                    <span className="font-semibold">{data.esCancelable}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-500">Estatus cancelación:</span>{' '}
                    <span className="font-semibold">{data.estatusCancelacion}</span>
                  </div>
                </div>
              )}

              {!loading && !error && data && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
