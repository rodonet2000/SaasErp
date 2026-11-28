'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Trash2, Loader2, Receipt } from 'lucide-react'
import { getGastosDelDia, deleteGasto } from '@/actions/gastos'
import { formatCurrency } from '@/shared/lib/utils'
import { CATEGORIAS_GASTO } from '@/shared/lib/constants'

interface GastoRow {
  id: string
  fecha: string
  concepto: string
  categoria: string
  monto: number
  profiles: { full_name: string } | null
}

interface GastosListProps {
  sucursalId: string
  refreshKey?: number
}

const CATEGORIA_COLORS: Record<string, string> = {
  renta: 'bg-purple-100 text-purple-700',
  internet: 'bg-blue-100 text-blue-700',
  proveedores: 'bg-orange-100 text-orange-700',
  limpieza: 'bg-green-100 text-green-700',
  papeleria: 'bg-yellow-100 text-yellow-700',
  otros: 'bg-gray-100 text-gray-700',
}

function getCategoriaLabel(value: string): string {
  return CATEGORIAS_GASTO.find((c) => c.value === value)?.label ?? value
}

function formatTime(dateStr: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(dateStr))
}

export function GastosList({ sucursalId, refreshKey = 0 }: GastosListProps) {
  const [gastos, setGastos] = useState<GastoRow[]>([])
  const [loading, setLoading] = useState(true)
  const [isPending, startTransition] = useTransition()
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const fetchGastos = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getGastosDelDia(sucursalId)
      setGastos(data as GastoRow[])
    } finally {
      setLoading(false)
    }
  }, [sucursalId])

  useEffect(() => {
    fetchGastos()
  }, [fetchGastos, refreshKey])

  function handleDelete(id: string) {
    if (!confirm('Estas seguro de eliminar este gasto?')) return
    setDeletingId(id)
    startTransition(async () => {
      const result = await deleteGasto(id)
      if (!result.error) {
        setGastos((prev) => prev.filter((g) => g.id !== id))
      }
      setDeletingId(null)
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-6 w-6 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
      </div>
    )
  }

  if (gastos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-12">
        <Receipt className="mb-3 h-10 w-10 text-gray-300" />
        <p className="text-sm font-medium text-gray-500">Sin gastos registrados hoy</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {gastos.map((gasto) => (
        <div
          key={gasto.id}
          className="flex items-center justify-between rounded-lg border border-gray-100 bg-white px-4 py-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-400">{formatTime(gasto.fecha)}</span>
            <div>
              <p className="text-sm font-medium text-gray-900">{gasto.concepto}</p>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                    CATEGORIA_COLORS[gasto.categoria] ?? 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {getCategoriaLabel(gasto.categoria)}
                </span>
                {gasto.profiles?.full_name && (
                  <span className="text-xs text-gray-400">
                    por {gasto.profiles.full_name}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-red-600">
              -{formatCurrency(gasto.monto)}
            </span>
            <button
              onClick={() => handleDelete(gasto.id)}
              disabled={isPending && deletingId === gasto.id}
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              title="Eliminar gasto"
            >
              {isPending && deletingId === gasto.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
