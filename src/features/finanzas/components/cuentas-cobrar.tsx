'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { CheckCircle, Loader2, DollarSign, Building2 } from 'lucide-react'
import { getCuentasPorCobrar, marcarCobrada } from '@/actions/metas'
import { formatCurrency, formatDate } from '@/shared/lib/utils'
import type { Sucursal } from '@/shared/types/database'

interface CuentaRow {
  id: string
  monto: number
  created_at: string
  ordenes: {
    paciente_id: string
    pacientes: { nombre: string } | null
  } | null
  sucursales: { nombre: string } | null
}

interface CuentasCobrarProps {
  sucursales: Sucursal[]
}

export function CuentasCobrar({ sucursales }: CuentasCobrarProps) {
  const [cuentas, setCuentas] = useState<CuentaRow[]>([])
  const [loading, setLoading] = useState(true)
  const [sucursalId, setSucursalId] = useState('')
  const [isPending, startTransition] = useTransition()
  const [processingId, setProcessingId] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getCuentasPorCobrar(sucursalId || undefined)
      setCuentas(data as CuentaRow[])
    } finally {
      setLoading(false)
    }
  }, [sucursalId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function handleMarcarCobrada(id: string) {
    if (!confirm('Marcar esta cuenta como cobrada?')) return
    setProcessingId(id)
    startTransition(async () => {
      const result = await marcarCobrada(id)
      if (!result.error) {
        setCuentas((prev) => prev.filter((c) => c.id !== id))
      }
      setProcessingId(null)
    })
  }

  const totalPendiente = cuentas.reduce((sum, c) => sum + Number(c.monto), 0)

  return (
    <div className="space-y-6">
      {/* Filtro sucursal */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <DollarSign className="h-5 w-5 text-amber-500" />
          <div>
            <p className="text-sm text-gray-500">Total Pendiente</p>
            <p className="text-2xl font-bold text-amber-600">
              {formatCurrency(totalPendiente)}
            </p>
          </div>
        </div>
        {sucursales.length > 1 && (
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-gray-500" />
            <select
              value={sucursalId}
              onChange={(e) => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
        </div>
      ) : cuentas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
          <CheckCircle className="mb-3 h-10 w-10 text-green-300" />
          <p className="text-sm font-medium text-gray-500">
            Sin cuentas por cobrar pendientes
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-600">
                <th className="px-4 py-3 font-medium">Paciente</th>
                <th className="px-4 py-3 font-medium">Sucursal</th>
                <th className="px-4 py-3 text-right font-medium">Monto</th>
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-4 py-3 text-center font-medium">Accion</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((cuenta) => (
                <tr key={cuenta.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {cuenta.ordenes?.pacientes?.nombre ?? 'Sin paciente'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {cuenta.sucursales?.nombre ?? '-'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-amber-600">
                    {formatCurrency(Number(cuenta.monto))}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {formatDate(cuenta.created_at)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => handleMarcarCobrada(cuenta.id)}
                      disabled={isPending && processingId === cuenta.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 transition-colors hover:bg-green-100 disabled:opacity-50"
                    >
                      {isPending && processingId === cuenta.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="h-3.5 w-3.5" />
                      )}
                      Marcar Cobrada
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
