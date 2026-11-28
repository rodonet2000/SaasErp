'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, Loader2, AlertTriangle, CheckCircle } from 'lucide-react'
import { getReporteDoctoresEnRiesgo } from '@/actions/reportes-doctores'
import { MESES } from '@/shared/lib/constants'
import type { ReporteRiesgoRow } from '@/features/reportes/types/reportes.types'
import type { Sucursal } from '@/shared/types/database'
import { cn } from '@/shared/lib/utils'

interface Props { sucursales: Sucursal[] }

const AÑO_ACTUAL = new Date().getFullYear()
const MES_ACTUAL = new Date().getMonth() + 1

const NIVEL_BADGE: Record<string, string> = {
  alto:  'bg-blue-100 text-blue-700',
  medio: 'bg-amber-100 text-amber-700',
}
const NIVEL_LABEL: Record<string, string> = { alto: 'Alto', medio: 'Medio' }

export function ReporteDoctoresRiesgo({ sucursales }: Props) {
  const [mes, setMes]             = useState(MES_ACTUAL)
  const [anio, setAnio]           = useState(AÑO_ACTUAL)
  const [sucursalId, setSucursal] = useState<string | undefined>(undefined)
  const [rows, setRows]           = useState<ReporteRiesgoRow[]>([])
  const [loading, setLoading]     = useState(true)

  const fetch = useCallback(async () => {
    setLoading(true)
    try { setRows(await getReporteDoctoresEnRiesgo(anio, mes, sucursalId || undefined)) }
    catch { setRows([]) }
    finally { setLoading(false) }
  }, [anio, mes, sucursalId])

  useEffect(() => { fetch() }, [fetch])

  const sucursalNombre = sucursales.find(s => s.id === sucursalId)?.nombre ?? 'Todas'

  async function exportar() {
    const XLSX = await import('xlsx')
    const periodo = `${MESES[mes - 1]} ${anio}`
    const aoa = [
      ['Reporte Doctores en Riesgo — Sin Actividad en el Período'],
      [`Periodo: ${periodo}`, '', `Sucursal: ${sucursalNombre}`],
      [],
      ['Doctor', 'Nivel', 'Zona', 'Asesor', 'Última visita'],
      ...rows.map(r => [
        r.nombre,
        NIVEL_LABEL[r.nivel] ?? r.nivel,
        r.zona ?? 'Sin zona',
        r.asesor ?? 'Sin asesor',
        r.ultima_visita ? new Date(r.ultima_visita).toLocaleDateString('es-MX') : 'Nunca',
      ]),
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 32 }, { wch: 10 }, { wch: 20 }, { wch: 24 }, { wch: 16 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'En Riesgo')
    XLSX.writeFile(wb, `doctores-riesgo-${MESES[mes-1].toLowerCase()}-${anio}.xlsx`)
  }

  const añosDisponibles = Array.from({ length: 5 }, (_, i) => AÑO_ACTUAL - i)

  return (
    <div className="space-y-4">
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

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span className="text-sm font-semibold text-gray-700">
              Doctores en Riesgo — {MESES[mes - 1]} {anio}
            </span>
          </div>
          {!loading && (
            <span className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-semibold',
              rows.length > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
            )}>
              {rows.length > 0 ? `${rows.length} en riesgo` : '✓ Sin riesgo'}
            </span>
          )}
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center">
            <CheckCircle className="mx-auto mb-3 h-10 w-10 text-green-400" />
            <p className="text-sm font-medium text-green-700">¡Excelente! Todos los doctores de nivel alto y medio tuvieron actividad este período.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Doctor</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Nivel</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Zona</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Asesor</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Última visita</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-red-50/30">
                  <td className="px-4 py-3 font-medium text-gray-900">{r.nombre}</td>
                  <td className="px-4 py-3">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', NIVEL_BADGE[r.nivel] ?? 'bg-gray-100 text-gray-600')}>
                      {NIVEL_LABEL[r.nivel] ?? r.nivel}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{r.zona ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{r.asesor ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {r.ultima_visita
                      ? new Date(r.ultima_visita).toLocaleDateString('es-MX')
                      : <span className="text-red-400">Nunca</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
