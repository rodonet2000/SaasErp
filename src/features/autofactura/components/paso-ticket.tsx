'use client'

import { useState } from 'react'
import { Search, Loader2 } from 'lucide-react'
import type { TicketBuscadoResponse } from '@/features/autofactura/types'

interface PasoTicketProps {
  onEncontrado: (ticket: TicketBuscadoResponse, serie: string, folio: string, total: string) => void
}

export function PasoTicket({ onEncontrado }: PasoTicketProps) {
  const [serie, setSerie] = useState('')
  const [folio, setFolio] = useState('')
  const [total, setTotal] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleBuscar = async () => {
    setError(null)

    if (!serie.trim() || !folio.trim() || !total.trim()) {
      setError('Captura serie, folio y total del ticket')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/autofactura/buscar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serie, folio: Number(folio), total: Number(total) }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error ?? 'No se pudo verificar el ticket')
        return
      }

      onEncontrado(data as TicketBuscadoResponse, serie, folio, total)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Datos de tu ticket</h2>
        <p className="mt-1 text-sm text-gray-500">
          Captura la serie, el folio y el total exactos que aparecen en tu ticket.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Serie</label>
          <input
            type="text"
            value={serie}
            onChange={(e) => setSerie(e.target.value.toUpperCase())}
            placeholder="A"
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm uppercase focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Folio</label>
          <input
            type="number"
            min={1}
            value={folio}
            onChange={(e) => setFolio(e.target.value)}
            placeholder="42"
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Total del ticket</label>
        <input
          type="number"
          min={0}
          step={0.01}
          value={total}
          onChange={(e) => setTotal(e.target.value)}
          placeholder="0.00"
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        <p className="mt-1 text-xs text-gray-400">
          Usamos el total para verificar que el ticket es tuyo.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <button
        onClick={handleBuscar}
        disabled={loading}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Buscando ticket…
          </>
        ) : (
          <>
            <Search className="h-4 w-4" /> Buscar ticket
          </>
        )}
      </button>
    </div>
  )
}
