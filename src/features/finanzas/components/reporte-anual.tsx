'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { BarChart3, Building2, Pencil, Check, X } from 'lucide-react'
import { getReporteAnual, setMeta } from '@/actions/metas'
import { formatCurrency } from '@/shared/lib/utils'
import type { ReporteAnualRow, Sucursal } from '@/shared/types/database'

interface ReporteAnualProps {
  sucursales:         Sucursal[]
  defaultSucursalId?: string
  isDireccion?:       boolean
}

export function ReporteAnual({ sucursales, defaultSucursalId, isDireccion }: ReporteAnualProps) {
  const currentYear = new Date().getFullYear()
  const [anio, setAnio] = useState(currentYear)
  const [sucursalId, setSucursalId] = useState(isDireccion ? '' : (defaultSucursalId ?? sucursales[0]?.id ?? ''))
  const [rows, setRows] = useState<ReporteAnualRow[]>([])
  const [loading, setLoading] = useState(true)
  const [editingMes, setEditingMes] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [isPending, startTransition] = useTransition()

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getReporteAnual(sucursalId, anio)
      setRows(data as ReporteAnualRow[])
    } finally {
      setLoading(false)
    }
  }, [sucursalId, anio])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function handleEditStart(mes: number, currentMeta: number) {
    setEditingMes(mes)
    setEditValue(currentMeta > 0 ? String(currentMeta) : '')
  }

  function handleEditCancel() {
    setEditingMes(null)
    setEditValue('')
  }

  function handleEditSave(mes: number) {
    if (!editValue || Number(editValue) <= 0) {
      handleEditCancel()
      return
    }

    const formData = new FormData()
    formData.set('anio', String(anio))
    formData.set('mes', String(mes))
    formData.set('meta_monto', editValue)
    formData.set('sucursal_id', sucursalId)

    startTransition(async () => {
      const result = await setMeta(formData)
      if (!result.error) {
        setRows((prev) =>
          prev.map((r) => {
            if (r.mes !== mes) return r
            const newMeta = Number(editValue)
            const brecha = r.ingresos - newMeta
            const porcentaje = newMeta > 0
              ? Math.round((r.ingresos / newMeta) * 1000) / 10
              : 0
            return { ...r, meta: newMeta, brecha, porcentaje }
          })
        )
      }
      setEditingMes(null)
      setEditValue('')
    })
  }

  const totalIngresos = rows.reduce((s, r) => s + r.ingresos, 0)
  const totalMetas = rows.reduce((s, r) => s + r.meta, 0)
  const totalBrecha = totalIngresos - totalMetas
  const totalPorcentaje = totalMetas > 0
    ? Math.round((totalIngresos / totalMetas) * 1000) / 10
    : 0

  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i)

  return (
    <div className="space-y-6">
      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-gray-500" />
          <select
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        {isDireccion && (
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
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-600">
                <th className="px-4 py-3 font-medium">Mes</th>
                <th className="px-4 py-3 text-right font-medium">Ingresos</th>
                <th className="px-4 py-3 text-right font-medium">Meta</th>
                <th className="px-4 py-3 text-right font-medium">Brecha</th>
                <th className="px-4 py-3 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.mes} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{row.mes_nombre}</td>
                  <td className="px-4 py-3 text-right text-gray-700">
                    {formatCurrency(row.ingresos)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editingMes === row.mes ? (
                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleEditSave(row.mes)
                            if (e.key === 'Escape') handleEditCancel()
                          }}
                          autoFocus
                          className="w-28 rounded border border-blue-300 px-2 py-1 text-right text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                          placeholder="Meta"
                        />
                        <button
                          onClick={() => handleEditSave(row.mes)}
                          disabled={isPending}
                          className="rounded p-1 text-green-600 hover:bg-green-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={handleEditCancel}
                          className="rounded p-1 text-gray-400 hover:bg-gray-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEditStart(row.mes, row.meta)}
                        className="group inline-flex items-center gap-1 text-gray-700 hover:text-blue-600"
                        title="Editar meta"
                      >
                        {row.meta > 0 ? formatCurrency(row.meta) : '-'}
                        <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                      </button>
                    )}
                  </td>
                  <td className={`px-4 py-3 text-right font-medium ${
                    row.brecha > 0 ? 'text-green-600' : row.brecha < 0 ? 'text-red-600' : 'text-gray-400'
                  }`}>
                    {row.meta > 0 ? (
                      <>
                        {row.brecha > 0 ? '+' : ''}
                        {formatCurrency(row.brecha)}
                      </>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className={`px-4 py-3 text-right font-bold ${
                    row.porcentaje >= 100
                      ? 'text-green-600'
                      : row.porcentaje > 0 && row.porcentaje < 80
                        ? 'text-red-600'
                        : 'text-gray-500'
                  }`}>
                    {row.porcentaje > 0 ? `${row.porcentaje}%` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                <td className="px-4 py-3 text-gray-900">Total</td>
                <td className="px-4 py-3 text-right text-gray-900">
                  {formatCurrency(totalIngresos)}
                </td>
                <td className="px-4 py-3 text-right text-gray-900">
                  {formatCurrency(totalMetas)}
                </td>
                <td className={`px-4 py-3 text-right ${
                  totalBrecha >= 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {totalBrecha > 0 ? '+' : ''}
                  {formatCurrency(totalBrecha)}
                </td>
                <td className={`px-4 py-3 text-right ${
                  totalPorcentaje >= 100
                    ? 'text-green-600'
                    : totalPorcentaje > 0 && totalPorcentaje < 80
                      ? 'text-red-600'
                      : 'text-gray-500'
                }`}>
                  {totalPorcentaje > 0 ? `${totalPorcentaje}%` : '-'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
