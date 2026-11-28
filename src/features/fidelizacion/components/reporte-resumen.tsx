'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, Loader2, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { getReporteResumen, getNivelesConfig } from '@/actions/reportes-fidelizacion'
import type { ReporteResumenData, NivelConfig } from '@/actions/reportes-fidelizacion'
import { formatCurrency } from '@/shared/lib/utils'
import { cn } from '@/shared/lib/utils'
import { MESES } from '@/shared/lib/constants'

const AÑO_ACTUAL = new Date().getFullYear()
const MES_ACTUAL = new Date().getMonth() + 1

export function ReporteResumen() {
  const [anio, setAnio]   = useState(AÑO_ACTUAL)
  const [mes, setMes]     = useState(MES_ACTUAL)
  const [data, setData]   = useState<ReporteResumenData | null>(null)
  const [niveles, setNiveles] = useState<NivelConfig[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { getNivelesConfig().then(setNiveles) }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try { setData(await getReporteResumen(anio, mes)) }
    finally { setLoading(false) }
  }, [anio, mes])

  useEffect(() => { fetchData() }, [fetchData])

  async function exportarExcel() {
    if (!data) return
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()

    // Hoja Resumen
    const aoa: unknown[][] = []
    const mesAnterior = mes === 1 ? 12 : mes - 1
    const mesAnteriorLabel = MESES[mesAnterior - 1]
    const mesActualLabel = MESES[mes - 1]

    for (const nivel of niveles) {
      const top = data.topPorNivel[nivel.nombre]
      if (!top) continue
      aoa.push([`5 DOCTORES TOP ${nivel.label.toUpperCase()}`])
      aoa.push([mesActualLabel, '', mesAnteriorLabel, ''])
      aoa.push(['Doctor', 'Importe', 'Doctor', 'Importe'])
      const maxRows = Math.max(top.mesActual.length, top.mesAnterior.length, 5)
      for (let i = 0; i < maxRows; i++) {
        aoa.push([
          top.mesActual[i]?.doctor_nombre ?? '', top.mesActual[i]?.importe ?? '',
          top.mesAnterior[i]?.doctor_nombre ?? '', top.mesAnterior[i]?.importe ?? '',
        ])
      }
      aoa.push([])
    }

    aoa.push(['Doctores subidos de nivel'])
    aoa.push(['Doctor', 'Nivel Anterior', 'Nivel Actual'])
    for (const c of data.cambiosNivel) aoa.push([c.doctor_nombre, c.nivel_anterior, c.nivel_actual])
    aoa.push([])

    aoa.push(['Doctores con baja actividad'])
    for (const [nivel, docs] of Object.entries(data.bajaActividad)) {
      aoa.push([nivel.toUpperCase()])
      aoa.push(['Doctor', 'Importe'])
      for (const d of docs) aoa.push([d.doctor_nombre, d.importe])
      aoa.push([])
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 36 }, { wch: 14 }, { wch: 36 }, { wch: 14 }]
    XLSX.utils.book_append_sheet(wb, ws, 'Resumen')
    XLSX.writeFile(wb, `fidelizacion-resumen-${MESES[mes-1]}-${anio}.xlsx`)
  }

  const añosDisponibles = Array.from({ length: 5 }, (_, i) => AÑO_ACTUAL - i)
  const mesAnteriorLabel = MESES[(mes === 1 ? 12 : mes - 1) - 1]
  const mesActualLabel   = MESES[mes - 1]

  return (
    <div className="space-y-5">
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Año</label>
          <select value={anio} onChange={e => setAnio(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
            {añosDisponibles.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Mes</label>
          <select value={mes} onChange={e => setMes(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div className="ml-auto">
          <button onClick={exportarExcel} disabled={loading || !data}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40">
            <Download className="h-4 w-4" /> Exportar Excel
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
        </div>
      ) : !data ? null : (
        <div className="space-y-6">
          {/* TOP 5 por nivel */}
          {niveles.slice(0, 3).map(nivel => {
            const top = data.topPorNivel[nivel.nombre]
            if (!top) return null
            return (
              <div key={nivel.nombre} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                <div className={cn('flex items-center gap-2 px-4 py-3 border-b', nivel.color_badge)}>
                  <span className="text-lg">{nivel.icono}</span>
                  <span className="font-bold text-sm">5 DOCTORES TOP {nivel.label.toUpperCase()}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 bg-gray-50 text-center">
                        <th colSpan={2} className="px-4 py-2 font-semibold text-gray-700 border-r border-gray-200">
                          {mesActualLabel} {anio}
                        </th>
                        <th colSpan={2} className="px-4 py-2 font-semibold text-gray-500">
                          {mesAnteriorLabel} {mes === 1 ? anio - 1 : anio}
                        </th>
                      </tr>
                      <tr className="border-b border-gray-100 bg-gray-50/50 text-xs">
                        <th className="px-4 py-1.5 text-left font-medium text-gray-600">Doctor</th>
                        <th className="px-4 py-1.5 text-right font-medium text-gray-600 border-r border-gray-200">Importe</th>
                        <th className="px-4 py-1.5 text-left font-medium text-gray-500">Doctor</th>
                        <th className="px-4 py-1.5 text-right font-medium text-gray-500">Importe</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {Array.from({ length: 5 }, (_, i) => {
                        const cur = top.mesActual[i]
                        const prv = top.mesAnterior[i]
                        return (
                          <tr key={i} className="hover:bg-gray-50/50">
                            <td className="px-4 py-2.5 text-gray-800 font-medium">
                              {i + 1}. {cur?.doctor_nombre ?? <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-700 border-r border-gray-100">
                              {cur ? formatCurrency(cur.importe) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-2.5 text-gray-500">
                              {i + 1}. {prv?.doctor_nombre ?? <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-gray-500">
                              {prv ? formatCurrency(prv.importe) : <span className="text-gray-300">—</span>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}

          {/* Doctores que subieron de nivel */}
          <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b bg-green-50 border-green-100">
              <TrendingUp className="h-4 w-4 text-green-600" />
              <span className="font-bold text-sm text-green-700">Doctores Subidos de Nivel</span>
              <span className="ml-auto rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">
                {data.cambiosNivel.length}
              </span>
            </div>
            {data.cambiosNivel.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">Sin cambios de nivel en este período</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-left text-xs font-semibold text-gray-600">
                    <th className="px-4 py-2">Doctor</th>
                    <th className="px-4 py-2">Nivel Anterior</th>
                    <th className="px-4 py-2">Nivel Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.cambiosNivel.map((c, i) => {
                    const nA = niveles.find(n => n.nombre === c.nivel_anterior)
                    const nC = niveles.find(n => n.nombre === c.nivel_actual)
                    return (
                      <tr key={i} className="hover:bg-gray-50/50">
                        <td className="px-4 py-2 font-medium text-gray-800">{c.doctor_nombre}</td>
                        <td className="px-4 py-2">
                          {nA && <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', nA.color_badge)}>{nA.icono} {nA.label}</span>}
                        </td>
                        <td className="px-4 py-2">
                          {nC && <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', nC.color_badge)}>{nC.icono} {nC.label}</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Doctores con baja actividad */}
          {Object.entries(data.bajaActividad).map(([nivelKey, docs]) => {
            const nCfg = niveles.find(n => n.nombre === nivelKey)
            if (!nCfg || docs.length === 0) return null
            return (
              <div key={nivelKey} className="rounded-xl border border-red-100 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b bg-red-50">
                  <AlertTriangle className="h-4 w-4 text-red-500" />
                  <span className="font-bold text-sm text-red-700">Baja Actividad — {nCfg.icono} {nCfg.label}</span>
                  <span className="text-xs text-red-500 ml-1">(por debajo de {formatCurrency(nCfg.ingreso_minimo)}/mes)</span>
                  <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                    {docs.length}
                  </span>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50 text-xs text-left font-semibold text-gray-600">
                      <th className="px-4 py-2">Doctor</th>
                      <th className="px-4 py-2 text-right">Importe {mesActualLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {docs.map((d, i) => (
                      <tr key={i} className="hover:bg-red-50/30">
                        <td className="px-4 py-2 text-gray-800">{d.doctor_nombre}</td>
                        <td className="px-4 py-2 text-right tabular-nums font-medium text-red-600">
                          {formatCurrency(d.importe)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
