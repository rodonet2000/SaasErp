'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, Loader2, FileSpreadsheet, MapPin } from 'lucide-react'
import { getReporteDoctoresPorZona } from '@/actions/reportes-doctores'
import { formatCurrency } from '@/shared/lib/utils'
import { MESES } from '@/shared/lib/constants'
import type { ReporteZonaRow } from '@/features/reportes/types/reportes.types'
import type { Sucursal } from '@/shared/types/database'

interface Props { sucursales: Sucursal[] }

const AÑO_ACTUAL = new Date().getFullYear()
const MES_ACTUAL = new Date().getMonth() + 1

export function ReporteDoctoresZona({ sucursales }: Props) {
  const [mes, setMes]           = useState(MES_ACTUAL)
  const [anio, setAnio]         = useState(AÑO_ACTUAL)
  const [sucursalId, setSucursal] = useState<string | undefined>(undefined)
  const [rows, setRows]         = useState<ReporteZonaRow[]>([])
  const [loading, setLoading]   = useState(true)

  const fetch = useCallback(async () => {
    setLoading(true)
    try { setRows(await getReporteDoctoresPorZona(anio, mes, sucursalId || undefined)) }
    catch { setRows([]) }
    finally { setLoading(false) }
  }, [anio, mes, sucursalId])

  useEffect(() => { fetch() }, [fetch])

  const totalDoctores  = rows.reduce((s, r) => s + r.total_doctores, 0)
  const totalPacientes = rows.reduce((s, r) => s + r.total_pacientes, 0)
  const totalIngresos  = rows.reduce((s, r) => s + r.total_ingresos, 0)
  const sucursalNombre = sucursales.find(s => s.id === sucursalId)?.nombre ?? 'Todas'

  async function exportar() {
    const XLSX = await import('xlsx')
    const periodo = `${MESES[mes - 1]} ${anio}`
    const aoa = [
      ['Reporte Doctores por Zona Geográfica'],
      [`Periodo: ${periodo}`, '', `Sucursal: ${sucursalNombre}`],
      [],
      ['Zona', 'Doctores', 'Pacientes', 'Ingresos ($)'],
      ...rows.map(r => [r.zona, r.total_doctores, r.total_pacientes, r.total_ingresos]),
      [],
      ['TOTAL', totalDoctores, totalPacientes, totalIngresos],
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 12 }, { wch: 16 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Por Zona')
    XLSX.writeFile(wb, `doctores-zona-${MESES[mes-1].toLowerCase()}-${anio}.xlsx`)
  }

  const añosDisponibles = Array.from({ length: 5 }, (_, i) => AÑO_ACTUAL - i)

  return (
    <div className="space-y-4">
      {/* Controles */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Mes</label>
          <select value={mes} onChange={e => setMes(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Año</label>
          <select value={anio} onChange={e => setAnio(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
            {añosDisponibles.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {sucursales.length > 1 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Sucursal</label>
            <select value={sucursalId ?? ''} onChange={e => setSucursal(e.target.value || undefined)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Todas</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
        <div className="ml-auto">
          <button onClick={exportar} disabled={loading || rows.length === 0}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed">
            <Download className="h-4 w-4" /> Exportar Excel
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3">
          <MapPin className="h-4 w-4 text-gray-500" />
          <span className="text-sm font-semibold text-gray-700">
            Doctores por Zona — {MESES[mes - 1]} {anio}
          </span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center">
            <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm text-gray-500">Sin datos para el período</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Zona</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Doctores</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Pacientes</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Ingresos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-gray-50/60">
                  <td className="px-4 py-3 font-medium text-gray-800">{r.zona}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{r.total_doctores}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{r.total_pacientes}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900">{formatCurrency(r.total_ingresos)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50">
                <td className="px-4 py-3 font-bold text-gray-900">TOTAL</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{totalDoctores}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{totalPacientes}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-brand-700">{formatCurrency(totalIngresos)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}
