'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, Loader2, FileSpreadsheet, Calendar, BarChart3 } from 'lucide-react'
import { getReporteDiarioPorServicio, getReporteMensualPorServicio } from '@/actions/reportes-servicios'
import { formatCurrency } from '@/shared/lib/utils'
import { MESES } from '@/shared/lib/constants'
import type { ReporteServicioRow, ModoReporte } from '@/features/reportes/types/reportes.types'
import type { Sucursal } from '@/shared/types/database'
import { cn } from '@/shared/lib/utils'

interface ReporteServiciosProps {
  sucursales:        Sucursal[]
  defaultSucursalId: string
  isDireccion?:      boolean
}

const HOY = new Date().toISOString().split('T')[0]
const AÑO_ACTUAL = new Date().getFullYear()
const MES_ACTUAL = new Date().getMonth() + 1

export function ReporteServicios({ sucursales, defaultSucursalId, isDireccion }: ReporteServiciosProps) {
  const [modo, setModo] = useState<ModoReporte>('diario')
  const [sucursalId, setSucursalId] = useState(isDireccion ? '' : (defaultSucursalId || sucursales[0]?.id || ''))
  const [fecha, setFecha] = useState(HOY)
  const [mes, setMes] = useState(MES_ACTUAL)
  const [anio, setAnio] = useState(AÑO_ACTUAL)
  const [rows, setRows] = useState<ReporteServicioRow[]>([])
  const [loading, setLoading] = useState(true)

  const fetchReporte = useCallback(async () => {
    setLoading(true)
    try {
      const data = modo === 'diario'
        ? await getReporteDiarioPorServicio(sucursalId, fecha)
        : await getReporteMensualPorServicio(sucursalId, anio, mes)
      setRows(data)
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [modo, sucursalId, fecha, mes, anio])

  useEffect(() => { fetchReporte() }, [fetchReporte])

  const totalPacientes = rows.reduce((s, r) => s + r.total_pacientes, 0)
  const totalIngresos  = rows.reduce((s, r) => s + r.total_ingresos, 0)

  const sucursalNombre = sucursalId ? (sucursales.find(s => s.id === sucursalId)?.nombre ?? '') : 'Todas las sucursales'

  function periodoLabel() {
    if (modo === 'diario') return fecha
    return `${MESES[mes - 1]} ${anio}`
  }

  async function exportarExcel() {
    const XLSX = await import('xlsx')

    const titulo = modo === 'diario' ? 'Reporte Diario por Servicio' : 'Reporte Mensual por Servicio'
    const periodo = periodoLabel()

    const aoa: (string | number)[][] = [
      [titulo],
      [`Periodo: ${periodo}`, '', `Sucursal: ${sucursalNombre}`],
      [],
      ['Servicio', 'Total Pacientes', 'Ingresos ($)'],
      ...rows.map(r => [r.servicio, r.total_pacientes, r.total_ingresos]),
      [],
      ['TOTAL', totalPacientes, totalIngresos],
    ]

    const ws = XLSX.utils.aoa_to_sheet(aoa)

    // Anchos de columna
    ws['!cols'] = [{ wch: 35 }, { wch: 18 }, { wch: 18 }]

    // Formato moneda en columna C (filas de datos + total)
    const startRow = 5
    for (let i = startRow; i < startRow + rows.length + 2; i++) {
      const cell = ws[XLSX.utils.encode_cell({ r: i, c: 2 })]
      if (cell) cell.z = '"$"#,##0.00'
    }

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Reporte')

    const slug = periodo.replace(/\s+/g, '-').toLowerCase()
    const sucSlug = sucursalNombre.replace(/\s+/g, '-').toLowerCase()
    XLSX.writeFile(wb, `reporte-${modo}-${slug}-${sucSlug}.xlsx`)
  }

  const añosDisponibles = Array.from({ length: 5 }, (_, i) => AÑO_ACTUAL - i)

  return (
    <div className="space-y-6">
      {/* Controles */}
      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-4">
        {/* Toggle diario / mensual */}
        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-500">Modo</p>
          <div className="flex rounded-lg border border-gray-200 bg-gray-100 p-0.5">
            {(['diario', 'mensual'] as ModoReporte[]).map(m => (
              <button
                key={m}
                onClick={() => setModo(m)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-all',
                  modo === m
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                {m === 'diario' ? <Calendar className="h-3.5 w-3.5" /> : <BarChart3 className="h-3.5 w-3.5" />}
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Filtro de fecha (diario) */}
        {modo === 'diario' && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500">Fecha</label>
            <input
              type="date"
              value={fecha}
              onChange={e => setFecha(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
        )}

        {/* Filtros mes/año (mensual) */}
        {modo === 'mensual' && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500">Mes</label>
              <select
                value={mes}
                onChange={e => setMes(Number(e.target.value))}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              >
                {MESES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500">Año</label>
              <select
                value={anio}
                onChange={e => setAnio(Number(e.target.value))}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              >
                {añosDisponibles.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Sucursal */}
        {isDireccion && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500">Sucursal</label>
            <select
              value={sucursalId}
              onChange={e => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}

        {/* Botón exportar */}
        <div className="ml-auto">
          <button
            onClick={exportarExcel}
            disabled={loading || rows.length === 0}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {/* Header de la tabla */}
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-semibold text-gray-700">
              {modo === 'diario' ? `Reporte Diario — ${fecha}` : `Reporte Mensual — ${MESES[mes - 1]} ${anio}`}
            </span>
            {sucursales.length > 1 && (
              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-600">
                {sucursalNombre}
              </span>
            )}
          </div>
          {!loading && rows.length > 0 && (
            <span className="text-xs text-gray-500">{rows.length} servicios</span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center">
            <BarChart3 className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm text-gray-500">Sin movimientos para el periodo seleccionado</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Servicio</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Pacientes</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Ingresos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50/60 transition-colors">
                  <td className="px-4 py-3 text-gray-800">{row.servicio}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">
                    {row.total_pacientes}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900">
                    {formatCurrency(row.total_ingresos)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50">
                <td className="px-4 py-3 font-bold text-gray-900">TOTAL</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-gray-900">
                  {totalPacientes}
                </td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-brand-700">
                  {formatCurrency(totalIngresos)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}
